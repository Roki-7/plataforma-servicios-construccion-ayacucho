# Guía de validación prevista — 007 Asistente de Inteligencia Artificial

Los escenarios de esta guía se ejecutan cuando exista una implementación autorizada. La planificación solo verifica los artefactos de diseño. [Especificación](spec.md) · [Plan](plan.md)

## 1. Preparar el entorno de prueba

1. Usar el runtime y las dependencias fijadas por el repositorio, con una base PostgreSQL desechable y una red de prueba separada. Aplicar las migraciones vigentes y las aditivas de 007 únicamente a esa base.
2. Arrancar la composición `oferta-007` en modo simulado, con un origen HTTPS de validación y un identificador de demostración aislado. La configuración prevista admite `ASISTENCIA_IA_MODO=simulada`. El proceso de CI carece de credenciales de Gemini y de acceso a ese endpoint. La composición existente seguirá disponible para regresión.
3. Preparar cuentas ficticias con perfil cliente, prestador exclusivo y doble perfil, dos sesiones de una cuenta, una sesión vencida y un visitante. Usar oferta ficticia visible y no visible, clasificaciones activas, inactivas, descendientes de un padre inactivo y nombres iguales bajo padres distintos. El simulador debe permitir medir las llamadas y controlar sus estados, plazos y respuesta.
4. Mantener las bases, cuotas y volúmenes de cualquier otra validación fuera de este entorno. Guardar los informes en la ruta de evidencia local prevista por el repositorio.

Comandos previstos para cuando se incorporen las suites, desde la raíz. Los nombres `asistente-ia` y `playwright.007.config.ts` son destinos del plan.

```powershell
npm.cmd --prefix tecnologia/backend run test:unit -- --testPathPatterns=asistente-ia
npm.cmd --prefix tecnologia/backend run test:contract -- --testPathPatterns=asistente-ia
npm.cmd --prefix tecnologia/backend run test:integration -- --runInBand --testPathPatterns=asistente-ia
npm.cmd --prefix tecnologia/backend run test:architecture -- --testPathPatterns=asistente-ia
npm.cmd --prefix tecnologia/frontend run test:unit -- asistente-ia
$env:PLAYWRIGHT_JUNIT_OUTPUT_FILE = "$PWD\tecnologia\.local\evidencia\007\e2e-<fecha>-<etiqueta>.xml"   # archivo nuevo
npm.cmd --prefix tecnologia/frontend run test:e2e -- --config=playwright.007.config.ts
```

**Protección de evidencias.** Antes de ejecutar, definir `$env:WASIMAKI_ESPECIFICACION = '007'`. En ese contexto:

- Jest y Vitest escriben en `evidencia/007`, rechazan destinos de 001–006, y la integración solo corre filtrada por `asistente-ia`.
- Los ejecutores Playwright de 001, 002 y 003 se niegan a cargar, también con `--list`.
- `playwright.007.config.ts` exige un JUnit nuevo dentro de `evidencia/007`, y con `--list` no escribe archivos.

En Jest, `--testPathPatterns` va siempre después de `--selectProjects` y nunca como ruta posicional. Registro de incidentes: [`evidencia/incidentes-evidencia.md`](evidencia/incidentes-evidencia.md).

## 2. Recorridos con simuladores

| Verificación | Acción | Resultado esperado |
| --- | --- | --- |
| Acceso y privacidad | Intentar desde visitante, prestador exclusivo y sesión vencida. Enviar entradas ficticias detectables, dudosas, fuera de límite o malformadas directamente al backend. Repetir como cliente con un texto apto. | 401 o 403 según identidad o perfil. Cero llamadas para entradas rechazadas. Se pide corregir de forma clara y la vía manual queda disponible. El cliente y la cuenta con doble perfil participan si cumplen D-701. Los registros y errores omiten los valores de prueba. |
| Interpretación y confirmación | Simular alternativas válidas e inválidas, ambigüedad, varios trabajos y falta de detalle. Elegir una alternativa, editar distrito o disponibilidad y confirmar. Repetir desactivando una clasificación entre revisión y confirmación. | Hasta tres alternativas vigentes, con una selección por consulta. Cero consultas asistidas antes de confirmar y cero llamadas al intérprete al confirmar o paginar. Con clasificación obsoleta, 409 y revisión. Con criterios válidos, equivalencia con los filtros manuales y mensaje de ausencia de resultados cuando procede. |
| Consumo y recuperación | Preparar contadores justo antes de cada tope. Emitir solicitudes concurrentes desde dos sesiones de una cuenta y desde cuentas distintas, repetir una clave, simular fallo tras admisión y reinicio. Simular 5xx, timeout, salida inválida y HTTP 429 con una espera superior a 60 s. | Cada intento enviado se cuenta una vez. Se aplican límites por cuenta y globales, corte acumulado y estimado. La pausa es compartida, los resultados tardíos quedan descartados y una nueva solicitud elegible comprueba la recuperación. Con proveedor sin respuesta se limita la espera externa a 5 s y se ofrece vía manual en ≤8 s desde el gesto. |
| Sustitución y accesibilidad | Sustituir el simulador por otra implementación del puerto. Repetir contrato y regresiones de búsqueda y contratación. Recorrer búsqueda, revisión, corrección, error y filtros en Chromium, Firefox y WebKit a 360, 768 y 1366 px. Incluir teclado y verificación con lector de pantalla. | PR05 conserva entidades y casos de uso. PR08 acredita tiempos y alternativa manual. El recorrido se completa con etiquetas, foco y mensajes perceptibles y sin desbordes generales. |

