<#
  WasiMaki - arranque y parada del entorno local integrado.
  powershell -ExecutionPolicy Bypass -File tecnologia\scripts\wasimaki.ps1 iniciar|detener|estado [-ConDocker] [-ConDocumentacion]
  iniciar: arranca los contenedores existentes, la API (3004) y Vite (5177). Swagger se habilita solo con -ConDocumentacion.
  detener: detiene los procesos registrados de esta instalacion. Con -ConDocker detiene tambien los contenedores.
  estado: muestra contenedores, procesos, salud y migraciones.
#>
param([Parameter(Position = 0)][ValidateSet('iniciar', 'detener', 'estado')][string]$Accion = 'estado', [switch]$ConDocker, [switch]$ConDocumentacion)
$ErrorActionPreference = 'Continue' # Docker puede escribir avisos en stderr. Se comprueba su codigo de salida.
$tec = (Resolve-Path -LiteralPath (Split-Path -Parent $PSScriptRoot)).Path
$node = Join-Path $tec '.local\toolchain\node_modules\node\bin\node.exe'
$logs = Join-Path $tec '.local\003\logs'
$contenedores = 'postgres', 'redis', 'correo', 'objetos', 'proxy' | ForEach-Object { "ayacucho-003-validacion-$_-1" }
$pgc = 'ayacucho-003-validacion-postgres-1'
$origen = 'https://localhost:8447'
$destinoApi = 'http://127.0.0.1:3004'
$servicios = @(
  [pscustomobject]@{ Nombre = 'api'; Puerto = 3004; Carpeta = (Join-Path $tec 'backend'); Argumentos = ('--import tsx "{0}" iniciar' -f (Join-Path $tec 'backend\scripts\iniciar-validacion-003.ts')) }
  [pscustomobject]@{ Nombre = 'vite'; Puerto = 5177; Carpeta = (Join-Path $tec 'frontend'); Argumentos = ('"{0}" --host 0.0.0.0 --port 5177 --strictPort --mode validation' -f (Join-Path $tec 'frontend\node_modules\vite\bin\vite.js')) }
)

function Docker-Listo { docker info *> $null; return ($LASTEXITCODE -eq 0) }

function Pids-Puerto([int]$puerto) {
  # Enumerar sin filtro evita confundir «sin listener» con un fallo de la consulta CIM.
  Get-NetTCPConnection -State Listen -ErrorAction Stop |
    Where-Object { $_.LocalPort -eq $puerto } |
    Select-Object -ExpandProperty OwningProcess -Unique
}

function Registro-De($servicio) { Join-Path $logs "$($servicio.Nombre).proceso.json" }

function Abrir-Proceso([int]$identificador) {
  try { [Diagnostics.Process]::GetProcessById($identificador) }
  catch [ArgumentException] { $null }
}

