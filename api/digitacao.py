"""Teclado para o wallpaper, que não recebe nenhum do Wallpaper Engine.

Um campo de texto do Windows, invisível, fica com o foco enquanto a pessoa escreve; o wallpaper desenha o que há nele.
Por ser um campo comum, acentos, colar, desfazer e seleção já funcionam, e nada é lido quando o foco está em outro lugar.
"""
import ctypes
import secrets
import threading
import time
from array import array
from ctypes import POINTER, byref, c_int, c_void_p, c_wchar_p, wintypes

user32 = ctypes.WinDLL("user32")
kernel32 = ctypes.WinDLL("kernel32")
HWND = wintypes.HWND
user32.CreateWindowExW.argtypes = [wintypes.DWORD, c_wchar_p, c_wchar_p, wintypes.DWORD, c_int, c_int, c_int, c_int,
                                   HWND, c_void_p, c_void_p, c_void_p]
user32.CreateWindowExW.restype = HWND
user32.GetForegroundWindow.restype = HWND
for nome in ("SetForegroundWindow", "SetFocus", "DestroyWindow", "IsWindow", "GetWindowTextLengthW"):
    getattr(user32, nome).argtypes = [HWND]
user32.GetWindowThreadProcessId.argtypes = [HWND, c_void_p]
user32.SetLayeredWindowAttributes.argtypes = [HWND, wintypes.DWORD, wintypes.BYTE, wintypes.DWORD]
user32.GetWindowTextW.argtypes = [HWND, c_wchar_p, c_int]
user32.SendMessageW.argtypes = [HWND, wintypes.UINT, c_void_p, c_void_p]
user32.PostMessageW.argtypes = [HWND, wintypes.UINT, c_void_p, c_void_p]
user32.PeekMessageW.argtypes = [c_void_p, HWND, wintypes.UINT, wintypes.UINT, wintypes.UINT]
user32.TranslateMessage.argtypes = user32.DispatchMessageW.argtypes = [POINTER(wintypes.MSG)]

EM_GETSEL, EM_SETSEL, EM_SETLIMITTEXT, EM_REPLACESEL = 0xB0, 0xB1, 0xC5, 0xC2
WM_KEYDOWN, WM_CHAR = 0x100, 0x102
ENTER, ESC, LETRA_A, CTRL = 13, 27, 0x41, 0x11
SEM_FOCO = .3      # tempo sem foco que encerra a edição
INSISTIR = .5      # o clique que abriu a edição ainda pode devolver o foco à área de trabalho
ABANDONO = 6       # o wallpaper parou de perguntar: recarregou ou fechou

atual = None
trava = threading.Lock()


def _unidades(texto):
    """O Windows e o JavaScript contam posições em UTF-16; o Python, não."""
    return array("H", texto.encode("utf-16-le", "surrogatepass"))


def focar(janela):
    if user32.SetForegroundWindow(janela) and user32.GetForegroundWindow() == janela:
        return
    dona, eu = user32.GetWindowThreadProcessId(user32.GetForegroundWindow(), None), kernel32.GetCurrentThreadId()
    if dona and dona != eu:
        user32.AttachThreadInput(eu, dona, True)
        user32.SetForegroundWindow(janela)
        user32.SetFocus(janela)
        user32.AttachThreadInput(eu, dona, False)


def com_foco(janela):
    return user32.GetForegroundWindow() == janela


