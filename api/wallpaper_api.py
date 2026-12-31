"""API local dos wallpapers: lista, abre e cadastra atalhos, e guarda uma cópia do layout.

Usa só a biblioteca padrão para abrir rápido junto com o Windows.
"""
import base64
import hashlib
import json
import logging
import os
import re
import secrets
import shutil
import socketserver
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from logging.handlers import RotatingFileHandler
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

import shell_windows as shell

PASTA = Path(os.environ.get("WALLPAPER_ATALHOS", "C:/WallpaperShortcuts"))
PORTA = int(os.environ.get("WALLPAPER_PORTA", "60001"))
DADOS = PASTA / ".api"
ICONES = DADOS / "icones"
REMOVIDOS = DADOS / "removidos"
EXTENSOES = (".lnk", ".url")
POR_PAGINA = 24
TELAS = ("principal", "vertical")
IGNORAR = re.compile(r"uninstall|desinstalar|unins\d|readme|leia-?me|release notes|website|documentation", re.I)

log = logging.getLogger("wallpaper")
trava_icones = threading.Lock()
trava_atalhos = threading.Lock()
trava_janela = threading.Lock()


class Erro(Exception):
    def __init__(self, codigo, mensagem):
        super().__init__(mensagem)
        self.codigo = codigo


# --- atalhos -----------------------------------------------------------------

def ler_atalhos():
    """{id: DirEntry} dos atalhos cadastrados. O id é o nome do arquivo sem extensão."""
    with os.scandir(PASTA) as itens:
        achados = [e for e in itens if e.is_file() and e.name.lower().endswith(EXTENSOES)]
    return {Path(e.name).stem: e for e in sorted(achados, key=lambda e: e.name.lower())}


def versao_de(atalhos):
    resumo = hashlib.sha1()
    for id_, e in atalhos.items():
        resumo.update(f"{id_}|{e.stat().st_mtime_ns}|{e.stat().st_size}\n".encode())
    return resumo.hexdigest()[:16]


def icone(caminho):
    """Ícone como data URI, lido do cache em disco quando o arquivo não mudou."""
    try:
        chave = hashlib.sha1(f"{caminho}|{os.stat(caminho).st_mtime_ns}".encode()).hexdigest()[:20]
        guardado = ICONES / f"{chave}.png"
        if guardado.exists():
            png = guardado.read_bytes()
        else:
            with trava_icones:
                png = shell.icone_png(str(Path(caminho)))
            temporario = guardado.with_suffix(f".{threading.get_ident()}.tmp")
            temporario.write_bytes(png)
            os.replace(temporario, guardado)
        return "data:image/png;base64," + base64.b64encode(png).decode()
    except OSError as e:
        log.warning("Sem ícone para %s: %s", caminho, e)
        return None


def listar(versao_conhecida=""):
    atalhos = ler_atalhos()
    versao = versao_de(atalhos)
    if versao == versao_conhecida:
        return {"versao": versao, "igual": True}
    return {"versao": versao, "igual": False, "atalhos": [
        {"id": id_, "nome": nome_legivel(id_), "icone": icone(e.path)} for id_, e in atalhos.items()]}


def nome_legivel(id_):
    return re.sub(r"(\.exe)?( - (Atalho|Shortcut))?$", "", id_, flags=re.I).replace("_", " ").strip() or id_


def abrir(id_):
    atalho = ler_atalhos().get(id_)
    if not atalho:
        raise Erro(404, "Atalho não encontrado")
    try:
        os.startfile(str(Path(atalho.path)))
    except OSError as e:
        log.error("Falha ao abrir %s: %s", id_, e)
        raise Erro(500, f"O Windows não conseguiu abrir {nome_legivel(id_)}") from e
    return {"ok": True}


# --- cadastro ----------------------------------------------------------------

def candidatos(origem):
    pastas = {"desktop": (0x10, 0x19), "menu": (0x02, 0x17)}.get(origem)
    if not pastas:
        raise Erro(400, "Origem desconhecida")
    cadastrados = {id_.lower() for id_ in ler_atalhos()}
    achados = {}
    for csidl in pastas:
        raiz = shell.pasta_especial(csidl)
        if not raiz:
            continue
        padrao = "**/*" if origem == "menu" else "*"
        for arquivo in Path(raiz).glob(padrao):
            nome = arquivo.stem.lower()
            if (arquivo.suffix.lower() in EXTENSOES and nome not in cadastrados
                    and nome not in achados and not IGNORAR.search(nome)):
                achados[nome] = arquivo
    return [achados[n] for n in sorted(achados)]


