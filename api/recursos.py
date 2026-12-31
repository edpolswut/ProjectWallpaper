"""Uso do computador lido direto do Windows (kernel32) e da placa NVIDIA (NVML), com ctypes.

Dado que a máquina não oferece vem como None, e o wallpaper esconde o medidor."""
import ctypes
import os
import threading
import time
from ctypes import byref, c_size_t, c_uint, c_ulonglong, c_void_p, wintypes

import sensores

kernel32 = ctypes.WinDLL("kernel32")
INTERVALO = .8  # as duas telas perguntam: respostas próximas reaproveitam a mesma leitura


class MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [("tamanho", wintypes.DWORD), ("uso", wintypes.DWORD)] + [
        (n, c_ulonglong) for n in ("total", "livre", "pagina_total", "pagina_livre", "c", "d", "e")]


class DESEMPENHO(ctypes.Structure):
    _fields_ = [("tamanho", wintypes.DWORD)] + [(n, c_size_t) for n in (
        "comprometida", "limite", "pico", "ram", "livre", "cache", "nucleo", "nucleo_paginado",
        "nucleo_fixo", "pagina")] + [(n, wintypes.DWORD) for n in ("alcas", "processos", "threads")]


class ENERGIA(ctypes.Structure):
    _fields_ = [(n, ctypes.c_ubyte) for n in ("tomada", "estado", "carga", "economia")] + [
        ("resta", wintypes.DWORD), ("cheia", wintypes.DWORD)]


kernel32.GetTickCount64.restype = c_ulonglong


class NvmlUso(ctypes.Structure):
    _fields_ = [("gpu", c_uint), ("memoria", c_uint)]


class NvmlMemoria(ctypes.Structure):
    _fields_ = [("total", c_ulonglong), ("livre", c_ulonglong), ("usada", c_ulonglong)]