function Proceso-Propio($servicio) {
  $puerto = $servicio.Puerto
  $ocupantes = @(Pids-Puerto $puerto)
  $archivo = Registro-De $servicio
  $mensaje = "No se pudo acreditar el proceso de $($servicio.Nombre) en el puerto $puerto. Si es una instancia anterior, detengala desde su terminal original."
  if (-not (Test-Path -LiteralPath $archivo -PathType Leaf)) {
    if ($ocupantes.Count) { throw $mensaje }
    return
  }

  $registro = Get-Content -LiteralPath $archivo -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
  $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  if ($registro.pid -isnot [int] -or $registro.pid -le 0 -or $registro.inicio -notmatch '^\d{1,19}$' -or
      $registro.proyecto -ne $tec -or $registro.sid -ne $sid -or $registro.swagger -isnot [bool]) { throw $mensaje }

  $proceso = Abrir-Proceso $registro.pid
  if (-not $proceso) {
    if ($ocupantes.Count) { throw $mensaje }
    return
  }
  try {
    # Mantener el handle abierto hasta detener el proceso evita operar sobre un PID reciclado.
    $null = $proceso.Handle
    if ($proceso.HasExited -or $proceso.StartTime.ToUniversalTime().Ticks.ToString() -ne $registro.inicio) {
      if ($ocupantes.Count) { throw $mensaje }
      $proceso.Dispose()
      return
    }

    $datos = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $($registro.pid)" -ErrorAction Stop
    $comandos = @('"{0}" {1}' -f $node, $servicio.Argumentos; '{0} {1}' -f $node, $servicio.Argumentos)
    if (-not $datos -or $datos.ExecutablePath -ne $node -or -not $datos.CommandLine -or
        $datos.CommandLine.Trim() -notin $comandos) { throw $mensaje }
    $propietario = Invoke-CimMethod -InputObject $datos -MethodName GetOwnerSid -ErrorAction Stop
    if ($propietario.ReturnValue -ne 0 -or $propietario.Sid -ne $sid -or $proceso.HasExited -or
        @($ocupantes | Where-Object { $_ -ne $proceso.Id }).Count) { throw $mensaje }

    [pscustomobject]@{ Servicio = $servicio; Proceso = $proceso; Swagger = $registro.swagger }
  } catch {
    $proceso.Dispose()
    throw "Identidad de $($servicio.Nombre) no verificable en el puerto $puerto. $($_.Exception.Message)"
  }
}

