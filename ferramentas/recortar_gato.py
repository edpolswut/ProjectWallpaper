"""Separa a capa de "13 lentes de um final feliz" em camadas transparentes.

Uso: python ferramentas/recortar_gato.py capa.jpg
Gera wallpaper/gato/*.webp e wallpaper/gato/camadas.js.
Só é necessário para refazer o recorte. Requer numpy, scipy e Pillow.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

img = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(np.float32)
alt, larg = img.shape[:2]
lum = img.mean(axis=2)

# Fundo = branco ligado à borda. Fechar o traço evita que o fundo vaze para dentro do desenho.
traco = nd.binary_closing(np.pad(lum < 236, 12), iterations=5)[12:-12, 12:-12]
rotulos, _ = nd.label(~traco)
borda = np.unique(np.concatenate([rotulos[0], rotulos[-1], rotulos[:, 0], rotulos[:, -1]]))
desenho = ~np.isin(rotulos, borda[borda > 0])
desenho[int(alt * .89):, int(larg * .83):] = False  # selo "Parental Advisory"
# O fechamento engorda o contorno: devolve ao fundo o branco encostado nele.
fora = ~desenho
for _ in range(7):
    fora |= nd.binary_dilation(fora) & (lum > 243) & ~nd.binary_erosion(desenho, iterations=7)
desenho = ~fora

saida = Path(__file__).resolve().parent.parent / "wallpaper" / "gato"
saida.mkdir(parents=True, exist_ok=True)
partes, n = nd.label(nd.binary_dilation(desenho, iterations=3))
caixas = nd.find_objects(partes)
areas = nd.sum(desenho, partes, range(1, n + 1))
camadas = []
for i in sorted(range(n), key=lambda k: -areas[k]):
    if areas[i] < 250:
        continue
    sy, sx = caixas[i]
    mascara = (desenho & (partes == i + 1))[sy, sx]
    alfa = nd.gaussian_filter(mascara.astype(np.float32), .8)
    alfa = np.clip((alfa - .25) / .6, 0, 1) * 255
    nome = "gato" if not camadas else "corrente" if sx.start < 5 else f"elo{len(camadas)}"
    Image.fromarray(np.dstack([img[sy, sx], alfa]).round().astype(np.uint8), "RGBA").save(
        saida / f"{nome}.webp", quality=93, method=6)
    camadas.append({"nome": nome, "x": sx.start / larg, "y": sy.start / alt,
                    "w": (sx.stop - sx.start) / larg, "h": (sy.stop - sy.start) / alt})
(saida / "camadas.js").write_text("window.CAMADAS_GATO = " + json.dumps(camadas) + ";\n", encoding="utf-8")
print(*camadas, sep="\n")
