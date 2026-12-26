# Comparte una carpeta de música con el iPhone por la red local.
# No instala nada, no modifica tus archivos y no usa Internet.
param([string]$Carpeta = "", [int]$Puerto = 8080, [switch]$SinNavegador)

$ErrorActionPreference = "Stop"
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }

try {
    if (-not $Carpeta) {
        Add-Type -AssemblyName System.Windows.Forms
        $dialogo = New-Object System.Windows.Forms.FolderBrowserDialog
        $dialogo.Description = "Elige tu carpeta de música (por ejemplo, MiMusica)"
        $dialogo.ShowNewFolderButton = $false
        $musica = [Environment]::GetFolderPath("MyMusic")
        if ($musica) { $dialogo.SelectedPath = $musica }
        if ($dialogo.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { exit 0 }
        $Carpeta = $dialogo.SelectedPath
    }
    if (-not (Test-Path -LiteralPath $Carpeta -PathType Container)) { throw "No existe la carpeta: $Carpeta" }

    $codigo = [IO.File]::ReadAllText((Join-Path $aqui "Servidor.cs"), [Text.Encoding]::UTF8)
    Add-Type -TypeDefinition $codigo -Language CSharp

    Write-Host "Preparando la música..."
    $servidor = New-Object MiReproductor.Servidor -ArgumentList $Carpeta, $aqui
    if ($servidor.Canciones -eq 0) { throw "No hay canciones compatibles en: $Carpeta" }
    $servidor.Iniciar($Puerto)

    Write-Host ""
    Write-Host ("  {0} canciones listas en {1}" -f $servidor.Canciones, $Carpeta)
    if ($servidor.Direcciones.Count -eq 0) {
        Write-Host "  Este PC no está conectado a ninguna red. Conéctalo a la misma Wi-Fi que el iPhone y vuelve a abrir el programa."
    } else {
        Write-Host "  En el iPhone, abre Safari y escribe:"
        foreach ($d in $servidor.Direcciones) { Write-Host "     $d" -ForegroundColor Yellow }
    }
    Write-Host ""
    Write-Host "  Si Windows pregunta, permite el acceso en redes privadas."
    Write-Host "  Deja esta ventana abierta. Para terminar, ciérrala."
    Write-Host ""
    if (-not $SinNavegador) { Start-Process ("http://localhost:{0}/" -f $servidor.Puerto) }
    while ($true) { Start-Sleep -Seconds 3600 }
}
catch {
    Write-Host ""
    Write-Host ("  No se pudo continuar. " + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
