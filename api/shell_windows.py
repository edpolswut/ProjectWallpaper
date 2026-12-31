"""Acesso ao shell do Windows só com ctypes: ícones em PNG, criação de .lnk e janela de seleção.

Evita pywin32 e Pillow, que eram a maior parte do tamanho e do tempo de abertura do executável.
"""
import ctypes
import struct
import uuid
import zlib
from ctypes import POINTER, byref, c_int, c_void_p, c_wchar_p, wintypes

ole32 = ctypes.WinDLL("ole32")
shell32 = ctypes.WinDLL("shell32")
gdi32 = ctypes.WinDLL("gdi32")
user32 = ctypes.WinDLL("user32")
comdlg32 = ctypes.WinDLL("comdlg32")

HRESULT = ctypes.c_long


class GUID(ctypes.Structure):
    _fields_ = [("dados", ctypes.c_ubyte * 16)]

    def __init__(self, texto):
        super().__init__((ctypes.c_ubyte * 16)(*uuid.UUID(texto).bytes_le))


class SIZE(ctypes.Structure):
    _fields_ = [("cx", c_int), ("cy", c_int)]


class BITMAPINFOHEADER(ctypes.Structure):
    _fields_ = [
        ("biSize", wintypes.DWORD), ("biWidth", wintypes.LONG), ("biHeight", wintypes.LONG),
        ("biPlanes", wintypes.WORD), ("biBitCount", wintypes.WORD), ("biCompression", wintypes.DWORD),
        ("biSizeImage", wintypes.DWORD), ("biXPelsPerMeter", wintypes.LONG),
        ("biYPelsPerMeter", wintypes.LONG), ("biClrUsed", wintypes.DWORD), ("biClrImportant", wintypes.DWORD),
    ]


class OPENFILENAMEW(ctypes.Structure):
    _fields_ = [
        ("lStructSize", wintypes.DWORD), ("hwndOwner", wintypes.HWND), ("hInstance", wintypes.HINSTANCE),
        ("lpstrFilter", c_void_p), ("lpstrCustomFilter", c_void_p), ("nMaxCustFilter", wintypes.DWORD),
        ("nFilterIndex", wintypes.DWORD), ("lpstrFile", c_void_p), ("nMaxFile", wintypes.DWORD),
        ("lpstrFileTitle", c_void_p), ("nMaxFileTitle", wintypes.DWORD), ("lpstrInitialDir", c_wchar_p),
        ("lpstrTitle", c_wchar_p), ("Flags", wintypes.DWORD), ("nFileOffset", wintypes.WORD),
        ("nFileExtension", wintypes.WORD), ("lpstrDefExt", c_wchar_p), ("lCustData", wintypes.LPARAM),
        ("lpfnHook", c_void_p), ("lpTemplateName", c_wchar_p), ("pvReserved", c_void_p),
        ("dwReserved", wintypes.DWORD), ("FlagsEx", wintypes.DWORD),
    ]


ole32.CoInitializeEx.argtypes = [c_void_p, wintypes.DWORD]
ole32.CoCreateInstance.argtypes = [POINTER(GUID), c_void_p, wintypes.DWORD, POINTER(GUID), POINTER(c_void_p)]
ole32.CoCreateInstance.restype = HRESULT
shell32.SHCreateItemFromParsingName.argtypes = [c_wchar_p, c_void_p, POINTER(GUID), POINTER(c_void_p)]
shell32.SHCreateItemFromParsingName.restype = HRESULT
shell32.SHGetFolderPathW.argtypes = [wintypes.HWND, c_int, wintypes.HANDLE, wintypes.DWORD, c_wchar_p]
gdi32.GetDIBits.argtypes = [wintypes.HDC, wintypes.HBITMAP, wintypes.UINT, wintypes.UINT, c_void_p,
                            c_void_p, wintypes.UINT]
gdi32.DeleteObject.argtypes = [wintypes.HGDIOBJ]
user32.GetDC.argtypes = [wintypes.HWND]
user32.GetDC.restype = wintypes.HDC
user32.ReleaseDC.argtypes = [wintypes.HWND, wintypes.HDC]
user32.CreateWindowExW.argtypes = [wintypes.DWORD, c_wchar_p, c_wchar_p, wintypes.DWORD, c_int, c_int, c_int,
                                   c_int, wintypes.HWND, wintypes.HMENU, wintypes.HINSTANCE, c_void_p]
user32.CreateWindowExW.restype = wintypes.HWND
user32.SetForegroundWindow.argtypes = [wintypes.HWND]
user32.DestroyWindow.argtypes = [wintypes.HWND]
user32.keybd_event.argtypes = [wintypes.BYTE, wintypes.BYTE, wintypes.DWORD, ctypes.c_size_t]
comdlg32.GetOpenFileNameW.argtypes = [POINTER(OPENFILENAMEW)]

