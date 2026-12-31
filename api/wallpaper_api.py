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

import digitacao
import recursos
import shell_windows as shell
import volume

PASTA = Path(os.environ.get("WALLPAPER_ATALHOS", "C:/WallpaperShortcuts"))
PORTA = int(os.environ.get("WALLPAPER_PORTA", "60001"))
DADOS = PASTA / ".api"
ICONES = DADOS / "icones"
REMOVIDOS = DADOS / "removidos"
IMAGENS = DADOS / "imagens"
ICONES_ESCOLHIDOS = DADOS / "icones-escolhidos"
NOMES = DADOS / "nomes.json"
TIPOS_IMAGEM = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
                ".gif": "image/gif", ".avif": "image/avif", ".bmp": "image/bmp", ".svg": "image/svg+xml"}
MAX_IMAGEM = 60 * 2 ** 20
MAX_ICONE_ORIGEM = 20 * 2 ** 20
EXTENSOES = (".lnk", ".url")
POR_PAGINA = 24
MAX_TEXTO = 10_000
TELAS = re.compile(r"(principal|vertical)(-[2-4])?")  # formato do monitor e número do layout
IGNORAR = re.compile(r"uninstall|desinstalar|unins\d|readme|leia-?me|release notes|website|documentation", re.I)

log = logging.getLogger("wallpaper")
trava_icones = threading.Lock()
trava_atalhos = threading.Lock()
trava_janela = threading.Lock()
trava_nomes = threading.Lock()
leitor = recursos.Leitor()
destinos = {}  # caminho do .lnk -> (mtime, destino)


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


def quebrado(atalho):
    """True só quando há certeza: o disco está acessível e o programa não está mais lá."""
    if not atalho.name.lower().endswith(".lnk"):
        return False
    mtime = atalho.stat().st_mtime_ns
    if destinos.get(atalho.path, (None,))[0] != mtime:
        try:
            destinos[atalho.path] = (mtime, os.path.expandvars(shell.destino_do_atalho(str(Path(atalho.path)))))
        except OSError as e:
            log.warning("Não deu para ler o destino de %s: %s", atalho.name, e)
            return False
    destino = destinos[atalho.path][1]
    unidade = os.path.splitdrive(destino)[0]
    # Rede e discos desconectados ficam de fora: podem voltar, e consultar a rede pode travar.
    if len(unidade) != 2 or "%" in destino or not os.path.exists(unidade + "\\"):
        return False
    return not os.path.exists(destino)


def versao_de(atalhos, quebrados):
    resumo, nomes = hashlib.sha1(), ler_nomes()
    for id_, e in atalhos.items():
        escolhido = icone_escolhido(id_)
        marca = escolhido.stat().st_mtime_ns if escolhido.exists() else 0
        resumo.update(f"{id_}|{e.stat().st_mtime_ns}|{e.stat().st_size}|{id_ in quebrados}|{marca}|{nomes.get(id_, '')}\n".encode())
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
        return em_data_uri(png, "image/png")
    except OSError as e:
        log.warning("Sem ícone para %s: %s", caminho, e)
        return None


def listar(versao_conhecida=""):
    atalhos = ler_atalhos()
    quebrados = {id_ for id_, e in atalhos.items() if quebrado(e)}
    versao = versao_de(atalhos, quebrados)
    if versao == versao_conhecida:
        return {"versao": versao, "igual": True}
    nomes = ler_nomes()
    return {"versao": versao, "igual": False, "atalhos": [
        {"id": id_, "nome": nomes.get(id_) or nome_legivel(id_), "original": nome_legivel(id_), "quebrado": id_ in quebrados, **icone_do_atalho(id_, e.path)}
        for id_, e in atalhos.items()]}