Conservar evidencias con entorno, revisión, navegador, tiempos, recuentos y resultado por escenario. Usar sentinelas ficticios para comprobar fugas. La CI y los informes omiten credenciales, descripciones originales y cuerpos del proveedor.

### 2.1 Observación con teclado y lector de pantalla (CA-IA-15)

Guía práctica paso a paso para T037, con el lanzador del entorno, las combinaciones, los resultados esperados y la clasificación de fallos: [`evidencia/guia-t037-lector-pantalla.md`](evidencia/guia-t037-lector-pantalla.md). Plantilla de registro: `tecnologia/.local/evidencia/007/t037-observacion-lector.md`.

Las pruebas `tecnologia/frontend/test/e2e/asistente-ia/accesibilidad.spec.ts` automatizan teclado, foco visible, etiquetas, descripciones, regiones vivas, desborde y el recorrido de privacidad en las nueve combinaciones. La percepción real con lector de pantalla no se puede automatizar: una persona la observa con este guion sobre el entorno simulado de la sección 1 (`playwright.007.config.ts` levanta el origen HTTPS local; también puede usarse `servidor-e2e.ts` de forma manual) y con las cuentas ficticias que este crea.

| Paso | Acción (solo teclado) | Debe anunciarse o percibirse |
| --- | --- | --- |
| 1 | Iniciar sesión con la cuenta cliente ficticia y abrir «Buscar». Recorrer con Tab hasta el panel. | Región «Describa lo que necesita», marca «Opcional» y campo «Descripción del trabajo», con el aviso de envío a un servicio externo y los caracteres disponibles como descripción. |
| 2 | Escribir el texto ficticio dudoso `Coordinar con Rosa para pintar la fachada` y pulsar Enter en «Sugerir clasificación». | Alerta inmediata: «Su descripción parece incluir datos personales…», la lista «No incluya:» con cinco tipos de dato y un ejemplo. No se repite «Rosa». El foco vuelve al campo, que se anuncia como no válido y con la guía como descripción. |
| 3 | Corregir a `Pintar la fachada` sin pulsar ningún botón. | El campo deja de anunciarse como no válido. No se envía nada hasta un nuevo gesto. |
| 4 | Tab hasta «Sugerir clasificación» y Enter. | Mientras espera, el botón conserva el foco y se anuncia como «Preparando sugerencia…» no disponible. Después, la región de estado anuncia «Hay una clasificación sugerida.». |
| 5 | Tab hasta la opción sugerida; Espacio o flechas para elegir; Tab hasta «Aplicar a la búsqueda» y Enter. | Grupo «Clasificación sugerida» con su tipo (categoría, subcategoría o especialidad). Tras aplicar, los resultados cambian y el criterio aplicado se identifica en los filtros. |
| 6 | Con varias alternativas, pulsar «Aplicar» sin elegir. | El grupo anuncia «Elija una de las clasificaciones sugeridas.». La búsqueda no cambia. |
| 7 | Pulsar «Usar los filtros» o tabular hasta los filtros manuales en cualquier estado. | Los filtros siguen operables durante la espera, los avisos y la corrección. |

Combinaciones mínimas: NVDA con Firefox y con Chrome en Windows, y Narrador con Edge. VoiceOver con Safari, si se dispone de macOS o iOS. Repetir a 360 px (zoom o ventana estrecha) y a 1366 px. Registrar en `tecnologia/.local/evidencia/007/us3-pr05.md`, por cada combinación: fecha, lector y versión, navegador y versión, ancho, resultado de cada paso (cumple, no cumple u observación) y la persona que observa. No registrar descripciones reales ni datos personales. Mientras no exista esta observación, CA-IA-15 queda **pendiente de verificación humana**, aunque las pruebas automatizadas pasen.

