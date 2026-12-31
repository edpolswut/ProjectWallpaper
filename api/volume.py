"""Volume geral e de cada programa, pela Core Audio do Windows, só com ctypes.

Um programa pode ter várias sessões de som (abas, processos, saídas diferentes): aqui ele aparece uma vez só.
"""
import ctypes
import hashlib
from ctypes import POINTER, byref, c_float, c_int, c_uint, c_void_p, c_wchar_p, wintypes

from shell_windows import GUID, _metodo, _soltar, _verificar, ole32

kernel32 = ctypes.WinDLL("kernel32")
versao = ctypes.WinDLL("version")
kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
kernel32.OpenProcess.restype = wintypes.HANDLE
kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
kernel32.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, c_wchar_p, POINTER(wintypes.DWORD)]
versao.GetFileVersionInfoSizeW.argtypes = [c_wchar_p, c_void_p]
versao.GetFileVersionInfoW.argtypes = [c_wchar_p, wintypes.DWORD, wintypes.DWORD, c_void_p]
versao.VerQueryValueW.argtypes = [c_void_p, c_wchar_p, POINTER(c_void_p), POINTER(c_uint)]

CLSID_ENUMERADOR = GUID("bcde0395-e52f-467c-8e3d-c4579291692e")
IID_ENUMERADOR = GUID("a95664d2-9614-4f35-a746-de8db63617e6")
IID_SESSOES = GUID("77aa99a0-1bd6-484f-8bc7-2c654c9a9b6f")
IID_SESSAO = GUID("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d")
IID_VOLUME = GUID("87ce5498-68d6-44e5-9215-6da47ef883d8")
IID_GERAL = GUID("5cdf2c82-841e-4546-9722-0cf74078229a")
ENCERRADA = 2
SISTEMA = "sistema"
nomes = {}  # caminho do programa -> nome


class _Objetos:
    """Guarda os objetos COM abertos e solta todos no fim."""

    def __enter__(self):
        self.abertos = []
        return self

    def __exit__(self, *_):
        for objeto in reversed(self.abertos):
            _soltar(objeto)

    def obter(self, dono, indice, *argumentos):
        """Chama um método cujo último parâmetro devolve um objeto. argumentos: (tipo, valor)."""
        novo = c_void_p()
        tipos = [t for t, _ in argumentos]
        _verificar(_metodo(dono, indice, *tipos, POINTER(c_void_p))(dono, *[v for _, v in argumentos], byref(novo)),
                   "abrir o som")
        self.abertos.append(novo)
        return novo

    def interface(self, dono, iid):
        return self.obter(dono, 0, (POINTER(GUID), byref(iid)))

    def ativar(self, saida, iid):
        return self.obter(saida, 3, (POINTER(GUID), byref(iid)), (wintypes.DWORD, 23), (c_void_p, None))

    def enumerador(self):
        novo = c_void_p()
        _verificar(ole32.CoCreateInstance(byref(CLSID_ENUMERADOR), None, 23, byref(IID_ENUMERADOR), byref(novo)),
                   "abrir o som")
        self.abertos.append(novo)
        return novo


def _ler(objeto, indice, tipo):
    valor = tipo()
    _verificar(_metodo(objeto, indice, POINTER(tipo))(objeto, byref(valor)), "ler o som")
    return valor.value


def _gravar(objeto, indice, tipo, valor):
    _verificar(_metodo(objeto, indice, tipo, c_void_p)(objeto, valor, None), "mudar o som")


def _programa(pid):
    processo = kernel32.OpenProcess(0x1000, False, pid)  # só o direito de perguntar o caminho
    if not processo:
        return ""
    try:
        caminho, tamanho = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
        return caminho.value if kernel32.QueryFullProcessImageNameW(processo, 0, caminho, byref(tamanho)) else ""
    finally:
        kernel32.CloseHandle(processo)


