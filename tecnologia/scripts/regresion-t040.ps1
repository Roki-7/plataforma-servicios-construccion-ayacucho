# T040 (y T033, opción B) · Regresión dirigida de 001–006 por fases, con aislamiento y protección de la evidencia histórica.
# Procedimiento: specs/007-asistente-ia/evidencia/procedimiento-t040.md. Solo se ejecuta con -Autorizado, tras la autorización expresa del PO.
# Arranca únicamente los contenedores EXISTENTES de la fase (docker start, sin Compose up, --build, recreate ni down -v) y al final detiene solo los que arrancó.
# Si la evidencia histórica cambiara, NO se restaura automáticamente: se registra como crítico (salida 2) para decidir tras comprobar alcance y respaldo.
# Requiere Node 24 en PATH y, para la fase A, DATABASE_URL_007_PRUEBAS del contenedor `wasimaki.validacion=007`.
param(
  [Parameter(Mandatory)][ValidateSet('A', 'B', 'C')][string]$Fase,
  [switch]$Autorizado,
  [string[]]$Grupos,  # opcional: repetir solo estos grupos (los ya aprobados no se repiten)
  [switch]$PorArchivo  # opcional: un proceso de Jest por archivo del grupo (diagnóstico de cierres abruptos del proceso)
)
$ErrorActionPreference = 'Stop'
if (-not $Autorizado) { throw 'T040 requiere -Autorizado: la autorización expresa del PO para esta fase.' }

$tec = Split-Path -Parent $PSScriptRoot
$be = Join-Path $tec 'backend'
$ev = Join-Path $tec '.local\evidencia'
$sello = Get-Date -Format 'yyyyMMdd-HHmmss'
$dest = Join-Path $ev "007\t040\fase-$Fase-$sello"
New-Item -ItemType Directory -Force $dest | Out-Null
$registro = Join-Path $dest 'registro.txt'
function Anotar([string]$t) { Add-Content -LiteralPath $registro -Value $t -Encoding utf8; Write-Host $t }

$excluidas = 'seguridad-end-to-end|latencia-sc407'   # escriben rutas fijas de evidencia histórica (INC-007-02)
$fases = @{
  A = @{ proyecto = 'ayacucho-003-validacion'; puertos = 54331, 63801, 1027, 8027, 3911; usuario = 'ayacucho_validacion_003'; base = 'ayacucho_003_validacion'; temporal = 'ayacucho_003_test_%'
    grupos = @(
      @{ n = '003-elegibilidad'; p = 'solicitudes-cotizaciones/(ciclo-solicitudes|ciclo-cotizaciones|frontera-004|arranque-completo-003)' },
      # Subgrupos de diagnóstico del mismo alcance (se ejecutan solo si se piden con -Grupos).
      @{ n = '003-ciclo-cotizaciones'; p = 'solicitudes-cotizaciones/ciclo-cotizaciones'; diagnostico = $true },
      @{ n = '003-frontera-004'; p = 'solicitudes-cotizaciones/frontera-004'; diagnostico = $true },
      @{ n = '004-unicidad-aceptacion'; p = 'contratacion/(elegir|responder|concurrencia|carreras|idempotencia-atomicidad|arranque-completo-004)' },
      @{ n = '005-finalizacion'; p = 'seguimiento/(cierre|conformidad|idempotencia-atomicidad|arranque-completo-005)' },
      @{ n = '006-avisos'; p = 'notificaciones/(atomicidad|entrega|bandeja|arranque-completo-006)' },
      @{ n = '007-composicion-006'; p = 'asistente-ia/arranque-composicion'; c007 = $true },
      @{ n = 't033-contratacion-por-adaptador'; p = 'asistente-ia/contratacion-por-adaptador'; c007 = $true }) }
  B = @{ proyecto = 'ayacucho-002-validacion'; puertos = 54330, 63800, 1026, 8026, 3910; usuario = 'ayacucho_validacion_002'; base = 'ayacucho_002_validacion'; temporal = 'ayacucho_002_test_%'
    grupos = @(@{ n = '002-busqueda-visibilidad'; p = 'prestadores-catalogo/(busqueda-publica|visibilidad-categorias|privacidad-publica|arranque-completo)' }) }
  C = @{ proyecto = 'ayacucho-001-validacion'; puertos = 54329, 63799, 1025, 8025, 3900; usuario = 'ayacucho_validacion'; base = 'ayacucho_001_validacion'; temporal = 'ayacucho_001_test_%'
    grupos = @(
      @{ n = '001-sesion-perfiles'; p = 'usuarios-acceso/(registro|perfil|permisos|garantias-transversales)' },
      @{ n = '001-contrato'; p = 'usuarios-acceso'; proyectoJest = 'contract' }) }
}
$f = $fases[$Fase]
if ($Grupos) { $f.grupos = @($f.grupos | Where-Object { $_.n -in $Grupos }); if (-not $f.grupos.Count) { throw 'Ningún grupo coincide con -Grupos.' } }
else { $f.grupos = @($f.grupos | Where-Object { -not $_.diagnostico }) }
$contenedores = 'postgres', 'redis', 'correo', 'objetos' | ForEach-Object { "$($f.proyecto)-$_-1" }
$pg = $contenedores[0]