**Estado (2026-12-08).** Hay una observación humana favorable con NVDA + Chrome. La cobertura parcial se aceptó por la excepción [EXC-007-01](evidencia/excepcion-t037.md): **no se realizaron** las seis observaciones de esta guía. Deben repetirse completas antes de habilitar usuarios reales (T054).

## 3. Compatibilidad con 001–006

Ejecutar estas regresiones cuando se valide la implementación. Las suites de integración requieren sus configuraciones aisladas documentadas.

```powershell
npm.cmd --prefix tecnologia/backend run test:contract -- --testPathPatterns=composicion-contratos
npm.cmd --prefix tecnologia/backend run test:architecture
npm.cmd --prefix tecnologia/backend run test:integration:002
npm.cmd --prefix tecnologia/backend run test:integration:003
npm.cmd --prefix tecnologia/backend run test:integration:004
npm.cmd --prefix tecnologia/backend run test:integration:005
npm.cmd --prefix tecnologia/backend run test:integration:006
npm.cmd --prefix tecnologia/frontend run test:unit -- busqueda-publica
```

En la 007, las regresiones dirigidas de 001–006 se ejecutan con `tecnologia/scripts/regresion-t040.ps1 -Fase A|B|C -Autorizado`, siempre con la autorización expresa del PO. El lanzador incluye la regresión de contratación por adaptador (T033) en la fase A. Procedimiento: [`evidencia/procedimiento-t040.md`](evidencia/procedimiento-t040.md).

Complementar con la regresión de sesión y perfiles de 001, la composición 006 con 007 desactivada y la búsqueda pública con el proveedor caído o la cuota agotada. Comparar contratos, perfiles autorizados, paginación y visibilidad de 002, elegibilidad de 003, aceptación y unicidad de 004, finalización de 005 y registro de avisos sin bloqueo de 006. [Guía 001](../001-usuarios-y-acceso/quickstart.md) · [Guía 002](../002-prestadores-y-catalogo/quickstart.md) · [Guía 006](../006-notificaciones/quickstart.md)

## 4. Evaluación D-705 fuera de CI