function Iniciar-Proceso($servicio, [bool]$swagger) {
  if (@(Pids-Puerto $servicio.Puerto).Count) { throw "El puerto $($servicio.Puerto) se ocupo antes del arranque." }
  $anteriorDocs = $env:API_DOCS
  $anteriorDestino = $env:API_DOCS_DESTINO
  try {
    $env:API_DOCS = if ($swagger) { 'true' } else { 'false' }
    $env:API_DOCS_DESTINO = $destinoApi
    $proceso = Start-Process -FilePath $node -ArgumentList $servicio.Argumentos -WorkingDirectory $servicio.Carpeta -WindowStyle Hidden -PassThru -ErrorAction Stop `
      -RedirectStandardOutput (Join-Path $logs "$($servicio.Nombre).out.log") -RedirectStandardError (Join-Path $logs "$($servicio.Nombre).err.log")
    $anclado = $false
    $archivo = Registro-De $servicio
    $borrador = "$archivo.$([guid]::NewGuid()).tmp"
    try {
      $null = $proceso.Handle
      $anclado = $true
      $registro = @{
        pid = $proceso.Id; inicio = $proceso.StartTime.ToUniversalTime().Ticks.ToString()
        proyecto = $tec; sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value; swagger = $swagger
      }
      $registro | ConvertTo-Json -Compress | Set-Content -LiteralPath $borrador -Encoding UTF8 -ErrorAction Stop
      Move-Item -LiteralPath $borrador -Destination $archivo -Force -ErrorAction Stop
      [pscustomobject]@{ Servicio = $servicio; Proceso = $proceso; Swagger = $swagger }
    } catch {
      # Start-Process devolvio el objeto de este hijo. Nunca se resuelve nuevamente por PID.
      try { if ($anclado -and -not $proceso.HasExited) { $proceso.Kill(); $null = $proceso.WaitForExit(10000) } }
      finally { $proceso.Dispose() }
      throw
    } finally {
      if (Test-Path -LiteralPath $borrador) { Remove-Item -LiteralPath $borrador }
    }
  } finally {
    $env:API_DOCS = $anteriorDocs
    $env:API_DOCS_DESTINO = $anteriorDestino
  }
}

function Detener-Proceso($propio) {
  $proceso = $propio.Proceso
  if (-not $proceso.HasExited) {
    $proceso.Kill()
    if (-not $proceso.WaitForExit(10000)) { throw "No se confirmo la parada de $($propio.Servicio.Nombre)." }
    Write-Host "Detenido $($propio.Servicio.Nombre) de esta instalacion."
  }
  $archivo = Registro-De $propio.Servicio
  if (Test-Path -LiteralPath $archivo) { Remove-Item -LiteralPath $archivo -ErrorAction Stop }
}

function Esperar([scriptblock]$ok, [int]$segundos) {
  $limite = [datetime]::Now.AddSeconds($segundos)
  do {
    if (& $ok) { return $true }
    Start-Sleep -Seconds 2
  } while ([datetime]::Now -lt $limite)
  return $false
}

function Respuesta([string]$url) {
  try { Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop }
  catch {
    if ($_.Exception.Response) { [pscustomobject]@{ StatusCode = [int]$_.Exception.Response.StatusCode } }
  }
}

function Salud-Ok { (Respuesta "$origen/api/v1/salud").StatusCode -eq 200 }

function OpenApi-Ok($respuesta) {
  $respuesta.StatusCode -eq 200 -and $respuesta.Headers['Content-Type'] -match 'application/json' -and
    $respuesta.Content -match '"openapi"\s*:' -and $respuesta.Content -match '"/avisos"\s*:'
}

function Modo-Swagger-Ok([bool]$activo) {
  $documento = Respuesta "$origen/api/v1/openapi.json"
  $pagina = Respuesta "$origen/api/v1/docs"
  $aliasDocumento = Respuesta "$origen/api/openapi.json"
  $aliasPagina = Respuesta "$origen/api/docs"
  if ($activo) {
    return (OpenApi-Ok $documento) -and (OpenApi-Ok $aliasDocumento) -and
      $pagina.StatusCode -eq 200 -and $pagina.Content -match '/api/v1/docs/iniciar\.js' -and
      $aliasPagina.StatusCode -eq 200 -and $aliasPagina.Content -eq $pagina.Content
  }
  return $documento.StatusCode -eq 404 -and $pagina.StatusCode -eq 404 -and
    $aliasDocumento.StatusCode -eq 200 -and $aliasDocumento.Headers['Content-Type'] -match 'text/html' -and
    $aliasPagina.StatusCode -eq 200 -and $aliasPagina.Content -eq $aliasDocumento.Content
}

function Iniciar {
  $propios = @()
  $nuevos = @()
  try {
    foreach ($servicio in $servicios) {
      $actual = Proceso-Propio $servicio
      if ($actual) { $propios += $actual }
    }
    if (-not (Test-Path -LiteralPath $node -PathType Leaf)) { throw "No se encontro Node en $node." }

    if (-not (Docker-Listo)) {
      Write-Host 'Iniciando Docker Desktop...'
      Start-Process 'C:\Program Files\Docker\Docker\Docker Desktop.exe' -WindowStyle Hidden -ErrorAction Stop
      if (-not (Esperar { Docker-Listo } 240)) { throw 'Docker no respondio en 4 minutos.' }
    }
    $existentes = @(docker ps -a --format '{{.Names}}')
    foreach ($contenedor in $contenedores) {
      if ($contenedor -notin $existentes) { throw "Falta el contenedor $contenedor. Cree el entorno con compose.003.yaml." }
    }
    docker start @contenedores | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudieron arrancar los contenedores.' }
    if (-not (Esperar { (docker inspect -f '{{.State.Health.Status}}' $pgc) -eq 'healthy' } 90)) { throw 'PostgreSQL no quedo saludable.' }
    New-Item -ItemType Directory -Force $logs -ErrorAction Stop | Out-Null

    foreach ($actual in $propios) {
      if ($actual.Swagger -ne [bool]$ConDocumentacion) { Detener-Proceso $actual }
    }
    foreach ($servicio in $servicios) {
      if (-not ($propios | Where-Object { $_.Servicio.Nombre -eq $servicio.Nombre -and -not $_.Proceso.HasExited })) {
        $nuevos += Iniciar-Proceso $servicio ([bool]$ConDocumentacion)
      }
    }
    if (-not (Esperar { (Salud-Ok) -and (Modo-Swagger-Ok ([bool]$ConDocumentacion)) } 120)) {
      throw "No se confirmaron la salud y el modo solicitado de Swagger en $origen. Revise $logs."
    }
    foreach ($actual in @($propios + $nuevos | Where-Object { -not $_.Proceso.HasExited })) {
      $verificado = Proceso-Propio $actual.Servicio
      try {
        $ocupantes = @(Pids-Puerto $actual.Servicio.Puerto)
        if (-not $verificado -or $verificado.Proceso.Id -ne $actual.Proceso.Id -or
            $ocupantes.Count -ne 1 -or $ocupantes[0] -ne $actual.Proceso.Id) {
          throw "No se confirmo que $($actual.Servicio.Nombre) atienda en su puerto."
        }
      } finally { if ($verificado) { $verificado.Proceso.Dispose() } }
    }
    if (@($propios + $nuevos | Where-Object { -not $_.Proceso.HasExited }).Count -ne $servicios.Count) {
      throw 'Uno de los procesos de WasiMaki termino durante el arranque.'
    }
    Write-Host "WasiMaki listo: $origen  (correo: http://127.0.0.1:8027)"
    if ($ConDocumentacion) { Write-Host "Swagger UI: $origen/api/docs   (OpenAPI: $origen/api/openapi.json)" }
  } catch {
    foreach ($nuevo in $nuevos) {
      try { Detener-Proceso $nuevo } catch { Write-Warning $_.Exception.Message }
    }
    throw
  } finally {
    foreach ($actual in ($propios + $nuevos)) { $actual.Proceso.Dispose() }
  }
}

function Detener {
  $propios = @()
  try {
    foreach ($servicio in $servicios) {
      $actual = Proceso-Propio $servicio
      if ($actual) { $propios += $actual }
    }
    foreach ($actual in $propios) { Detener-Proceso $actual }
    if ($ConDocker) {
      docker stop @contenedores | Out-Null
      if ($LASTEXITCODE -ne 0) { throw 'No se pudieron detener todos los contenedores.' }
      Write-Host 'Contenedores detenidos (datos y volumenes intactos).'
    }
  } finally {
    foreach ($actual in $propios) { $actual.Proceso.Dispose() }
  }
}

function Estado {
  if (-not (Docker-Listo)) { Write-Host 'Docker: apagado'; return }
  docker ps -a --filter 'name=ayacucho-003-validacion' --format '{{.Names}}  {{.Status}}'
  foreach ($servicio in $servicios) {
    $estado = if (@(Pids-Puerto $servicio.Puerto).Count) { 'puerto ocupado' } else { 'sin escucha' }
    Write-Host "$($servicio.Nombre) $($servicio.Puerto): $estado"
  }
  Write-Host ('Salud: ' + $(if (Salud-Ok) { 'OK' } else { 'sin respuesta' }))
  if ((docker inspect -f '{{.State.Running}}' $pgc) -eq 'true') { Write-Host ("Migraciones aplicadas: " + (docker exec $pgc psql -X -U ayacucho_validacion_003 -d ayacucho_003_validacion -At -c 'select count(*) from migrations')) }
}

if ($MyInvocation.InvocationName -ne '.') {
  if ($Accion -eq 'estado') { Estado; return }
  $sha = [Security.Cryptography.SHA256]::Create()
  try { $identidad = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($tec.ToUpperInvariant()))).Replace('-', '') }
  finally { $sha.Dispose() }
  $mutex = [Threading.Mutex]::new($false, "Global\WasiMaki-$identidad")
  $adquirido = $false
  try {
    try { $adquirido = $mutex.WaitOne(0) }
    catch [Threading.AbandonedMutexException] { $adquirido = $true }
    if (-not $adquirido) { throw 'Ya hay una operacion del lanzador en esta instalacion.' }
    if ($Accion -eq 'iniciar') { Iniciar } else { Detener }
  } finally {
    if ($adquirido) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
  }
}
