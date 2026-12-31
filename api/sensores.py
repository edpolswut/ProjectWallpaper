"""Temperatura da CPU, lida de um programa de sensores aberto: HWiNFO ou Core Temp.

O Windows só entrega o sensor do processador a drivers, e as zonas térmicas da placa-mãe não são a CPU."""
import ctypes
import struct
import time
import winreg
from ctypes import c_size_t, c_void_p, c_wchar_p, wintypes

kernel32 = ctypes.WinDLL("kernel32")
kernel32.OpenFileMappingW.argtypes = [wintypes.DWORD, wintypes.BOOL, c_wchar_p]
kernel32.OpenFileMappingW.restype = wintypes.HANDLE
kernel32.MapViewOfFile.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.DWORD, wintypes.DWORD, c_size_t]
kernel32.MapViewOfFile.restype = c_void_p
kernel32.UnmapViewOfFile.argtypes = [c_void_p]
kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
kernel32.VirtualQuery.argtypes = [c_void_p, c_void_p, c_size_t]
kernel32.VirtualQuery.restype = c_size_t

HWINFO, CORE_TEMP = "Global\\HWiNFO_SENS_SM2", "CoreTempMappingObjectEx"
GADGET = r"Software\HWiNFO64\VSB"
VALIDADE = 30  # segundos; o HWiNFO fechado deixa o último valor no registro
# Nomes do sensor geral, do melhor para o pior: Intel, AMD, e o mais quente dos núcleos.
NOMES = ("cpu package", "cpu (tctl/tdie)", "cpu (tctl)", "cpu (tdie)", "cpu die (average)", "core max")


class REGIAO(ctypes.Structure):
    _fields_ = [("base", c_void_p), ("alocacao", c_void_p), ("protecao", wintypes.DWORD), ("particao", wintypes.WORD),
                ("tamanho", c_size_t), ("estado", wintypes.DWORD), ("acesso", wintypes.DWORD), ("tipo", wintypes.DWORD)]


def _memoria(nome):
    """Copia uma memória compartilhada inteira, ou None se o programa não está aberto."""
    alca = kernel32.OpenFileMappingW(4, False, nome)
    if not alca:
        return None
    try:
        endereco = kernel32.MapViewOfFile(alca, 4, 0, 0, 0)
        if not endereco:
            return None
        try:
            regiao = REGIAO()
            kernel32.VirtualQuery(endereco, ctypes.byref(regiao), ctypes.sizeof(regiao))
            return ctypes.string_at(endereco, regiao.tamanho)
        finally:
            kernel32.UnmapViewOfFile(endereco)
    finally:
        kernel32.CloseHandle(alca)


def _melhor(leituras):
    """leituras: (nome, graus). A primeira de NOMES que existir e fizer sentido."""
    achadas = {nome.strip().lower(): graus for nome, graus in reversed(leituras) if 0 < graus < 130}
    return next((round(achadas[n]) for n in NOMES if n in achadas), None)


def _hwinfo():
    dados = _memoria(HWINFO)
    if not dados or dados[:4] not in (b"HWiS", b"SiWH"):
        return None
    inicio, tamanho, quantas = struct.unpack_from("<III", dados, 32)
    leituras = []
    for i in range(quantas):
        p = inicio + i * tamanho
        if struct.unpack_from("<I", dados, p)[0] == 1:  # 1 = temperatura
            nome = dados[p + 12:p + 140].split(b"\0")[0].decode("mbcs", "replace")
            leituras.append((nome, struct.unpack_from("<d", dados, p + 284)[0]))
    return _melhor(leituras)


def _gadget():
    """Os valores que o HWiNFO publica no registro, sem o limite de 12 horas da memória compartilhada."""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, GADGET) as chave:
            _, quantos, mudou = winreg.QueryInfoKey(chave)
            if time.time() - (mudou / 1e7 - 11644473600) > VALIDADE:
                return None
            valores = {n.lower(): v for n, v, _ in (winreg.EnumValue(chave, i) for i in range(quantos))}
    except OSError:
        return None
    leituras = []
    for nome, rotulo in valores.items():
        if nome.startswith("label"):
            try:
                leituras.append((str(rotulo), float(str(valores[f"valueraw{nome[5:]}"]).replace(",", "."))))
            except (KeyError, ValueError):
                continue
    return _melhor(leituras)


def _core_temp():
    dados = _memoria(CORE_TEMP)
    if not dados or len(dados) < 2686:
        return None
    limites = struct.unpack_from("<128I", dados, 1024)
    nucleos, processadores = struct.unpack_from("<II", dados, 1536)
    graus = list(struct.unpack_from("<256f", dados, 1544)[:min(256, nucleos * max(1, processadores))])
    if not graus:
        return None
    if dados[2685]:  # distância até o limite, em vez da temperatura
        graus = [limites[0] - g for g in graus]
    if dados[2684]:
        graus = [(g - 32) / 1.8 for g in graus]
    return round(max(graus))


def cpu():
    for fonte in (_hwinfo, _gadget, _core_temp):
        try:
            graus = fonte()
        except (struct.error, OSError):
            continue
        if graus is not None:
            return graus
    return None
