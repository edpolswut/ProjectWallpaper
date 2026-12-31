# ProjectWallpaper

Dois wallpapers web para o Wallpaper Engine e uma API local que abre e cadastra atalhos.

| Tela | Arquivo | Resolução |
| --- | --- | --- |
| Principal | `wallpaper/ProjectWallpaper.html` | 2560×1440 |
| Secundária, com o gato | `wallpaper/Vertical.html` | 1080×1920 |

## Instalar

```powershell
powershell -ExecutionPolicy Bypass -File .\instalar.ps1
```

Rode de novo depois de qualquer mudança em `wallpaper/`. Se mudar algo em `api/`, acrescente `-Recompilar`
(precisa de `pip install pyinstaller`).

## Usar

- **Atalho**: adiciona programas da área de trabalho, do Menu Iniciar ou de qualquer pasta.
- **Organizar**: arraste elementos, docas e ícones. Clique num elemento para mudar tamanho, girar, ocultar ou, nas docas, o número de colunas.
- Cor de destaque, sensibilidade do som e local do clima ficam nas propriedades do wallpaper.

## Como funciona

- O wallpaper desenha na hora com os atalhos e ícones guardados no navegador. A API recebe a versão do cache e só responde com a lista se algo mudou.
- Os atalhos ficam em `C:\WallpaperShortcuts`. A pasta `.api` dentro dela guarda ícones, layout, atalhos removidos, log e o token.
- O token impede que sites abertos no navegador usem a API. O instalador o grava em `config.local.js`, ao lado de cada wallpaper.
- A API usa só a biblioteca padrão do Python. Testes: `python -m unittest discover api`.

## A arte do gato

É da capa de *13 Lentes de um Final Feliz*, do Yun Li; os direitos são de seus autores. Para recriar `wallpaper/gato/`:

```powershell
pip install numpy scipy pillow
python ferramentas/recortar_gato.py capa.jpg
```
