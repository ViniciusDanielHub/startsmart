# Baixa o Node.js para a pasta .node do projeto (sem instalar nada no Windows e sem pedir senha).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$raiz = Split-Path -Parent $PSScriptRoot
$arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
$base = 'https://nodejs.org/dist/latest-v22.x'
try {
  $sums = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content -split "`n"
  $linha = $sums | Where-Object { $_ -match "node-v[\d\.]+-win-$arch\.zip\s*$" } | Select-Object -First 1
  if (-not $linha) { throw 'Não encontrei a versão do Node.js para este computador.' }
  $partes = $linha.Trim() -split '\s+'
  $hash = $partes[0]; $nome = $partes[1]
  $zip = Join-Path $env:TEMP $nome
  Write-Host "  Baixando $nome ..."
  Invoke-WebRequest "$base/$nome" -OutFile $zip -UseBasicParsing
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $hash) { throw 'O arquivo baixado veio corrompido.' }
  Write-Host '  Abrindo o arquivo (pode levar um minuto) ...'
  $tmp = Join-Path $env:TEMP 'start-smart-node'
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  New-Item -ItemType Directory -Path $tmp | Out-Null
  if (Get-Command tar -ErrorAction SilentlyContinue) { tar -xf $zip -C $tmp } else { Expand-Archive $zip -DestinationPath $tmp -Force }
  $destino = Join-Path $raiz '.node'
  if (Test-Path $destino) { Remove-Item $destino -Recurse -Force }
  Move-Item (Get-ChildItem $tmp -Directory | Select-Object -First 1).FullName $destino
  Remove-Item $zip, $tmp -Recurse -Force
  Write-Host '  Node.js pronto.'
} catch {
  Write-Host "  Não consegui preparar o Node.js: $($_.Exception.Message)"
  exit 1
}