IID_IMAGE_FACTORY = GUID("bcc18b79-ba16-442f-80c4-8a59c30c463b")
CLSID_SHELL_LINK = GUID("00021401-0000-0000-c000-000000000046")
IID_SHELL_LINK_W = GUID("000214f9-0000-0000-c000-000000000046")
IID_PERSIST_FILE = GUID("0000010b-0000-0000-c000-000000000046")


def iniciar_com():
    """Cada thread que fala com o shell precisa disto; a falta causava o erro 'CoInitialize não foi chamado'."""
    ole32.CoInitializeEx(None, 0x2)


def encerrar_com():
    ole32.CoUninitialize()


def _metodo(objeto, indice, *tipos):
    tabela = ctypes.cast(objeto, POINTER(POINTER(c_void_p)))[0]
    return ctypes.WINFUNCTYPE(HRESULT, c_void_p, *tipos)(tabela[indice])


def _soltar(objeto):
    if objeto:
        _metodo(objeto, 2)(objeto)


def _verificar(resultado, acao):
    if resultado < 0:
        raise OSError(f"{acao} falhou (0x{resultado & 0xFFFFFFFF:08X})")


def pasta_especial(csidl):
    destino = ctypes.create_unicode_buffer(260)
    return destino.value if shell32.SHGetFolderPathW(None, csidl, None, 0, destino) == 0 else ""


def _png(largura, altura, rgba):
    def bloco(tipo, dados):
        return struct.pack(">I", len(dados)) + tipo + dados + struct.pack(">I", zlib.crc32(tipo + dados))

    passo = largura * 4
    linhas = b"".join(b"\0" + rgba[i:i + passo] for i in range(0, len(rgba), passo))
    return (b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", struct.pack(">IIBBBBB", largura, altura, 8, 6, 0, 0, 0))
            + bloco(b"IDAT", zlib.compress(linhas, 6)) + bloco(b"IEND", b""))