1. Obtener autorización expresa para llamar al proveedor y verificar las condiciones del proyecto de [R-702 a R-704](research.md#r-702-proveedor-y-salida-estructurada). Verificar cuota efectiva, tipo de clave, modo de tratamiento y cotas de tokens. La evaluación usa solo datos sintéticos aptos. El nivel de pago permanece bajo aprobación separada.
2. Revisar y fijar los 30 casos, las expectativas y el catálogo de referencia. Vincular las clasificaciones válidas al catálogo real, con oferta ficticia. Mantener la versión inicial y registrar la configuración del candidato.
3. Programar dos ejecuciones independientes con esa misma configuración y el mismo conjunto. Repartirlas dentro de las ventanas de D-704 y la cuota efectiva del proyecto. Contabilizar cada envío. No reintentar automáticamente y registrar los bloqueos o fallos que dejen una ejecución inconclusa.
4. Exigir en **cada** ejecución al menos 18/20 clasificaciones correctas y 9/10 tratamientos correctos. Exigir también el 100 % de las verificaciones automatizadas simuladas de privacidad, catálogo, confirmación y continuidad manual. Guardar resultados por caso y por ejecución. Si falta un umbral o la evidencia está incompleta, dejar la aceptación pendiente, corregir la causa y repetir la evaluación con las expectativas fijadas.

**Herramienta (2026-12-12):** `tecnologia/backend/scripts/evaluar-d705-007.ts`, con los modos `plan`, `simular`, `ejecutar-1`, `ejecutar-2` y `aceptacion`. El procedimiento completo está en [evaluacion-d705.md](evidencia/evaluacion-d705.md) §5. El cupo autorizado (60) está agotado.

Los resultados de esta evaluación no comprueban por sí solos las condiciones de activación para usuarios reales. Esa activación depende de la revisión de tratamiento y retención documentada. [SC-707](spec.md#measurable-outcomes) · [Decisiones de privacidad y presupuesto](research.md)

## 5. Referencias de verificación y resultados reales (2026-12-08; CI del 2026-12-11)

Todos los resultados son locales, con intérprete simulado y datos ficticios. La evidencia está en `tecnologia/.local/evidencia/007/`. La trazabilidad está en [`docs/trazabilidad.md`](../../docs/trazabilidad.md#asistente-de-búsqueda-con-ia-007--hu06).

| Verificación | Criterios | Resultado | Evidencia |
| --- | --- | --- | --- |
| US1 · interpretación y confirmación | CA-IA-01 a CA-IA-08, SC-701 y SC-702 | Contrato 12/12; unitarias 59/59; navegador 63/63 | `us1.md` |
| US2 · degradación y **PR08** | CA-IA-09 a CA-IA-12, SC-703 | Contrato 7/7; integración `cuotas-y-circuito` 22/22; navegador 63/63 | `us2-pr08.md` |
| US3 · privacidad y salida | CA-IA-13, CA-IA-14, CA-IA-16, CA-IA-17 y SC-704 | Integración `privacidad-y-salida` 29/29; reportes seguros 6/6 | `us3-pr05.md` |
| **PR04/EQ-04** para los dos POST | CA-IA-18 (T031) | Matriz de cinco actores sobre interpretación y confirmación: conforme | `us3-pr05.md`, sección «C-01» |
| Accesibilidad | CA-IA-15 y SC-705 | 27/27 en 9 combinaciones y observación NVDA + Chrome favorable. T037 cerrada por EXC-007-01: **no se hicieron** las seis observaciones humanas | `t037-observacion-lector.md`, `evidencia/excepcion-t037.md` |
| **PR05**, sustitución del adaptador | CA-IA-19 y SC-706 | Búsqueda 12/12; contratación de la 004 con ambos adaptadores 1/1 (T033) | `us3-pr05.md`, `regresion-001-006.md` |
| Composición y arquitectura | T039 | Contratos 16/16 (7 espejos, inventarios 17/40/58/65/71/74/76); arquitectura 11/11 | `t039-composicion-arquitectura.md` |
| Regresión de 001–006 | T040 | Fases A, B y C aprobadas; evidencia histórica idéntica | `regresion-001-006.md` |
| Corpus D-705 | T041, SC-707 (preparación) | 30 casos verificados contra el catálogo aprobado; 17/17 | `t041-corpus-d705.md` |
| CI simulada y 4 controles de SC-707 | T038 | **GitHub Actions, [ejecución 48875060811](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/48875060811)** (commit `265ae6c`, 2026-12-11): éxito en `calidad`, `validar-007`, `regresion-t033` y `controles-sc707`, con los 4 controles al 100 %, sin credenciales y con el proveedor bloqueado | `t038-ci-simulada.md` |
| Cierre académico | D-706 | Alcance académico terminado. 63 tareas cerradas y 5 diferidas para uso real. **No habilitado** para personas reales | `specs/007-asistente-ia/evidencia/cierre-academico.md` |
| Evaluación D-705 con Gemini | SC-707, T052, T053 | **Aceptada (2026-12-12).** Dos ejecuciones reales autorizadas en un entorno local aislado con datos ficticios: 20/20 y 9/10, y 19/20 y 9/10. 60/60 envíos y coste real US$0. **No habilita a personas reales.** | `specs/007-asistente-ia/evidencia/evaluacion-d705.md` |

## Regresión local de búsqueda · INC-007-05

Desde la raíz del worktree, usar Node 24, las dependencias de ambos proyectos y el entorno desechable de la 007 de la sección 1. La prueba de API crea y retira su propia base. Requiere `DATABASE_URL_007_PRUEBAS` de loopback, usuario y base `wasimaki007`, clúster `wasimaki007-aislado` y el catálogo de validación local. Para Playwright se necesitan el certificado HTTPS local y Chromium. El patrón explícito evita que Jest interprete el punto de una carpeta `.local` del worktree como parte del patrón.

```powershell
$env:WASIMAKI_ESPECIFICACION = '007'
$destino = Join-Path $PWD ('tecnologia/.local/evidencia/007/equivalencia-' + [guid]::NewGuid().ToString('N'))
$env:EVIDENCIA_JEST = $destino
npm.cmd --prefix tecnologia/backend run test:integration -- --runInBand --testPathPatterns=asistente-ia/equivalencia-rf09 "--testMatch=**/test/integration/**/*.spec.ts"
if ($LASTEXITCODE -ne 0) { throw 'Falló la equivalencia RF09' }
$env:PLAYWRIGHT_JUNIT_OUTPUT_FILE = Join-Path $destino 'navegador.xml'
npm.cmd --prefix tecnologia/frontend run test:e2e -- --config=playwright.007.config.ts --project=chromium-360 --project=chromium-1366 --grep=INC-007-05
```

Ejecutar en un worktree de pruebas limpio. Playwright usa su propio directorio temporal de navegadores. Preservar antes los adjuntos previos si se reutiliza el entorno. Para conservar las capturas enmascaradas del caso aislado, establecer `CONSERVAR_TRAZAS_007=1` solo durante esa ejecución. La matriz usa el conjunto reducido del repositorio y funciona sin la rama 008. El recorrido del navegador usa el simulador de la 007.