# Huellas SHA-256 de la evidencia 001–006 (Node: admite rutas largas). Incluye fecha de modificación.
$js = "const{createHash:h}=require('crypto');const fs=require('fs'),p=require('path');const o=[];const r=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=p.join(d,e.name);e.isDirectory()?r(f):o.push(f+'|'+h('sha256').update(fs.readFileSync(f)).digest('hex')+'|'+fs.statSync(f).mtimeMs)}};for(const n of ['001','002','003','004','005','006'])r(p.join(process.argv[1],n));console.log(o.sort().join('\n'))"
function Huellas { (node -e $js $ev) -split "`n" | Where-Object { $_ } }
function Temporales { @(docker exec $pg psql -U $f.usuario -d $f.base -tAc "SELECT datname FROM pg_database WHERE datname LIKE '$($f.temporal)' ORDER BY oid") | Where-Object { $_ } }

Anotar "T040 · fase $Fase · $($f.proyecto) · $(Get-Date -Format s) · grupos: $(($f.grupos | ForEach-Object { $_.n }) -join ', ')"
# 1. Comprobaciones previas.
$ocupados = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in $f.puertos } | Select-Object -ExpandProperty LocalPort -Unique)
$existentes = @(docker ps -a --format '{{.Names}}')
$enMarcha = @(docker ps --format '{{.Names}}')
foreach ($c in $contenedores) { if ($c -notin $existentes) { throw "Falta el contenedor $($c): no se crea ninguno nuevo." } }
$propios = @($contenedores | Where-Object { $_ -notin $enMarcha })
if ($ocupados.Count -and $propios.Count) { throw "Puertos ocupados por otro proceso: $($ocupados -join ', ')." }
if ($Fase -eq 'C' -and ($enMarcha -match '^ayacucho-regresion-001-fase2-')) { throw 'ayacucho-regresion-001-fase2 está en marcha y usa los puertos de la 001.' }
if ($Fase -eq 'A' -and -not $env:DATABASE_URL_007_PRUEBAS) { throw 'Falta DATABASE_URL_007_PRUEBAS (contenedor de la 007).' }
docker ps -a --format '{{.Names}}|{{.Status}}' | Out-File (Join-Path $dest 'estado-inicial.txt') -Encoding utf8
docker volume ls --format '{{.Name}}' | Out-File (Join-Path $dest 'volumenes-inicial.txt') -Encoding utf8
$antes = Huellas
$antes | Out-File (Join-Path $dest 'huellas-antes.txt') -Encoding utf8
$base = Join-Path $ev '007\huellas-001-006-2026-12-08.txt'
if (Test-Path $base) { Anotar ("Evidencia 001-006 igual a la línea base del 2026-12-08: {0}" -f ($null -eq (Compare-Object (Get-Content -Encoding UTF8 $base | Where-Object { $_ }) $antes))) }
$respaldo = Join-Path $dest 'respaldo-previo'
foreach ($d in '001', '003\t090', '004') {
  $o = Join-Path $ev $d; $r = Join-Path $respaldo $d; New-Item -ItemType Directory -Force $r | Out-Null
  Get-ChildItem -LiteralPath $o -File | Copy-Item -Destination $r
}
Anotar "Respaldo previo (solo lectura de origen): primer nivel de 001, 003\t090 y 004."

