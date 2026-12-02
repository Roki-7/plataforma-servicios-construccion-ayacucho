<#
  WasiMaki - arranque y parada del entorno local integrado (una instancia PostgreSQL y una base: ayacucho_003_validacion).
  Uso (desde la raiz del repositorio):
    powershell -ExecutionPolicy Bypass -File tecnologia\scripts\wasimaki.ps1 iniciar|detener|estado [-ConDocker]
  - iniciar : arranca Docker Desktop si hace falta, los 5 contenedores existentes (PostgreSQL, Redis, correo, Garage, proxy), la API (3004) y Vite (5177).
  - detener : para API y Vite; con -ConDocker tambien hace `docker stop` de los contenedores. NUNCA borra contenedores, volumenes, bases ni buckets.
  - estado  : contenedores, procesos, salud y migraciones.
  Es idempotente. No toca las pruebas ni las bases residuales. Los contenedores deben existir ya (creados con compose.003.yaml).
#>
param([Parameter(Position = 0)][ValidateSet('iniciar', 'detener', 'estado')][string]$Accion = 'estado', [switch]$ConDocker)
$ErrorActionPreference = 'Continue' # docker escribe avisos en stderr; los fallos se comprueban de forma explicita
$tec = Split-Path -Parent $PSScriptRoot
$node = Join-Path $tec '.local\toolchain\node_modules\node\bin'
$logs = Join-Path $tec '.local\003\logs'
$contenedores = 'postgres', 'redis', 'correo', 'objetos', 'proxy' | ForEach-Object { "ayacucho-003-validacion-$_-1" }
$pgc = 'ayacucho-003-validacion-postgres-1'
$salud = 'https://localhost:8447/api/v1/salud'

function Docker-Listo { docker info *> $null; return ($LASTEXITCODE -eq 0) }
function Pid-Puerto([int]$p) { (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess }
function Esperar([scriptblock]$ok, [int]$seg) { $t = [datetime]::Now.AddSeconds($seg); while ([datetime]::Now -lt $t) { try { if (& $ok) { return $true } } catch {}; Start-Sleep 2 }; return $false }
function Salud-Ok { try { (Invoke-WebRequest $salud -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200 } catch { $false } }

function Iniciar {
  if (-not (Docker-Listo)) {
    Write-Host 'Iniciando Docker Desktop...'
    Start-Process 'C:\Program Files\Docker\Docker\Docker Desktop.exe'
    if (-not (Esperar { Docker-Listo } 240)) { throw 'Docker no respondio en 4 minutos.' }
  }
  foreach ($c in $contenedores) { if (-not (docker ps -a --format '{{.Names}}' | Select-String -SimpleMatch -Quiet $c)) { throw "Falta el contenedor $c. Cree el entorno con compose.003.yaml (ver README)." } }
  docker start @contenedores | Out-Null
  if (-not (Esperar { (docker inspect -f '{{.State.Health.Status}}' $pgc) -eq 'healthy' } 90)) { throw 'PostgreSQL no quedo saludable.' }
  New-Item -ItemType Directory -Force $logs | Out-Null
  $env:PATH = "$node;$env:PATH"
  if (-not (Pid-Puerto 3004)) {
    Start-Process -FilePath (Join-Path $node 'node.exe') -ArgumentList '--import', 'tsx', 'scripts/iniciar-validacion-003.ts', 'iniciar' -WorkingDirectory (Join-Path $tec 'backend') -WindowStyle Hidden `
      -RedirectStandardOutput (Join-Path $logs 'api.out.log') -RedirectStandardError (Join-Path $logs 'api.err.log')
  }
  if (-not (Pid-Puerto 5177)) {
    Start-Process -FilePath (Join-Path $node 'node.exe') -ArgumentList 'node_modules\vite\bin\vite.js', '--host', '0.0.0.0', '--port', '5177', '--strictPort', '--mode', 'validation' -WorkingDirectory (Join-Path $tec 'frontend') -WindowStyle Hidden `
      -RedirectStandardOutput (Join-Path $logs 'vite.out.log') -RedirectStandardError (Join-Path $logs 'vite.err.log')
  }
  if (-not (Esperar { Salud-Ok } 120)) { throw "La API no respondio en $salud. Revise $logs." }
  Write-Host "WasiMaki listo: https://localhost:8447  (correo: http://127.0.0.1:8027)"
}

function Detener {
  foreach ($p in 3004, 5177) { $id = Pid-Puerto $p; if ($id) { Stop-Process -Id $id -Force; Write-Host "Detenido proceso del puerto $p" } }
  if ($ConDocker) { docker stop @contenedores | Out-Null; Write-Host 'Contenedores detenidos (datos y volumenes intactos).' }
}

function Estado {
  if (-not (Docker-Listo)) { Write-Host 'Docker: apagado'; return }
  docker ps -a --filter 'name=ayacucho-003-validacion' --format '{{.Names}}  {{.Status}}'
  Write-Host ("API 3004: " + $(if (Pid-Puerto 3004) { 'activa' } else { 'detenida' }) + " | Vite 5177: " + $(if (Pid-Puerto 5177) { 'activo' } else { 'detenido' }) + " | salud: " + $(if (Salud-Ok) { 'OK' } else { 'sin respuesta' }))
  if ((docker inspect -f '{{.State.Running}}' $pgc) -eq 'true') { Write-Host ("Migraciones aplicadas: " + (docker exec $pgc psql -X -U ayacucho_validacion_003 -d ayacucho_003_validacion -At -c 'select count(*) from migrations')) }
}

switch ($Accion) { 'iniciar' { Iniciar } 'detener' { Detener } 'estado' { Estado } }