class Leitor:
    def __init__(self):
        self.trava = threading.Lock()
        self.tempos = self.ler_tempos()
        self.quando = 0
        self.ultimo = None
        self.nvml = None  # None = ainda não tentou; False = sem placa NVIDIA
        self.placa = c_void_p()
        self.pcie_quando = 0
        self.pcie_ultimo = None

    @staticmethod
    def ler_tempos():
        ocioso, nucleo, usuario = c_ulonglong(), c_ulonglong(), c_ulonglong()
        kernel32.GetSystemTimes(byref(ocioso), byref(nucleo), byref(usuario))
        return ocioso.value, nucleo.value + usuario.value  # o tempo do núcleo já inclui o ocioso

    def cpu(self):
        antes, self.tempos = self.tempos, self.ler_tempos()
        total = self.tempos[1] - antes[1]
        return round(100 * (1 - (self.tempos[0] - antes[0]) / total)) if total > 0 else 0

    @staticmethod
    def sistema():
        d = DESEMPENHO(tamanho=ctypes.sizeof(DESEMPENHO))
        if not kernel32.K32GetPerformanceInfo(byref(d), d.tamanho):
            return None
        return {"ligado": kernel32.GetTickCount64() // 1000, "processos": d.processos, "threads": d.threads,
                "alcas": d.alcas, "cache": d.cache * d.pagina}

    @staticmethod
    def discos():
        achados = {}
        letras = kernel32.GetLogicalDrives()
        for i in range(26):
            raiz = f"{chr(65 + i)}:\\"
            if not letras >> i & 1 or kernel32.GetDriveTypeW(raiz) != 3:  # 3 = disco fixo
                continue
            total, livre = c_ulonglong(), c_ulonglong()
            if kernel32.GetDiskFreeSpaceExW(raiz, None, byref(total), byref(livre)) and total.value:
                achados[raiz[0]] = {"usado": total.value - livre.value, "total": total.value}
        return achados

    @staticmethod
    def bateria():
        e = ENERGIA()
        if not kernel32.GetSystemPowerStatus(byref(e)) or e.estado & 128 or e.carga > 100:
            return None
        return {"carga": e.carga, "tomada": e.tomada == 1}

    def abrir_nvml(self):
        try:
            nvml = ctypes.CDLL(os.path.join(os.environ["SystemRoot"], "System32", "nvml.dll"))
            if nvml.nvmlInit_v2() or nvml.nvmlDeviceGetHandleByIndex_v2(0, byref(self.placa)):
                return False
            return nvml
        except (OSError, AttributeError):
            return False

    def gpu(self):
        if self.nvml is None:
            self.nvml = self.abrir_nvml()
        if not self.nvml:
            return None
        uso, memoria, graus = NvmlUso(), NvmlMemoria(), c_uint()
        if (self.nvml.nvmlDeviceGetUtilizationRates(self.placa, byref(uso))
                or self.nvml.nvmlDeviceGetMemoryInfo(self.placa, byref(memoria))
                or self.nvml.nvmlDeviceGetTemperature(self.placa, 0, byref(graus))):
            self.nvml = None  # driver reiniciou: tenta de novo na próxima leitura
            return None
        return {"uso": uso.gpu, "graus": graus.value, "memoria_usada": memoria.usada, "memoria_total": memoria.total,
                "controlador": uso.memoria,
                "limite_graus": self.nvml_valor("TemperatureThreshold", 1),
                "miliwatts": self.nvml_valor("PowerUsage"), "limite_miliwatts": self.nvml_valor("EnforcedPowerLimit"),
                "ventoinha": self.nvml_valor("FanSpeed"),
                "mhz": self.nvml_valor("ClockInfo", 0), "mhz_max": self.nvml_valor("MaxClockInfo", 0),
                "mhz_memoria": self.nvml_valor("ClockInfo", 2), "mhz_memoria_max": self.nvml_valor("MaxClockInfo", 2),
                "mhz_video": self.nvml_valor("ClockInfo", 3), "mhz_video_max": self.nvml_valor("MaxClockInfo", 3),
                "codificador": self.nvml_valor("EncoderUtilization", extra=True),
                "decodificador": self.nvml_valor("DecoderUtilization", extra=True),
                "estado": self.nvml_valor("PerformanceState")}

    def nvml_valor(self, nome, *argumentos, extra=False):
        """Uma leitura opcional: placas e drivers diferentes oferecem conjuntos diferentes."""
        valor, periodo = c_uint(), c_uint()
        try:
            erro = getattr(self.nvml, f"nvmlDeviceGet{nome}")(
                self.placa, *argumentos, byref(valor), *([byref(periodo)] if extra else []))
        except AttributeError:
            return None
        return None if erro else valor.value

    def pcie(self):
        """KB/s enviados e recebidos pela placa. Cada leitura leva 20 ms, então só ocorre quando alguém mostra."""
        with self.trava:
            if time.monotonic() - self.pcie_quando > INTERVALO:
                self.pcie_ultimo = self.nvml and {"envio": self.nvml_valor("PcieThroughput", 0),
                                                  "recepcao": self.nvml_valor("PcieThroughput", 1)} or None
                self.pcie_quando = time.monotonic()
            return self.pcie_ultimo

    def ler(self):
        with self.trava:
            if self.ultimo is None or time.monotonic() - self.quando > INTERVALO:
                ram = MEMORYSTATUSEX(tamanho=ctypes.sizeof(MEMORYSTATUSEX))
                kernel32.GlobalMemoryStatusEx(byref(ram))
                self.ultimo = {"cpu": self.cpu(), "cpu_graus": sensores.cpu(), "gpu": self.gpu(),
                               "ram": {"uso": ram.uso, "usada": ram.total - ram.livre, "total": ram.total},
                               "paginacao": {"usada": ram.pagina_total - ram.pagina_livre, "total": ram.pagina_total},
                               "sistema": self.sistema(), "discos": self.discos(), "bateria": self.bateria()}
                self.quando = time.monotonic()
            return self.ultimo