class Edicao:
    """estado: 'digitando' e, no fim, 'enter', 'esc' ou 'fora' (o foco foi para outro lugar)."""

    def __init__(self, texto, varias_linhas, limite, inicio, fim):
        self.id = secrets.token_hex(8)
        self.varias, self.limite = varias_linhas, limite
        self.mudou = threading.Condition()
        self.versao, self.estado = 0, "digitando"
        self.texto, self.inicio, self.fim = texto, inicio, fim
        self.selecao = (inicio, fim)   # pedida pelo wallpaper, ainda não aplicada
        self.visto = time.monotonic()
        self.janela = None
        pronta = threading.Event()
        threading.Thread(target=self._rodar, args=(pronta,), daemon=True).start()
        pronta.wait(3)

    # --- chamados pelas rotas

    def ler(self, versao, espera=2):
        with self.mudou:
            self.visto = time.monotonic()
            self.mudou.wait_for(lambda: self.versao != versao or self.estado != "digitando", espera)
            self.visto = time.monotonic()
            return {"id": self.id, "versao": self.versao, "estado": self.estado,
                    "texto": self.texto, "inicio": self.inicio, "fim": self.fim}

    def selecionar(self, inicio, fim):
        self.selecao = (inicio, fim)
        self._acordar()

    def encerrar(self, estado):
        with self.mudou:
            if self.estado == "digitando":
                self.estado = estado
                self.mudou.notify_all()
        self._acordar()

    def _acordar(self):
        if self.janela:
            user32.PostMessageW(self.janela, 0, None, None)

    # --- na thread da janela

    def _rodar(self, pronta):
        anterior = user32.GetForegroundWindow()
        ponto = wintypes.POINT()
        user32.GetCursorPos(byref(ponto))   # o painel de emojis do Windows abre perto daqui
        # POPUP | VISIBLE | AUTOHSCROLL, e no texto longo MULTILINE | AUTOVSCROLL | WANTRETURN
        estilo = 0x90000080 | (0x1044 if self.varias else 0)
        # TOPMOST | TOOLWINDOW | LAYERED | TRANSPARENT: não aparece, nem na barra de tarefas, e não recebe cliques
        self.janela = janela = user32.CreateWindowExW(0x800A8, "EDIT", self.texto.replace("\n", "\r\n"), estilo,
                                                      ponto.x, ponto.y, 1, 1, None, None, None, None)
        user32.SetLayeredWindowAttributes(janela, 0, 0, 2)
        user32.SendMessageW(janela, EM_SETLIMITTEXT, self.limite, None)
        try:
            self._receber(janela, pronta)
        finally:
            pronta.set()
            self.encerrar("fora")
            if user32.IsWindow(janela):
                if com_foco(janela) and anterior:
                    user32.SetForegroundWindow(anterior)
                user32.DestroyWindow(janela)

    def _receber(self, janela, pronta):
        mensagem = wintypes.MSG()
        insistir = perdeu = 0
        while self.estado == "digitando" and user32.IsWindow(janela):
            agora = time.monotonic()
            if self.selecao:
                (inicio, fim), self.selecao = self.selecao, None
                unidades = _unidades(self.texto)
                bruto = lambda p: p + unidades[:p].count(10)   # no campo, cada quebra ocupa dois lugares
                user32.SendMessageW(janela, EM_SETSEL, bruto(inicio), bruto(fim))
                insistir = agora + INSISTIR
            if com_foco(janela):
                perdeu = 0
            elif agora < insistir:
                focar(janela)
            else:
                perdeu = perdeu or agora
                if agora - perdeu > SEM_FOCO:
                    return self.encerrar("fora")
            if agora - self.visto > ABANDONO:
                return self.encerrar("fora")
            self._publicar(janela)
            pronta.set()
            user32.MsgWaitForMultipleObjects(0, None, False, 50, 0x4FF)
            while user32.PeekMessageW(byref(mensagem), None, 0, 0, 1):
                if not self._tecla_especial(janela, mensagem):
                    user32.TranslateMessage(byref(mensagem))
                    user32.DispatchMessageW(byref(mensagem))
                if self.estado != "digitando":
                    return

    def _tecla_especial(self, janela, mensagem):
        if mensagem.message == WM_KEYDOWN:
            if mensagem.wParam == ESC or mensagem.wParam == ENTER and not self.varias:
                self._publicar(janela)
                self.encerrar("esc" if mensagem.wParam == ESC else "enter")
                return True
            if mensagem.wParam == LETRA_A and user32.GetKeyState(CTRL) & 0x8000:
                user32.SendMessageW(janela, EM_SETSEL, 0, -1)
                return True
        # Ctrl+Backspace chega como o caractere 127; Ctrl+A, como o 1. O campo escreveria um quadradinho.
        if mensagem.message == WM_CHAR and mensagem.wParam in (1, 127):
            if mensagem.wParam == 127:
                self._apagar_palavra(janela)
            return True
        return False

    def _apagar_palavra(self, janela):
        texto, inicio, fim = self._ler_campo(janela)
        if inicio == fim:
            while inicio and texto[inicio - 1] in (32, 10, 13):
                inicio -= 1
            while inicio and texto[inicio - 1] not in (32, 10, 13):
                inicio -= 1
            user32.SendMessageW(janela, EM_SETSEL, inicio, fim)
        vazio = ctypes.create_unicode_buffer("")
        user32.SendMessageW(janela, EM_REPLACESEL, 1, ctypes.addressof(vazio))

    @staticmethod
    def _ler_campo(janela):
        tamanho = user32.GetWindowTextLengthW(janela) + 1
        campo = ctypes.create_unicode_buffer(tamanho)
        user32.GetWindowTextW(janela, campo, tamanho)
        inicio, fim = wintypes.DWORD(), wintypes.DWORD()
        user32.SendMessageW(janela, EM_GETSEL, ctypes.addressof(inicio), ctypes.addressof(fim))
        return _unidades(campo.value), inicio.value, fim.value

    def _publicar(self, janela):
        bruto, inicio, fim = self._ler_campo(janela)
        novo = (bruto.tobytes().decode("utf-16-le", "replace").replace("\r", ""),
                inicio - bruto[:inicio].count(13), fim - bruto[:fim].count(13))
        if novo != (self.texto, self.inicio, self.fim):
            with self.mudou:
                self.texto, self.inicio, self.fim = novo
                self.versao += 1
                self.mudou.notify_all()


def abrir(texto, varias_linhas, limite, inicio, fim):
    """Só existe uma edição por vez, como só existe um foco."""
    global atual
    with trava:
        if atual:
            atual.encerrar("fora")
        atual = Edicao(texto, varias_linhas, limite, inicio, fim)
        return atual


def achar(id_):
    return atual if atual and atual.id == id_ else None
