<#
Compila (se preciso) e instala a API e o wallpaper.
  .\instalar.ps1              instala
  .\instalar.ps1 -Recompilar  gera o executável de novo antes (requer: pip install pyinstaller)
#>
param(
    [switch]$Recompilar,
    [string]$Projetos,
    [string]$Atalhos = 'C:\WallpaperShortcuts'
)
$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot
$compilado = Join-Path $raiz 'dist\WallpaperAppsAPI'
$dados = Join-Path $Atalhos '.api'
$programa = Join-Path $dados 'programa'
$exe = Join-Path $programa 'WallpaperAppsAPI.exe'
$utf8 = New-Object System.Text.UTF8Encoding $false

if (-not $Projetos) {
    $steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath
    $Projetos = Join-Path $steam 'steamapps\common\wallpaper_engine\projects\myprojects'
}
if (-not (Test-Path $Projetos)) { throw "Pasta do Wallpaper Engine não encontrada: $Projetos. Informe com -Projetos." }

if ($Recompilar -or -not (Test-Path "$compilado\WallpaperAppsAPI.exe")) {
    Push-Location (Join-Path $raiz 'api')
    try { python -m PyInstaller --noconfirm --distpath ..\dist --workpath ..\build WallpaperAppsAPI.spec } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw 'A compilação falhou.' }
}

Write-Host 'Trocando a API...'
Get-Process WallpaperAppsAPI -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 800
New-Item -ItemType Directory -Force $dados | Out-Null
if (Test-Path $programa) { Remove-Item -Recurse -Force $programa }
Copy-Item -Recurse $compilado $programa

$arquivoToken = Join-Path $dados 'token.txt'
if (-not (Test-Path $arquivoToken)) {
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [IO.File]::WriteAllText($arquivoToken, ([BitConverter]::ToString($bytes) -replace '-', ''), $utf8)
}
$token = [IO.File]::ReadAllText($arquivoToken).Trim()

Write-Host 'Copiando o wallpaper...'
# "project1" é o nome que o editor do Wallpaper Engine dá a qualquer projeto: só vale se for mesmo este.
$destino = Join-Path $Projetos 'project1'
$atual = Join-Path $destino 'project.json'
if (-not (Test-Path $atual) -or (Get-Content $atual -Raw -Encoding UTF8 | ConvertFrom-Json).title -ne 'ProjectWallpaper') {
    $destino = Join-Path $Projetos 'ProjectWallpaper'
}
New-Item -ItemType Directory -Force $destino | Out-Null
Copy-Item -Recurse -Force (Join-Path $raiz 'wallpaper\*') $destino -Exclude 'config.local.js'
[IO.File]::WriteAllText((Join-Path $destino 'config.local.js'), "window.WALLPAPER_TOKEN = '$token';`n", $utf8)

# O Windows atrasa de propósito os programas da pasta Inicializar; uma tarefa no logon não tem essa espera.
Write-Host 'Configurando a inicialização...'
$inicializar = [Environment]::GetFolderPath('Startup')
$usuario = "$env:USERDOMAIN\$env:USERNAME"
try {
    $tarefa = @{
        TaskName  = 'WallpaperAppsAPI'
        Action    = New-ScheduledTaskAction -Execute $exe -WorkingDirectory $programa
        Trigger   = New-ScheduledTaskTrigger -AtLogOn -User $usuario
        Principal = New-ScheduledTaskPrincipal -UserId $usuario -LogonType Interactive -RunLevel Limited
        # Prioridade 4 = normal. O padrão das tarefas (7) deixaria a API para depois de tudo.
        Settings  = New-ScheduledTaskSettingsSet -Priority 4 -ExecutionTimeLimit 0 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
    }
    Register-ScheduledTask @tarefa -Force | Out-Null
    Remove-Item (Join-Path $inicializar 'WallpaperAppsAPI.lnk') -ErrorAction SilentlyContinue
    Start-ScheduledTask -TaskName 'WallpaperAppsAPI'
    Write-Host '  Tarefa de logon criada.'
} catch {
    Write-Warning "Sem permissão para criar a tarefa de logon ($($_.Exception.Message.Trim()))."
    Write-Warning 'Usando a pasta Inicializar. Para a abertura mais rápida, rode este script como administrador.'
    $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $inicializar 'WallpaperAppsAPI.lnk'))
    $lnk.TargetPath = $exe
    $lnk.WorkingDirectory = $programa
    $lnk.Save()
    Start-Process $exe -WorkingDirectory $programa
}
Remove-Item (Join-Path $inicializar 'WallpaperAppsAPI.exe') -ErrorAction SilentlyContinue

for ($i = 0; $i -lt 30; $i++) {
    try { Invoke-RestMethod 'http://127.0.0.1:60001/saude' -TimeoutSec 1 | Out-Null; $ok = $true; break } catch { Start-Sleep -Milliseconds 200 }
}
if (-not $ok) { throw "A API não respondeu. Veja $dados\api.log" }
Write-Host "`nPronto. No Wallpaper Engine, escolha 'ProjectWallpaper' em cada monitor." -ForegroundColor Green
