# Pruebas del lanzador sin abrir sockets, arrancar Docker ni iniciar la aplicación.
. (Join-Path $PSScriptRoot 'wasimaki.ps1')
$ErrorActionPreference = 'Stop'
$logs = Join-Path ([IO.Path]::GetTempPath()) ('wasimaki-lanzador-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $logs | Out-Null
$servicio = $servicios[0]
$archivo = Registro-De $servicio
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$inicio = [datetime]::UtcNow

function Afirmar($resultado, [string]$mensaje) {
  if (-not $resultado) { throw $mensaje }
}

function Rechazar([scriptblock]$accion) {
  try { & $accion | Out-Null }
  catch {
    Afirmar ($_.Exception.Message -match 'no verificable|No se pudo acreditar') $_.Exception.Message
    return
  }
  throw 'Se acepto un proceso cuya identidad no se pudo verificar.'
}

$script:ocupantesPrueba = 12345
$script:procesoPrueba = [pscustomobject]@{ Id = 12345; StartTime = $inicio; HasExited = $false; Handle = 1; Matado = $false }
$script:procesoPrueba | Add-Member ScriptMethod Dispose {}
$script:procesoPrueba | Add-Member ScriptMethod Kill { $this.Matado = $true; $this.HasExited = $true }
$script:procesoPrueba | Add-Member ScriptMethod WaitForExit { param($ms) return $this.HasExited -and $ms -gt 0 }
$script:comandoPrueba = '"{0}" {1}' -f $node, $servicio.Argumentos
$script:sidPrueba = $sid
function Pids-Puerto([int]$puerto) { if ($puerto -eq 3004) { $script:ocupantesPrueba } }
function Abrir-Proceso([int]$identificador) { if ($identificador -eq 12345) { $script:procesoPrueba } }
function Get-CimInstance {
  [CmdletBinding()] param($ClassName, $Filter)
  if ($ClassName -eq 'Win32_Process' -and $Filter -eq 'ProcessId = 12345') {
    [pscustomobject]@{ ExecutablePath = $node; CommandLine = $script:comandoPrueba }
  }
}
function Invoke-CimMethod {
  [CmdletBinding()] param($InputObject, $MethodName)
  if ($InputObject -and $MethodName -eq 'GetOwnerSid') { [pscustomobject]@{ ReturnValue = 0; Sid = $script:sidPrueba } }
}

try {
  Rechazar { Proceso-Propio $servicio }
  $registro = @{ pid = 12345; inicio = '1'; proyecto = $tec; sid = $sid; swagger = $true }
  $registro | ConvertTo-Json | Set-Content -LiteralPath $archivo
  Rechazar { Proceso-Propio $servicio } # PID reciclado

  $registro.inicio = $inicio.Ticks.ToString()
  $registro | ConvertTo-Json | Set-Content -LiteralPath $archivo
  $script:sidPrueba = 'otro usuario'
  Rechazar { Proceso-Propio $servicio }
  $script:sidPrueba = $sid
  $script:comandoPrueba = '"{0}" "C:\otro-proyecto\iniciar-validacion-003.ts" iniciar' -f $node
  Rechazar { Proceso-Propio $servicio }
  $script:comandoPrueba = '"{0}" {1}' -f $node, $servicio.Argumentos
  $script:ocupantesPrueba = @(12345, 67890)
  Rechazar { Proceso-Propio $servicio }
  Afirmar (-not $script:procesoPrueba.Matado) 'Se intento parar un proceso sin identidad comprobada.'

  $script:ocupantesPrueba = 12345
  $propio = Proceso-Propio $servicio
  Afirmar ($propio.Proceso.Id -eq 12345 -and $propio.Swagger) 'El registro valido debe identificar al proceso y su modo.'
  Detener-Proceso $propio
  Afirmar ($script:procesoPrueba.Matado -and -not (Test-Path -LiteralPath $archivo)) 'La parada debe usar el proceso verificado y retirar su registro.'

  $script:apiActiva = $true
  $script:proxyActivo = $true
  $respuestaJSON = [pscustomobject]@{ StatusCode = 200; Headers = @{ 'Content-Type' = 'application/json' }; Content = '{"openapi":"3.1.0","paths":{"/avisos":{}}}' }
  $respuestaUI = [pscustomobject]@{ StatusCode = 200; Headers = @{ 'Content-Type' = 'text/html' }; Content = '<script src="/api/v1/docs/iniciar.js"></script>' }
  $respuestaSPA = [pscustomobject]@{ StatusCode = 200; Headers = @{ 'Content-Type' = 'text/html' }; Content = '<div id="root"></div>' }
  $respuesta404 = [pscustomobject]@{ StatusCode = 404 }
  function Respuesta([string]$url) {
    switch (([uri]$url).AbsolutePath) {
      '/api/v1/openapi.json' { if ($script:apiActiva) { $respuestaJSON } else { $respuesta404 } }
      '/api/v1/docs' { if ($script:apiActiva) { $respuestaUI } else { $respuesta404 } }
      '/api/openapi.json' { if ($script:proxyActivo) { Respuesta "$origen/api/v1/openapi.json" } else { $respuestaSPA } }
      '/api/docs' { if ($script:proxyActivo) { Respuesta "$origen/api/v1/docs" } else { $respuestaSPA } }
    }
  }
  Afirmar (Modo-Swagger-Ok $true) 'El modo activo requiere que respondan las cuatro rutas.'
  $script:proxyActivo = $false
  Afirmar (-not (Modo-Swagger-Ok $true)) 'El modo activo debe detectar un proxy desactivado.'
  Afirmar (-not (Modo-Swagger-Ok $false)) 'El modo desactivado debe detectar una API con Swagger activo.'
  $script:apiActiva = $false
  Afirmar (Modo-Swagger-Ok $false) 'El modo desactivado exige ausencia en API y fallback SPA en el proxy.'
  $script:proxyActivo = $true
  Afirmar (-not (Modo-Swagger-Ok $false)) 'El modo desactivado debe detectar que Vite sigue reenviando los atajos.'
  Write-Host 'Pruebas del lanzador aprobadas.'
} finally {
  if (Test-Path -LiteralPath $archivo) { Remove-Item -LiteralPath $archivo }
  Remove-Item -LiteralPath $logs
}