def codigo(arquivo):
    return hashlib.sha1(str(arquivo).lower().encode()).hexdigest()[:16]


def disponiveis(origem, pagina):
    todos = candidatos(origem)
    paginas = max(1, -(-len(todos) // POR_PAGINA))
    pagina = min(max(0, pagina), paginas - 1)
    fatia = todos[pagina * POR_PAGINA:(pagina + 1) * POR_PAGINA]
    return {"pagina": pagina, "paginas": paginas, "total": len(todos), "itens": [
        {"codigo": codigo(a), "nome": nome_legivel(a.stem), "icone": icone(a)} for a in fatia]}


def destino_livre(nome, extensao):
    base, n = nome, 2
    existentes = {id_.lower() for id_ in ler_atalhos()}
    while nome.lower() in existentes:
        nome, n = f"{base} ({n})", n + 1
    return PASTA / f"{nome}{extensao}"


def cadastrar(arquivo):
    arquivo = Path(arquivo)
    with trava_atalhos:
        if arquivo.suffix.lower() in EXTENSOES:
            destino = destino_livre(arquivo.stem, arquivo.suffix.lower())
            shutil.copy2(arquivo, destino)
        else:
            destino = destino_livre(arquivo.stem, ".lnk")
            shell.criar_atalho(str(destino), str(arquivo), str(arquivo.parent))
    log.info("Cadastrado: %s", destino.name)
    return destino.stem


def cadastrar_disponivel(origem, cod):
    # O wallpaper manda só um código; o caminho sempre sai da lista montada aqui.
    for arquivo in candidatos(origem):
        if codigo(arquivo) == cod:
            return {"ids": [cadastrar(arquivo)]}
    raise Erro(404, "Esse atalho não está mais disponível")


def procurar():
    if not trava_janela.acquire(blocking=False):
        raise Erro(409, "A janela de seleção já está aberta")
    try:
        return {"ids": [cadastrar(c) for c in shell.escolher_arquivos()]}
    finally:
        trava_janela.release()


def remover(id_):
    """Não apaga: move para .api/removidos, de onde dá para restaurar."""
    with trava_atalhos:
        atalho = ler_atalhos().get(id_)
        if not atalho:
            raise Erro(404, "Atalho não encontrado")
        os.replace(atalho.path, REMOVIDOS / atalho.name)
    return {"ok": True}


def restaurar(id_):
    with trava_atalhos:
        for arquivo in REMOVIDOS.iterdir():
            if arquivo.stem == id_:
                destino = destino_livre(arquivo.stem, arquivo.suffix)
                os.replace(arquivo, destino)
                return {"ids": [destino.stem]}
    raise Erro(404, "Esse atalho não está entre os removidos")


# --- layout ------------------------------------------------------------------

def arquivo_layout(tela):
    if tela not in TELAS:
        raise Erro(404, "Tela desconhecida")
    return DADOS / f"layout-{tela}.json"


def ler_layout(tela):
    try:
        return {"layout": json.loads(arquivo_layout(tela).read_text(encoding="utf-8"))}
    except (FileNotFoundError, ValueError):
        return {"layout": None}


def gravar_layout(tela, layout):
    if not isinstance(layout, dict):
        raise Erro(400, "Layout inválido")
    destino = arquivo_layout(tela)
    temporario = destino.with_suffix(f".{threading.get_ident()}.tmp")
    temporario.write_text(json.dumps(layout, ensure_ascii=False), encoding="utf-8")
    os.replace(temporario, destino)
    return {"ok": True}


# --- HTTP --------------------------------------------------------------------

class Rotas(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 60
    wbufsize = 65536
    token = ""

    def setup(self):
        shell.iniciar_com()
        super().setup()

    def finish(self):
        super().finish()
        shell.encerrar_com()

    def log_message(self, *_):
        pass

    def responder(self, codigo_http, dados=None):
        corpo = b"" if dados is None else json.dumps(dados, ensure_ascii=False).encode()
        self.send_response(codigo_http)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-store")
        if self.command == "OPTIONS":
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE")
            self.send_header("Access-Control-Allow-Headers", "X-Wallpaper-Token, Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Max-Age", "7200")
        self.end_headers()
        self.wfile.write(corpo)

    def do_OPTIONS(self):
        self.responder(204)

    def atender(self):
        try:
            tamanho = int(self.headers.get("Content-Length") or 0)
            if tamanho > 1_000_000:
                self.close_connection = True
                raise Erro(413, "Pedido grande demais")
            bruto = self.rfile.read(tamanho)
            url = urlsplit(self.path)
            partes = [unquote(p) for p in url.path.strip("/").split("/")]
            if self.command == "GET" and partes == ["saude"]:
                return self.responder(200, {"ok": True})
            # Sem isto, qualquer site aberto no navegador poderia abrir programas por esta porta.
            enviado = self.headers.get("X-Wallpaper-Token", "")
            if not secrets.compare_digest(enviado.encode(), self.token.encode()):
                raise Erro(403, "Token inválido")
            query = {k: v[0] for k, v in parse_qs(url.query).items()}
            self.responder(200, self.rotear(partes, query, json.loads(bruto) if bruto else {}))
        except Erro as e:
            self.responder(e.codigo, {"erro": str(e)})
        except (ValueError, KeyError, TypeError):
            self.responder(400, {"erro": "Pedido inválido"})
        except ConnectionError:
            self.close_connection = True
        except Exception:
            log.exception("Erro em %s %s", self.command, self.path)
            self.responder(500, {"erro": "Erro interno; veja o log da API"})

    do_GET = do_POST = do_PUT = do_DELETE = atender

    def rotear(self, partes, query, corpo):
        match (self.command, *partes):
            case ("GET", "atalhos"):
                return listar(query.get("versao", ""))
            case ("POST", "executar", id_):
                return abrir(id_)
            case ("GET", "disponiveis"):
                return disponiveis(query.get("origem", "desktop"), int(query.get("pagina", 0)))
            case ("POST", "atalhos"):
                return cadastrar_disponivel(corpo["origem"], corpo["codigo"])
            case ("POST", "atalhos", "procurar"):
                return procurar()
            case ("DELETE", "atalhos", id_):
                return remover(id_)
            case ("POST", "removidos", id_):
                return restaurar(id_)
            case ("GET", "layout", tela):
                return ler_layout(tela)
            case ("PUT", "layout", tela):
                return gravar_layout(tela, corpo)
        raise Erro(404, "Rota não encontrada")


class Servidor(ThreadingHTTPServer):
    daemon_threads = True
    # No Windows, o padrão deixaria duas cópias da API ouvirem a mesma porta.
    allow_reuse_address = False

    def server_bind(self):
        # A versão de HTTPServer consulta o DNS aqui, o que pode travar por segundos durante o boot.
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


def ler_token():
    arquivo = DADOS / "token.txt"
    if not arquivo.exists():
        arquivo.write_text(secrets.token_urlsafe(32), encoding="ascii")
    return arquivo.read_text(encoding="ascii").strip()


def aquecer_icones():
    shell.iniciar_com()
    try:
        listar()
    except OSError:
        log.exception("Falha ao preparar os ícones")
    finally:
        shell.encerrar_com()


def main():
    inicio = time.perf_counter()
    for pasta in (PASTA, DADOS, ICONES, REMOVIDOS):
        pasta.mkdir(parents=True, exist_ok=True)
    registro = RotatingFileHandler(DADOS / "api.log", maxBytes=200_000, backupCount=1, encoding="utf-8")
    logging.basicConfig(level=logging.INFO, handlers=[registro], format="%(asctime)s %(levelname)s %(message)s")
    Rotas.token = ler_token()
    try:
        servidor = Servidor(("127.0.0.1", PORTA), Rotas)
    except OSError as e:
        log.error("Porta %s ocupada, encerrando: %s", PORTA, e)
        return 1
    log.info("API pronta em %.0f ms", (time.perf_counter() - inicio) * 1000)
    threading.Thread(target=aquecer_icones, daemon=True).start()
    servidor.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main())