$resultados = @()
$script:critico = $false
try {
  # 2. Arranque de los contenedores existentes de la fase.
  if ($propios.Count) { docker start @propios | Out-Null; if ($LASTEXITCODE) { throw 'No se pudieron arrancar los contenedores.' } }
  Anotar "Arrancados por este script: $($propios -join ', ')"
  $limite = (Get-Date).AddSeconds(120)
  while ((docker inspect -f '{{.State.Health.Status}}' $pg) -ne 'healthy') { if ((Get-Date) -gt $limite) { throw 'PostgreSQL no quedó saludable.' }; Start-Sleep -Seconds 2 }
  $tempAntes = Temporales
  $tempAntes | Out-File (Join-Path $dest 'temporales-antes.txt') -Encoding utf8
  Anotar "Bases temporales $($f.temporal) antes: $(@($tempAntes).Count)"

  # 3. Suites dirigidas. Fuera del contexto 007, EVIDENCIA_JEST es siempre explícito y nuevo; las suites con rutas fijas se excluyen.
  Push-Location $be
  try {
    $env:NODE_OPTIONS = '--experimental-vm-modules'
    $ejecuciones = foreach ($g in $f.grupos) {
      $proyecto = if ($g.proyectoJest) { $g.proyectoJest } else { 'integration' }
      if ($PorArchivo) {
        $raizP = Join-Path $be "test\$proyecto"
        Get-ChildItem -LiteralPath $raizP -Recurse -File -Filter '*.spec.ts' | ForEach-Object { $_.FullName.Substring($raizP.Length + 1).Replace('\', '/') } |
          Where-Object { $_ -match $g.p -and $_ -notmatch $excluidas } | Sort-Object |
          ForEach-Object { [pscustomobject]@{ g = $g; n = "$($g.n)--$([IO.Path]::GetFileNameWithoutExtension($_) -replace '\.spec$','')"; p = [regex]::Escape($_); proyecto = $proyecto } }
      } else { [pscustomobject]@{ g = $g; n = $g.n; p = $g.p; proyecto = $proyecto } }
    }
    foreach ($e in $ejecuciones) {
      if ($e.g.c007) { $env:WASIMAKI_ESPECIFICACION = '007' } else { Remove-Item Env:WASIMAKI_ESPECIFICACION -ErrorAction SilentlyContinue }
      $env:EVIDENCIA_JEST = Join-Path $dest $e.n
      $salida = Join-Path $dest "$($e.n).txt"
      cmd /c "node node_modules/jest/bin/jest.js --selectProjects $($e.proyecto) --runInBand --testPathPatterns `"$($e.p)`" --testPathIgnorePatterns `"$excluidas`" > `"$salida`" 2>&1"
      $codigo = $LASTEXITCODE
      $tests = (Select-String -LiteralPath $salida -Pattern '^Tests:.*' | Select-Object -Last 1).Line
      $resultados += [pscustomobject]@{ Grupo = $e.n; Salida = $codigo; Tests = $tests }
      Anotar ("{0}: salida={1} {2}" -f $e.n, $codigo, $tests)
    }
  } finally { Pop-Location; Remove-Item Env:EVIDENCIA_JEST, Env:WASIMAKI_ESPECIFICACION -ErrorAction SilentlyContinue }

  $tempDespues = Temporales
  $tempDespues | Out-File (Join-Path $dest 'temporales-despues.txt') -Encoding utf8
  $nuevas = @($tempDespues | Where-Object { $_ -notin $tempAntes })
  Anotar ("Bases temporales después: {0} (residuos nuevos: {1})" -f @($tempDespues).Count, ($(if ($nuevas.Count) { $nuevas -join ', ' } else { 'ninguno' })))
} finally {
  # 4. Cierre: se detienen solo los contenedores que arrancó este script; los volúmenes no se tocan.
  if ($propios.Count) { docker stop @propios | Out-Null }
  docker ps -a --format '{{.Names}}|{{.Status}}' | Out-File (Join-Path $dest 'estado-final.txt') -Encoding utf8
  $despues = Huellas
  $despues | Out-File (Join-Path $dest 'huellas-despues.txt') -Encoding utf8
  $dif = Compare-Object $antes $despues
  Anotar ("Evidencia 001-006 idéntica antes y después (contenido y fecha): {0}" -f ($null -eq $dif))
  if ($dif) {
    # Condición del PO: no restaurar automáticamente. Se registra, se detienen las fases siguientes y se decide tras comprobar alcance y respaldo.
    Anotar 'CRÍTICO: la evidencia histórica cambió. No se restaura automáticamente; ver diferencias-evidencia.txt y respaldo-previo.'
    $dif | Out-File (Join-Path $dest 'diferencias-evidencia.txt') -Encoding utf8
    $script:critico = $true
  }
}
$resultados | Format-Table -AutoSize | Out-String | Add-Content -LiteralPath $registro -Encoding utf8
if ($script:critico) { exit 2 }
if ($resultados | Where-Object Salida -ne 0) { exit 1 }
