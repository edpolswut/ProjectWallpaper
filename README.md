# ProjectWallpaper

Wallpaper para o Wallpaper Engine, com relógio, clima, lua, música, visualizador de áudio e atalhos que abrem seus programas.

O mesmo projeto serve a todos os monitores: ele se adapta ao formato de cada um. Nos que ficam em pé, vem com o gato.

## Como rodar

Precisa de Windows 10 ou 11, Wallpaper Engine (Steam) e Python 3.10+.

1. Baixe o projeto e abra o PowerShell na pasta dele.
2. Instale:

   ```powershell
   pip install pyinstaller
   powershell -ExecutionPolicy Bypass -File .\instalar.ps1
   ```

3. No Wallpaper Engine, escolha **ProjectWallpaper** em cada monitor.

O instalador compila a API, que abre os atalhos e lê o uso do PC, e a deixa iniciando com o Windows. Os atalhos e layouts ficam em `C:\WallpaperShortcuts`.

**Depois de mudar o código**, rode o instalador de novo e reabra o wallpaper. Se mudou algo em `api/`, use `.\instalar.ps1 -Recompilar`.

**Para ver no navegador**, sem instalar nada e com dados de exemplo:

```powershell
python -m http.server 8123 --bind 127.0.0.1 --directory wallpaper
```

Abra http://localhost:8123/ProjectWallpaper.html.

**Para testar a API:** `python -m unittest discover api`

## Usar

- **Atalho:** adiciona programas.
- **Organizar:** move, redimensiona, gira e oculta os componentes da tela. O lápis em cada atalho troca o nome, o ícone ou o programa. Clicar de novo no mesmo ponto pega o que está atrás, e **Alinhar** acompanha a linha do visualizador. Nas docas, **Ordem** escolhe por onde os ícones começam.
- **Componente** (dentro de Organizar): adiciona imagens, docas de atalhos, medidores do PC (em linha, redondos ou em pé), o controle de volume por programa, blocos de notas e o que estiver oculto.
- **Temperatura da CPU:** o Windows não informa. Deixe o HWiNFO aberto com *Shared Memory Support* ligado, ou o Core Temp.
- **Ajustes:** cores e sensibilidade do som, separadas para cada monitor. Com dois monitores do mesmo formato, escolha um número de layout para cada um.
- Cidade do clima e alerta dos medidores ficam nas propriedades do wallpaper, no Wallpaper Engine.

## Criar um componente

Copie `wallpaper/componentes/_modelo.js`, ajuste e inclua o nome em `wallpaper/carregar.js`.

## Licença

Use e modifique à vontade, menos a arte do gato, que é da capa de *13 Lentes de um Final Feliz*, do Yun Li.