def ler_nomes():
    try:
        return json.loads(NOMES.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return {}


def gravar_nome(id_, nome):
    """Só o nome mostrado: o arquivo do atalho continua o mesmo. Vazio volta ao original."""
    with trava_nomes:
        nomes = ler_nomes()
        nomes.pop(id_, None)
        if nome and nome != nome_legivel(id_):
            nomes[id_] = nome
        temporario = NOMES.with_suffix(".tmp")
        temporario.write_text(json.dumps(nomes, ensure_ascii=False), encoding="utf-8")
        os.replace(temporario, NOMES)


def icone_escolhido(id_):
    return ICONES_ESCOLHIDOS / f"{hashlib.sha1(id_.lower().encode()).hexdigest()[:20]}.png"


def icone_do_atalho(id_, caminho):
    try:
        return {"icone": em_data_uri(icone_escolhido(id_).read_bytes(), "image/png"), "personalizado": True}
    except FileNotFoundError:
        return {"icone": icone(caminho), "personalizado": False}


def em_data_uri(dados, tipo):
    return f"data:{tipo};base64,{base64.b64encode(dados).decode()}"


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
        raise Erro(500, f"O Windows não conseguiu abrir {ler_nomes().get(id_) or nome_legivel(id_)}") from e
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
        icone_escolhido(destino.stem).unlink(missing_ok=True)  # sobras de um atalho antigo de mesmo nome
        if destino.stem in ler_nomes():
            gravar_nome(destino.stem, "")
    log.info("Cadastrado: %s", destino.name)
    return destino.stem


def cadastrar_disponivel(origem, cod):
    # O wallpaper manda só um código; o caminho sempre sai da lista montada aqui.
    for arquivo in candidatos(origem):
        if codigo(arquivo) == cod:
            return {"ids": [cadastrar(arquivo)]}
    raise Erro(404, "Esse atalho não está mais disponível")


def escolher(*argumentos):
    if not trava_janela.acquire(blocking=False):
        raise Erro(409, "A janela de seleção já está aberta")
    try:
        return shell.escolher_arquivos(*argumentos)
    finally:
        trava_janela.release()


def procurar():
    return {"ids": [cadastrar(c) for c in escolher()]}


# --- edição de um atalho -----------------------------------------------------

def exigir_atalho(id_):
    atalho = ler_atalhos().get(id_)
    if not atalho:
        raise Erro(404, "Atalho não encontrado")
    return atalho


def renomear(id_, nome):
    exigir_atalho(id_)
    if not isinstance(nome, str) or len(nome) > 200:
        raise Erro(400, "Nome inválido")
    gravar_nome(id_, " ".join(nome.split()))
    return {"ok": True}


def procurar_icone(id_):
    """Devolve a figura escolhida; o wallpaper reduz e manda de volta em gravar_icone."""
    exigir_atalho(id_)
    imagens = ";".join(f"*{e}" for e in TIPOS_IMAGEM)
    programas = "*.ico;*.exe;*.lnk;*.url"
    escolha = escolher("Escolha o novo ícone", False,
                       f"Imagens, ícones e programas\0{imagens};{programas}\0Todos os arquivos\0*.*\0")
    if not escolha:
        return {"imagem": None}
    arquivo = Path(escolha[0])
    tipo = TIPOS_IMAGEM.get(arquivo.suffix.lower())
    if not tipo:
        figura = icone(arquivo)
        if not figura:
            raise Erro(400, "Não consegui tirar um ícone desse arquivo")
        return {"imagem": figura}
    if arquivo.stat().st_size > MAX_ICONE_ORIGEM:
        raise Erro(400, "A imagem do ícone passa de 20 MB")
    return {"imagem": em_data_uri(arquivo.read_bytes(), tipo)}


def gravar_icone(id_, png):
    exigir_atalho(id_)
    cabecalho, _, corpo = png.partition(",")
    dados = base64.b64decode(corpo, validate=True)
    if cabecalho != "data:image/png;base64" or not dados.startswith(b"\x89PNG\r\n\x1a\n"):
        raise Erro(400, "Ícone inválido")
    destino = icone_escolhido(id_)
    temporario = destino.with_suffix(f".{threading.get_ident()}.tmp")
    temporario.write_bytes(dados)
    os.replace(temporario, destino)
    return {"ok": True}


def restaurar_icone(id_):
    exigir_atalho(id_)
    icone_escolhido(id_).unlink(missing_ok=True)
    return {"ok": True}


def trocar_programa(id_):
    """O atalho mantém nome, lugar e ícone escolhido; o arquivo antigo vai para os removidos."""
    exigir_atalho(id_)
    escolha = escolher(f"Escolha o programa de {nome_legivel(id_)}", False)
    if not escolha:
        return {"trocado": False}
    arquivo = Path(escolha[0])
    with trava_atalhos:
        antigo = exigir_atalho(id_)
        pronto = arquivo.suffix.lower() in EXTENSOES
        novo = PASTA / f"{id_}{arquivo.suffix.lower() if pronto else '.lnk'}"
        temporario = DADOS / f"novo-{threading.get_ident()}{novo.suffix}"
        if pronto:
            shutil.copy2(arquivo, temporario)
        else:
            shell.criar_atalho(str(temporario), str(arquivo), str(arquivo.parent))
        os.replace(antigo.path, REMOVIDOS / antigo.name)
        os.replace(temporario, novo)
    return {"trocado": True}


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


# --- digitação ---------------------------------------------------------------

def _posicoes(corpo):
    inicio, fim = int(corpo["inicio"]), int(corpo["fim"])
    if not 0 <= inicio <= fim <= MAX_TEXTO:
        raise Erro(400, "Posição inválida")
    return inicio, fim


def comecar_digitacao(corpo):
    texto, limite = corpo["texto"], int(corpo["limite"])
    if not isinstance(texto, str) or not 0 < limite <= MAX_TEXTO or len(texto) > MAX_TEXTO:
        raise Erro(400, "Texto inválido")
    return digitacao.abrir(texto, bool(corpo.get("varias_linhas")), limite, *_posicoes(corpo)).ler(-1)


def exigir_edicao(id_):
    edicao = digitacao.achar(id_)
    if not edicao:
        raise Erro(404, "Essa edição já terminou")
    return edicao


# --- volume -----------------------------------------------------------------

def ler_volume():
    som = volume.ler()
    for app in som["apps"]:
        caminho = app.pop("caminho")
        app["icone"] = icone(caminho) if caminho else None
    return som


def mudar_volume(id_, corpo):
    nivel, mudo = corpo.get("volume"), corpo.get("mudo")
    if nivel is not None and (isinstance(nivel, bool) or not isinstance(nivel, (int, float)) or not 0 <= nivel <= 100):
        raise Erro(400, "Volume inválido")
    if mudo is not None and not isinstance(mudo, bool):
        raise Erro(400, "Volume inválido")
    if not volume.mudar(id_, nivel, mudo):
        raise Erro(404, "Esse programa não está mais com som aberto")
    return {"ok": True}


# --- imagens -----------------------------------------------------------------

def guardar_imagem(origem):
    """Copia para a pasta da API: o original pode ser movido ou apagado sem afetar o wallpaper."""
    origem = Path(origem)
    if origem.suffix.lower() not in TIPOS_IMAGEM:
        raise Erro(400, "Esse arquivo não é uma imagem compatível")
    if origem.stat().st_size > MAX_IMAGEM:
        raise Erro(400, "A imagem passa de 60 MB")
    destino = IMAGENS / f"{secrets.token_hex(16)}{origem.suffix.lower()}"
    shutil.copyfile(origem, destino)
    return {"arquivo": destino.name, "uri": destino.resolve().as_uri()}


def procurar_imagem():
    padroes = ";".join(f"*{extensao}" for extensao in TIPOS_IMAGEM)
    escolha = escolher("Escolha uma imagem para o wallpaper", False, f"Imagens\0{padroes}\0")
    return guardar_imagem(escolha[0]) if escolha else {"arquivo": None}


def ler_imagem(nome):
    # Uma tag <img> não envia o token; o nome sorteado, impossível de adivinhar, faz esse papel.
    if not re.fullmatch(r"[0-9a-f]{32}\.[a-z]+", nome) or not (IMAGENS / nome).is_file():
        raise Erro(404, "Imagem não encontrada")
    return TIPOS_IMAGEM[Path(nome).suffix], (IMAGENS / nome).read_bytes()


def limpar_imagens():
    """Apaga cópias que nenhuma tela usa há mais de uma semana."""
    em_uso = "".join(layout.read_text(encoding="utf-8") for layout in DADOS.glob("layout-*.json"))
    if not em_uso:
        return  # sem os layouts não dá para saber o que está em uso
    for imagem in IMAGENS.iterdir():
        if imagem.name not in em_uso and time.time() - imagem.stat().st_mtime > 7 * 86400:
            imagem.unlink()


# --- layout ------------------------------------------------------------------

def arquivo_layout(tela):
    if not TELAS.fullmatch(tela):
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

    def responder(self, codigo_http, dados=None, tipo="application/json; charset=utf-8"):
        corpo = dados if isinstance(dados, bytes) else (
            b"" if dados is None else json.dumps(dados, ensure_ascii=False).encode())
        self.send_response(codigo_http)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Type", tipo)
        self.send_header("X-Content-Type-Options", "nosniff")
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
            if self.command == "GET" and len(partes) == 2 and partes[0] == "imagens":
                tipo, dados = ler_imagem(partes[1])
                return self.responder(200, dados, tipo)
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
            case ("POST", "imagens", "procurar"):
                return procurar_imagem()
            case ("POST", "atalhos", id_, "icone"):
                return procurar_icone(id_)
            case ("PUT", "atalhos", id_, "icone"):
                return gravar_icone(id_, corpo["png"])
            case ("DELETE", "atalhos", id_, "icone"):
                return restaurar_icone(id_)
            case ("PUT", "atalhos", id_, "nome"):
                return renomear(id_, corpo["nome"])
            case ("POST", "atalhos", id_, "programa"):
                return trocar_programa(id_)
            case ("DELETE", "atalhos", id_):
                return remover(id_)
            case ("POST", "removidos", id_):
                return restaurar(id_)
            case ("GET", "recursos"):
                return {**leitor.ler(), "pcie": leitor.pcie()} if "pcie" in query else leitor.ler()
            case ("POST", "digitacao"):
                return comecar_digitacao(corpo)
            case ("GET", "digitacao", id_):
                return exigir_edicao(id_).ler(int(query.get("versao", -1)))
            case ("PUT", "digitacao", id_):
                exigir_edicao(id_).selecionar(*_posicoes(corpo))
                return {"ok": True}
            case ("DELETE", "digitacao", id_):
                exigir_edicao(id_).encerrar("fora")
                return {"ok": True}
            case ("GET", "volume"):
                return ler_volume()
            case ("PUT", "volume", id_):
                return mudar_volume(id_, corpo)
            case ("POST", "midia", acao) if acao in shell.TECLAS_MIDIA:
                shell.tecla_midia(acao)
                return {"ok": True}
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


def preparar():
    shell.iniciar_com()
    try:
        listar()
        limpar_imagens()
    except OSError:
        log.exception("Falha ao preparar os ícones e imagens")
    finally:
        shell.encerrar_com()


def main():
    inicio = time.perf_counter()
    for pasta in (PASTA, DADOS, ICONES, REMOVIDOS, IMAGENS, ICONES_ESCOLHIDOS):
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
    threading.Thread(target=preparar, daemon=True).start()
    servidor.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main())
