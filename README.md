# 🖥️ ProjectWallpaper
**ProjectWallpaper** é um par de papéis de parede interativos para o **Wallpaper Engine**, acompanhado por uma API local em **Python**. O projeto transforma sua área de trabalho permitindo customizar atalhos e lançar aplicativos diretamente do wallpaper, acompanhar informações meteorológicas e astronômicas, além de interagir com um visualizador de áudio reativo à sua música.

| Tela | Arquivo | Resolução |
| --- | --- | --- |
| Principal | `wallpaper/ProjectWallpaper.html` | 2560×1440 |
| Secundária, com o gato | `wallpaper/Vertical.html` | 1080×1920 |

---

## ✨ Principais Recursos

- 🕒 **Relógio, data e música tocando agora**
- 🌤️ **Clima atual** (Open-Meteo)
- 🌙 **Fase da Lua Calculada**
- 🎵 **Visualizador de Áudio Reativo**
- 🚀 **Iniciador de Aplicativos**: abre com um clique os atalhos de `C:\WallpaperShortcuts`, com ícones extraídos do Windows.
- ➕ **Cadastro pelo próprio wallpaper**: adicione programas da área de trabalho, do Menu Iniciar ou de qualquer pasta.
- 🎛️ **Layout livre**: posicione, redimensione, gire e oculte cada elemento, e separe os ícones em docas.
- ⚡ **Cache**: o wallpaper aparece completo na hora; a API só confirma se algo mudou.

---

## 🛠️ Tecnologias Utilizadas

- **Frontend**: HTML5, CSS3, JavaScript, Canvas API e Wallpaper Engine Web API (áudio e mídia), sem bibliotecas externas.
- **Backend**: Python, só com a biblioteca padrão. O acesso ao shell do Windows é feito com `ctypes`.

---

## ⚙️ Pré-requisitos

1. **Windows 10 ou 11**.
2. **Wallpaper Engine** instalado via Steam.
3. **Python 3.10+** com `pip install pyinstaller`, para gerar o executável da API.

---

## 🚀 Instalação

```powershell
powershell -ExecutionPolicy Bypass -File .\instalar.ps1
```

O instalador compila a API se for preciso, configura a abertura junto com o Windows e copia os dois wallpapers para o Wallpaper Engine. Depois, aplique **ProjectWallpaper** no monitor principal e **ProjectWallpaper vertical** no secundário.

Rode de novo após qualquer mudança em `wallpaper/`. Se mudar algo em `api/`, acrescente `-Recompilar`.

---

## 📖 Como Usar

1. **Abrir aplicativos**: clique no ícone.
2. **Atalho**: abre o painel para adicionar programas. Atalhos colocados direto em `C:\WallpaperShortcuts` aparecem sozinhos em até um minuto.
3. **Organizar**: arraste elementos, docas e ícones. Clique num elemento para mudar tamanho, girar, ocultar ou, nas docas, o número de colunas. **Desfazer** volta a última mudança.
4. **Propriedades no Wallpaper Engine**: cor de destaque, sensibilidade do som e local do clima.

---

## 🔍 Como Funciona

- O wallpaper guarda atalhos e ícones no navegador e envia à API a versão que tem. A API só responde com a lista se algo mudou.
- A pasta `C:\WallpaperShortcuts\.api` guarda ícones, layout, atalhos removidos, log e o token.
- O token impede que sites abertos no navegador usem a API. O instalador o grava em `config.local.js`, ao lado de cada wallpaper.
- Testes: `python -m unittest discover api`.

## 🐈 A arte do gato

É da capa de *13 Lentes de um Final Feliz*, do Yun Li; os direitos são de seus autores. Para recriar `wallpaper/gato/`:

```powershell
pip install numpy scipy pillow
python ferramentas/recortar_gato.py capa.jpg
```

## 📝 Licença

Sinta-se à vontade para modificar e adaptar este projeto para o seu próprio setup! A arte do gato não está incluída nessa permissão.