def _descricao(caminho):
    """O nome que o próprio programa declara, como 'Google Chrome' em vez de 'chrome'."""
    tamanho = versao.GetFileVersionInfoSizeW(caminho, None)
    dados, valor, lido = ctypes.create_string_buffer(tamanho or 1), c_void_p(), c_uint()
    if not tamanho or not versao.GetFileVersionInfoW(caminho, 0, tamanho, dados):
        return ""
    if not versao.VerQueryValueW(dados, r"\VarFileInfo\Translation", byref(valor), byref(lido)) or lido.value < 4:
        return ""
    lingua, pagina = ctypes.cast(valor, POINTER(wintypes.WORD))[:2]
    campo = rf"\StringFileInfo\{lingua:04x}{pagina:04x}\FileDescription"
    if not versao.VerQueryValueW(dados, campo, byref(valor), byref(lido)) or not lido.value:
        return ""
    return ctypes.wstring_at(valor.value, lido.value).split("\0")[0].strip()


def _nome(caminho):
    if caminho not in nomes:
        nomes[caminho] = _descricao(caminho) or caminho.rsplit("\\", 1)[-1].rsplit(".", 1)[0]
    return nomes[caminho]


def _sessoes(com):
    """(id, caminho, sessão) de tudo o que tem som, em todas as saídas ligadas."""
    saidas = com.obter(com.enumerador(), 3, (c_int, 0), (wintypes.DWORD, 1))
    for i in range(_ler(saidas, 3, c_uint)):
        try:
            gerente = com.ativar(com.obter(saidas, 4, (c_uint, i)), IID_SESSOES)
            lista = com.obter(gerente, 5)
            quantas = _ler(lista, 3, c_int)
        except OSError:
            continue  # saída que sumiu no meio da leitura
        for j in range(quantas):
            try:
                sessao = com.interface(com.obter(lista, 4, (c_int, j)), IID_SESSAO)
                if _ler(sessao, 3, c_int) == ENCERRADA:
                    continue
                if _metodo(sessao, 15)(sessao) == 0:
                    yield SISTEMA, "", sessao
                    continue
                pid = wintypes.DWORD()
                _metodo(sessao, 14, POINTER(wintypes.DWORD))(sessao, byref(pid))
                caminho = _programa(pid.value) if pid.value else ""
                if caminho:
                    yield hashlib.sha1(caminho.lower().encode()).hexdigest()[:16], caminho, sessao
            except OSError:
                continue


def _geral(com):
    return com.ativar(com.obter(com.enumerador(), 4, (c_int, 0), (c_int, 1)), IID_GERAL)


def ler():
    with _Objetos() as com:
        try:
            volume = _geral(com)
            geral = {"volume": round(_ler(volume, 9, c_float) * 100), "mudo": bool(_ler(volume, 15, wintypes.BOOL))}
        except OSError:
            return {"geral": None, "apps": []}  # nenhuma saída de som ligada
        apps = {}
        for id_, caminho, sessao in _sessoes(com):
            controle = com.interface(sessao, IID_VOLUME)
            nivel, mudo = round(_ler(controle, 4, c_float) * 100), bool(_ler(controle, 6, wintypes.BOOL))
            tocando = _ler(sessao, 3, c_int) == 1
            app = apps.setdefault(id_, {"id": id_, "nome": _nome(caminho) if caminho else "Sons do sistema",
                                        "caminho": caminho, "volume": nivel, "mudo": True, "tocando": False})
            app["volume"] = max(app["volume"], nivel)
            app["mudo"] = app["mudo"] and mudo
            app["tocando"] = app["tocando"] or tocando
    return {"geral": geral, "apps": sorted(apps.values(), key=lambda a: (a["id"] == SISTEMA, a["nome"].lower()))}


def mudar(id_, nivel=None, mudo=None):
    """Devolve False quando o programa não tem mais som aberto."""
    with _Objetos() as com:
        if id_ == "geral":
            alvos, posicoes = [_geral(com)], (7, 14)
        else:
            alvos = [com.interface(sessao, IID_VOLUME) for i, _, sessao in _sessoes(com) if i == id_]
            posicoes = (3, 5)
        for alvo in alvos:
            if nivel is not None:
                _gravar(alvo, posicoes[0], c_float, nivel / 100)
            if mudo is not None:
                _gravar(alvo, posicoes[1], wintypes.BOOL, mudo)
        return bool(alvos)