def _recortar(largura, altura, px):
    """Tira a borda transparente: programas antigos têm um ícone pequeno perdido numa tela grande."""
    passo = largura * 4
    linhas = [y for y in range(altura) if any(px[y * passo + 3:(y + 1) * passo:4])]
    if not linhas:
        raise OSError("ícone vazio")
    colunas = [x for x in range(largura) if any(px[x * 4 + 3::passo])]
    topo, esquerda = linhas[0], colunas[0]
    lado = max(linhas[-1] - topo, colunas[-1] - esquerda) + 1
    topo = max(0, min(topo - (lado - (linhas[-1] - topo + 1)) // 2, altura - lado))
    esquerda = max(0, min(esquerda - (lado - (colunas[-1] - esquerda + 1)) // 2, largura - lado))
    return lado, b"".join(px[y * passo + esquerda * 4:y * passo + (esquerda + lado) * 4]
                          for y in range(topo, topo + lado))


def _tem_moldura(lado, px):
    """O Explorer cerca ícones que só existem em tamanho pequeno com uma linha fina."""
    passo = lado * 4
    meio = lado // 2 * 4 + 3
    return (px[meio] or px[passo + meio]) and not any(px[y * passo + meio] for y in range(3, 10))


def icone_png(caminho, tamanho=96):
    """Ícone que o Explorer mostraria para o caminho (atalho, programa, pasta ou item do shell)."""
    fabrica, bitmap = c_void_p(), wintypes.HBITMAP()
    _verificar(shell32.SHCreateItemFromParsingName(caminho, None, byref(IID_IMAGE_FACTORY), byref(fabrica)),
               "abrir item")
    try:
        # 0x4 = SIIGBF_ICONONLY
        _verificar(_metodo(fabrica, 3, SIZE, c_int, POINTER(wintypes.HBITMAP))(
            fabrica, SIZE(tamanho, tamanho), 0x4, byref(bitmap)), "ler ícone")
    finally:
        _soltar(fabrica)

    tela = user32.GetDC(None)
    try:
        info = BITMAPINFOHEADER(biSize=40, biWidth=tamanho, biHeight=-tamanho, biPlanes=1, biBitCount=32)
        dados = ctypes.create_string_buffer(tamanho * tamanho * 4)
        # O Windows espera um BITMAPINFO, que tem espaço para cores depois do cabeçalho.
        cabecalho = ctypes.create_string_buffer(bytes(info), 40 + 16)
        if not gdi32.GetDIBits(tela, bitmap, 0, tamanho, dados, cabecalho, 0):
            raise OSError("ler pixels do ícone falhou")
    finally:
        user32.ReleaseDC(None, tela)
        gdi32.DeleteObject(bitmap)

    px = bytearray(dados.raw)
    px[0::4], px[2::4] = px[2::4], px[0::4]
    if not any(px[3::4]):  # ícone antigo, sem canal alfa
        px[3::4] = b"\xff" * (tamanho * tamanho)
    for i in range(0, len(px), 4):  # o shell entrega as cores multiplicadas pelo alfa
        a = px[i + 3]
        if 0 < a < 255:
            for c in (i, i + 1, i + 2):
                px[c] = min(255, px[c] * 255 // a)
    if tamanho > 48 and _tem_moldura(tamanho, px):
        return icone_png(caminho, 48)
    lado, recorte = _recortar(tamanho, tamanho, px)
    return _png(lado, lado, recorte)


def criar_atalho(destino, alvo, pasta_trabalho):
    link, arquivo = c_void_p(), c_void_p()
    _verificar(ole32.CoCreateInstance(byref(CLSID_SHELL_LINK), None, 1, byref(IID_SHELL_LINK_W), byref(link)),
               "criar atalho")
    try:
        _verificar(_metodo(link, 20, c_wchar_p)(link, alvo), "definir destino")
        _verificar(_metodo(link, 9, c_wchar_p)(link, pasta_trabalho), "definir pasta")
        _verificar(_metodo(link, 0, POINTER(GUID), POINTER(c_void_p))(
            link, byref(IID_PERSIST_FILE), byref(arquivo)), "preparar gravação")
        _verificar(_metodo(arquivo, 6, c_wchar_p, c_int)(arquivo, destino, 1), "gravar atalho")
    finally:
        _soltar(arquivo)
        _soltar(link)


def destino_do_atalho(caminho):
    """Caminho gravado no .lnk, ou "" quando ele aponta para um item do shell (Lixeira, apps da loja)."""
    link, arquivo = c_void_p(), c_void_p()
    _verificar(ole32.CoCreateInstance(byref(CLSID_SHELL_LINK), None, 1, byref(IID_SHELL_LINK_W), byref(link)),
               "ler atalho")
    try:
        _verificar(_metodo(link, 0, POINTER(GUID), POINTER(c_void_p))(
            link, byref(IID_PERSIST_FILE), byref(arquivo)), "ler atalho")
        _verificar(_metodo(arquivo, 5, c_wchar_p, wintypes.DWORD)(arquivo, caminho, 0), "abrir atalho")
        destino = ctypes.create_unicode_buffer(1024)
        # 0x4 = SLGP_RAWPATH: o texto original, com variáveis como %ProgramFiles%
        _verificar(_metodo(link, 3, c_void_p, c_int, c_void_p, wintypes.DWORD)(link, destino, 1024, None, 0x4),
                   "ler destino")
        return destino.value
    finally:
        _soltar(arquivo)
        _soltar(link)


TECLAS_MIDIA = {"anterior": 0xB1, "alternar": 0xB3, "proxima": 0xB0}


def tecla_midia(nome):
    tecla = TECLAS_MIDIA[nome]
    user32.keybd_event(tecla, 0, 1, 0)
    user32.keybd_event(tecla, 0, 1 | 2, 0)


def escolher_arquivos(titulo="Escolha o que vai para o wallpaper", varios=True,
                      filtro="Programas e atalhos\0*.exe;*.lnk;*.url;*.bat;*.cmd\0Todos os arquivos\0*.*\0"):
    """Abre a janela nativa de seleção na frente das outras e devolve os caminhos escolhidos."""
    filtro = ctypes.create_unicode_buffer(filtro)
    caminhos = ctypes.create_unicode_buffer(32768)
    # Dono invisível e sempre no topo: sem ele a janela abriria atrás dos programas abertos.
    dono = user32.CreateWindowExW(0x8 | 0x80, "STATIC", "Atalhos do wallpaper", 0x80000000,
                                  user32.GetSystemMetrics(0) // 2, user32.GetSystemMetrics(1) // 3,
                                  0, 0, None, None, None, None)
    user32.SetForegroundWindow(dono)
    try:
        pedido = OPENFILENAMEW(
            lStructSize=ctypes.sizeof(OPENFILENAMEW), hwndOwner=dono,
            lpstrFilter=ctypes.addressof(filtro), lpstrFile=ctypes.addressof(caminhos), nMaxFile=32768,
            lpstrTitle=titulo,
            # EXPLORER | ALLOWMULTISELECT | FILEMUSTEXIST | NOCHANGEDIR | HIDEREADONLY | NODEREFERENCELINKS
            Flags=0x80000 | (0x200 if varios else 0) | 0x1000 | 0x8 | 0x4 | 0x100000)
        if not comdlg32.GetOpenFileNameW(byref(pedido)):
            return []
    finally:
        user32.DestroyWindow(dono)
    partes = caminhos[:].split("\0\0")[0].split("\0")
    return partes if len(partes) == 1 else [f"{partes[0].rstrip(chr(92))}\\{nome}" for nome in partes[1:]]
