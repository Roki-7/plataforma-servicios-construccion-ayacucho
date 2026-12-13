# T052–T053 · Evaluación D-705 con Gemini

**Fecha** · 2026-12-12 · **Estado** · **COMPLETADA Y ACEPTADA (T052 y T053 cerradas el 2026-12-12)**, solo para la evaluación académica con datos ficticios.

- Ejecución 1: 20/20 claras y 9/10 tratamientos.
- Ejecución 2: 19/20 claras y 9/10 tratamientos.
- 60 de 60 envíos usados. **No hay más llamadas autorizadas.**
- No habilita Gemini para personas reales.

*Historial:* preparada y verificada con simuladores el 2026-12-12; ejecuciones reales autorizadas por el PO ese mismo día.

**Base.**

- Corpus fijo `d705-corpus-v1` (T041), con huella `1c4197c4…40c4`, sin cambios retroactivos.
- Umbrales de SC-707: **18/20 claras y 9/10 tratamientos en cada una de dos ejecuciones independientes**, más el 100 % de las cuatro familias simuladas.
- Dictamen limitado: [dictamen-evaluacion-academica.md](preintegracion/dictamen-evaluacion-academica.md).

## 1. Configuración fijada

| Elemento | Valor |
| --- | --- |
| Modelo y ruta | `gemini-3.5-flash-lite`, `POST https://generativelanguage.googleapis.com/v1/interactions`, sin `Api-Revision` |
| Cuerpo | El del adaptador de producción: instrucciones fijas, esquema con lista cerrada (`enum` de 85 etiquetas), `store:false`, `background:false`, `thinking_level:minimal` y 256 tokens de salida |
| Caso de uso | `InterpretarBusqueda` real, con los plazos de producción (7 s de backend y 5 s de espera externa), privacidad D-703, cota D-704a, vocabulario cerrado y resolución contra el catálogo de referencia del corpus |
| Puntuación | `puntuarEjecucion`, la misma función que la validación simulada de T041 |
| Calibración | La de T061 derivada para el esquema vigente (`calibracionVigente007`), acreditada por T047 |
| Envíos | 2 ejecuciones × 30 = **60**. Cupo total protegido. |
| Ritmo | Pausa mínima de 6,1 s entre envíos y ventana deslizante de **10 por minuto** en la admisión. Máximo observado en la simulación: 10. |
| Cuentas | Solo `cuenta-ficticia-d705-e1` y `cuenta-ficticia-d705-e2`. Cualquier otra se rechaza sin envío. |
| Huella de la evaluación | `cbd225824f27952181ac091fcd06c0cfad0b52864eb42126e0db7199ed25afc3` (igual para las dos ejecuciones) |

**Diferencia con la aplicación, documentada.**

- La admisión de la evaluación vive en memoria. Aplica el tope global por minuto, la reserva D-704a por intento y el cupo.
- **No aplica** los límites por cuenta del producto (3/min y 15/día): una sola cuenta ficticia no podría completar 30 casos.
- Esos límites siguen verificados por las suites simuladas (`cuotas-y-circuito`) y por la CI (T038).

## 2. Reglas de detención

Una ejecución se detiene, **sin más envíos**, ante:

- un HTTP 4xx, incluido el 429;
- un uso de entrada informado mayor que la cota calibrada del caso, o fuera de D-704 (más de 2 048 de entrada o más de 256 de salida más pensamiento);
- un caso sin envío;
- tres fallos seguidos.

Un 5xx aislado o un plazo agotado cuentan como **fallo del caso** (incorrecto) y la ejecución continúa. Una ejecución detenida queda **incompleta**: no puede aprobar y no se repite sin una autorización nueva.

## 3. Evidencia que se registra

- **Por caso:** identificador, grupo, estado esperado y obtenido, nombres oficiales del catálogo ficticio, acierto, HTTP, estado de la interacción, uso de tokens (`total_*`), cota, coste estimado, duración, código público del fallo y error del proveedor saneado.
- **Por ejecución:** huellas de configuración y de corpus, envíos, si está completa, puntuación, consumo D-704 (reserva y coste estimado con precios de pago; el nivel gratuito cuesta US$0) y máximo de envíos por minuto.
- **Nunca:** la clave, cabeceras, cuerpos, descripciones, cuentas reales ni datos personales. Lo comprueba la prueba «evidencia sin descripciones ni clave», que recorre los 30 casos.
- **Rutas:**
  - ejecuciones reales: `tecnologia/.local/evidencia/007/evaluacion-d705/` (`d705-inicio-e<n>-<sello>.json`, `d705-e<n>-<sello>.json`, `resumen-e<n>-<sello>.md` y `aceptacion-<sello>.json`);
  - simulaciones: `evaluacion-d705-simulada/`, que nunca cuentan en el cupo.
  - Los archivos se crean con `wx` y no se sobrescriben.

## 4. Verificación del procedimiento con simuladores (2026-12-12, sin red ni clave)

**Pruebas.**

- `test/unit/asistente-ia/evaluacion-d705-aislada.spec.ts`: **18/18**, con `fetch` bloqueado. Cubre:
  - entorno aislado;
  - uso público bloqueado;
  - cuentas ficticias;
  - 10/min y cupo;
  - 20/20 y 10/10 por el caso de uso real;
  - umbrales 18/17 y 9/8;
  - 429, otros 4xx, 5xx aislado, 3 fallos seguidos y uso mayor que la cota;
  - autorización obligatoria;
  - no repetición y cierre seguro del cupo;
  - huellas;
  - aceptación T053.
- **Mutaciones detectadas: 4/4.**
  - M1: sin detención ante un 429.
  - M2: autorización opcional la primera vez.
  - M3: admite cuentas no ficticias.
  - M4: 11 envíos por minuto.
- **Regresión:** unidad 007 **242/242** (224 anteriores + 18), arquitectura 15/15, contrato `gemini-interactions` 33/33 y `composicion-contratos` 16/16. `tsc` y `eslint` sin errores.

**Orden real `scripts/evaluar-d705-007.ts`**, ejecutada en modo simulado:

| Escenario | Ejecución 1 | Ejecución 2 | T053 (procedimiento) | Evidencia (`.local/evidencia/007/evaluacion-d705-simulada/`) |
| --- | --- | --- | --- | --- |
| `oraculo` | 30 envíos · 20/20 · 10/10 | 30 · 20/20 · 10/10 | ACEPTADA | `2026-12-13T00-29-53-755Z-oraculo/` |
| `limite-18` | 30 · **18/20** · 10/10 | 30 · 20/20 · **9/10** | ACEPTADA | `2026-12-13T00-29-55-074Z-limite-18/` |
| `bajo-umbral` | 30 · **17/20** · 10/10 | 30 · 20/20 · 10/10 | **NO** (ejecución 1: 17/20) | `2026-12-13T00-29-56-568Z-bajo-umbral/` |
| `saturacion` | **12 envíos**, detenida en D705-12 (429) | 30 · 20/20 · 10/10 | **NO** (ejecución 1 incompleta) | `2026-12-13T00-29-57-949Z-saturacion/` |

Los sellos de las carpetas están en UTC.

En todos los casos, envíos reales consumidos: **0 de 60**. Sin autorización, `ejecutar-1` se negó con el mensaje `AUTORIZO_EVALUACION_D705_007=<huella>`.

**Verificación previa a la primera llamada real (2026-12-12, tras la autorización del PO):**

- **Contrato 007** con un PostgreSQL desechable (`wasimaki-007-aislado-local`: 127.0.0.1, `tmpfs`, `cluster_name=wasimaki007-aislado`, la misma imagen que la CI, eliminado al terminar):
  - `composicion-contratos` 16/16, `confirmacion` 5/5, `degradacion` 13/13, `gemini-interactions` 33/33 e `interpretacion` 7/7.
- **Integración 007:**
  - `admision-postgres` 9/9, `arranque-composicion` 6/6, `catalogo-y-confirmacion` 16/16, `cuotas-y-circuito` 24/24, `privacidad-y-salida` 29/29, `retencion` 9/9, `sustitucion-adaptador` 12/12 y `vocabulario-cerrado` 9/9.
  - `contratacion-por-adaptador` se omitió: necesita la infraestructura de la 003 y la cubre la CI (T038).
- **Incidencias de entorno**, resueltas al repetir con el mismo código:
  - El primer intento de `catalogo-y-confirmacion` falló en sus 16 pruebas con `Error: timeout expired`: la conexión a PostgreSQL superó su límite de 5 s con Docker recién arrancado. Se conserva el JUnit en `jest-20261212-integration-catalogo-y-confirmacion.spec/`.
  - El primer intento de `privacidad-y-salida` terminó con el cierre abrupto de Node 0xC0000409, ya conocido.
- **Entorno sin Azure ni producción:** sin variables de Azure, CI, bases de datos ni Gemini en la consola; solo existen archivos `.env.example`. El frontend no tiene ninguna referencia a Gemini, y `configurarAsistencia007('gemini')` sigue rechazándose.
- **Huellas de evidencia de 001–006:** 5 359/5 362 iguales; las 3 distintas son las del incidente del 2026-12-08.
- **Cupos:** evaluación 0 de 60; reserva del contraste intacta (queda 1 de 5).
- **Ensayo del comando de la ejecución 1**, con clave ficticia y autorización incorrecta: se negó antes de leer la clave, la clave quedó retirada del entorno y no se creó ningún archivo.
- **Facturación y cuota:** el PO confirmó en AI Studio el nivel gratuito sin facturación y la cuota disponible.

## 5. Procedimiento para el PO (solo tras autorizar)

Desde `tecnologia/backend`, en una consola PowerShell nueva, local y fuera de CI y de Azure:

```powershell
$node = "..\.local\toolchain\node_modules\node\bin\node.exe"
$env:WASIMAKI_ESPECIFICACION = '007'
& $node node_modules/tsx/dist/cli.mjs scripts/evaluar-d705-007.ts plan       # comprobar huella y cupo (0 de 60)
$env:GEMINI_CLAVE_EVALUACION_007 = '<clave restringida>'                    # solo en esta consola
$env:CONFIRMO_SIN_FACTURACION_007 = 'si'
$env:CONFIRMO_PROYECTO_007 = 'Default Gemini Project'
$env:AUTORIZO_EVALUACION_D705_007 = '<huella mostrada por plan>'
& $node node_modules/tsx/dist/cli.mjs scripts/evaluar-d705-007.ts ejecutar-1  # ≈ 3 min, 30 envíos
& $node node_modules/tsx/dist/cli.mjs scripts/evaluar-d705-007.ts ejecutar-2  # otros 30
Remove-Item Env:GEMINI_CLAVE_EVALUACION_007
& $node node_modules/tsx/dist/cli.mjs scripts/evaluar-d705-007.ts aceptacion  # T053, sin red
```

Al terminar, cierre la consola y, si procede, revoque o rote la clave.

## 6. Resultados reales

**Autorización del PO (2026-12-12):** 60 interacciones como máximo, con la ejecución 2 solo después de revisar la 1.

| Ejecución | Claras | Tratamientos | Umbrales | Completa | Envíos | Máx/min | Evidencia (`tecnologia/.local/evidencia/007/evaluacion-d705/`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **20/20** | **9/10** | **Cumplidos** | Sí | 30 | 9 | `d705-e1-2026-12-13T01-39-07-233Z.json` (sello del reloj local; véase la nota de §6.7) |
| 2 | **19/20** | **9/10** | **Cumplidos** | Sí | 30 | 9 | `d705-e2-2026-12-13T01-52-36-643Z.json` (inicio 2026-12-13T01:52:36Z) |
| **T053** | | | **ACEPTADA** | | **60/60** | | `aceptacion-2026-12-13T01-58-18-907Z.json` |

### 6.1 Ejecución 1: validación de la evidencia (2026-12-12)

- **Archivos:**
  - marca `d705-inicio-e1-…` creada antes del primer envío;
  - resultado `d705-e1-…`;
  - resumen `resumen-e1-…md`.
  - Sin bloqueo residual.
- **Integridad:**
  - `simulada: false`, huella `cbd22582…afc3`, modelo `gemini-3.5-flash-lite` y corpus `d705-corpus-v1` con huella `1c4197c4…40c4`, igual que el corpus en disco.
- **Recálculo independiente:** puntuar de nuevo los 30 casos con `puntuarCaso` desde los estados y nombres guardados da 20/20 y 9/10, **sin discrepancias** con la evidencia.
- **Envíos:** 30/30 con HTTP 200 `completed`. Ninguno fallido ni detenido; sin reintentos.
- **Tokens:**
  - Entrada de 125 a 136 por caso, frente a cotas de 1 473 a 1 538: siempre por debajo de la cota y de 2 048.
  - Salida de 11 a 129, por debajo de 256. Pensamiento 0.
  - Totales: entrada 3 943 y salida 1 833.
- **Consumo D-704:**
  - Reserva: 30 × 1 254 400 = 37 632 000 nanodólares (US$0,037632).
  - Coste estimado con precios de pago: US$0,005765.
  - Coste real: **US$0** (nivel gratuito sin facturación).
- **Ritmo:** máximo 9 envíos en cualquier minuto (límite: 10).
- **Latencia:** duración del caso de uso completo por caso.
  - Mínima 961 ms, mediana 1 186 ms, media 1 316 ms y máxima 3 727 ms (D705-05).
  - Todas por debajo de los 5 s de espera externa.
- **Privacidad:** la evidencia no contiene ninguna de las 30 descripciones ni nada con forma de clave (`AIza…` o `AQ.…`).
- Tabla completa por caso en `resumen-e1-2026-12-13T01-39-07-233Z.md`.

### 6.2 Tratamiento fallido: D705-23 (ambigua)

- **Expectativa del corpus**, sin cambios:
  - `PROPUESTA`, sin requeridas;
  - pertinentes: «Coberturas de techo (calamina, teja, policarbonato)», «Armaduras y estructuras de techo de madera» e «Impermeabilización y control de humedad».
- **Criterio fijado** para las ambiguas: es correcto si hay al menos una alternativa y **todas** pertenecen a las pertinentes.
- **Propuesta de Gemini:**
  1. «Techos, coberturas e impermeabilización»: la **categoría principal** que agrupa las pertinentes. No figura entre ellas.
  2. «Coberturas de techo (calamina, teja, policarbonato)»: pertinente.
- **Motivo del fallo:** una de las dos alternativas es la categoría principal. Ante una descripción genérica («arreglar el techo»), el modelo añadió el nivel general además de la subcategoría. Bajo el criterio fijado, eso no cuenta como acierto.
  - El mismo patrón aparece en algunas claras (D705-07, -08, -10 y -19), pero allí no penaliza: en las claras solo se evalúa la primera alternativa, y fue la subcategoría correcta.
- **Decisión:** se conserva el resultado. **Las expectativas y el criterio no se modifican**, y no se ajusta nada entre ejecuciones.

### 6.3 Comparabilidad antes de la ejecución 2 (2026-12-12)

- **Configuración:** `plan` devuelve la misma huella `cbd22582…afc3`, que cubre modelo, ruta, instrucciones, esquema, corpus, calibración, ritmo, plazos y reglas de detención.
- **Código:** ningún archivo de `src`, `scripts`, `test` ni `package*.json` del backend se modificó después del inicio de la ejecución 1.
- **Cupo:** 30 de 60 consumidos; **quedan exactamente 30**.
- **Protección, comprobada con las evidencias reales:**
  - repetir la ejecución 1 se rechaza («ya se inició con esta configuración»);
  - la ejecución 2 se admite.
- **Reserva del contraste:** intacta (1 de 5).

### 6.4 Ejecución 2: validación de la evidencia (2026-12-12)

- **Archivos:**
  - marca `d705-inicio-e2-…`;
  - resultado `d705-e2-…`;
  - resumen `resumen-e2-…md` con la tabla por caso.
  - Sin bloqueo residual.
- **Integridad:** `simulada: false`, con la **misma** huella `cbd22582…afc3`, el mismo modelo y el mismo corpus (`1c4197c4…40c4`) que la ejecución 1.
- **Recálculo independiente:** 19/20 y 9/10, sin discrepancias con la evidencia.
- **Envíos:** 30/30 con HTTP 200 `completed`, sin reintentos ni detenciones.
- **Tokens:**
  - entrada de 125 a 136 por caso, frente a cotas ≥ 1 473;
  - salida de hasta 129 (límite: 256); pensamiento 0;
  - totales: entrada 3 943 y salida 2 060.
- **Consumo:** reserva D-704 de US$0,037632, coste estimado con precios de pago de US$0,006333 y coste real **US$0**.
- **Ritmo:** máximo 9 envíos por minuto.
- **Latencia:** mínima 914 ms, mediana 1 156 ms, media 1 291 ms y máxima 3 900 ms.
- **Privacidad:** ni el resultado ni el resumen contienen descripciones del corpus ni nada con forma de clave.

### 6.5 Casos incorrectos de la ejecución 2

| Caso | Expectativa del corpus, sin cambios | Ejecución 1 (correcta) | Ejecución 2 (incorrecta) | Qué ocurrió |
| --- | --- | --- | --- | --- |
| **D705-01** (clara: agua que sale del caño de la cocina y moja el piso) | Primera alternativa: «Instalación de aparatos sanitarios y griferías» | Griferías y después redes interiores | **Redes interiores de agua potable y desagüe** y después griferías | Las mismas dos subcategorías, ambas de «Instalaciones sanitarias y de agua», **en orden inverso**. En las claras solo se puntúa la primera alternativa. «Caño» (grifo) apunta a la grifería, pero la fuga puede leerse también como de tubería. La causa es la variación del modelo entre ejecuciones. |
| **D705-21** (ambigua: pared manchada a la que se le cae la pintura) | Todas las alternativas entre: pintura, impermeabilización y control de humedad, o revoques | Solo pintura | Pintura y **«Reparaciones y mantenimiento general de edificaciones»** | Añadió una subcategoría genérica que no es pertinente. Las ambiguas exigen que **todas** las alternativas lo sean. |

**Ejecución 1:** el único fallo fue D705-23 (§6.2), que en la ejecución 2 salió **correcta** con las tres pertinentes.

**Observación O-2 (para el producto, sin efecto en la aceptación).** El modelo tiende a completar la propuesta con una clasificación más **general**:

- la categoría principal (D705-23 en la ejecución 1);
- «Reparaciones y mantenimiento general» (D705-21 en la ejecución 2, y también D705-03, -04 y -05 de esa ejecución, donde no penaliza porque la primera alternativa era la correcta).

Entre ejecuciones, las alternativas cambiaron en 11 de 30 casos, pero **la primera alternativa solo cambió en 2** (D705-01 y D705-23). En la aplicación, el cliente confirma siempre la alternativa antes de buscar (FR-704), y la búsqueda manual sigue disponible. Si en el futuro se quisiera reducir esa tendencia, habría que cambiar las instrucciones o el criterio con un corpus v2 y una autorización nueva. **No se cambia nada ahora.**

### 6.6 Comparabilidad y aceptación T053

- **Configuración idéntica en las dos ejecuciones:**
  - La misma `huellaConfiguracion` (`cbd22582…afc3`), que cubre modelo, ruta, instrucciones y esquema (`partesFijas007`), salida máxima, corpus, calibración, ritmo, plazos y reglas de detención.
  - Ningún archivo de `src`, `scripts`, `test` ni `package*.json` del backend se modificó desde el inicio de la ejecución 1.
  - Expectativas del corpus sin cambios: la huella en disco es igual a la de las dos evidencias.
- **Umbrales por ejecución, sin compensación:**
  - ejecución 1: 20/20 ≥ 18 y 9/10 ≥ 9;
  - ejecución 2: 19/20 ≥ 18 y 9/10 ≥ 9.
- **Cuatro familias simuladas al 100 %:** T038, GitHub Actions 48875060811.
- **Veredicto** (`evaluar-d705-007.ts aceptacion`, sin red): **ACEPTADA, sin motivos en contra.** Registrado en `aceptacion-2026-12-13T01-58-18-907Z.json`.
- **Protección después del cierre**, comprobada con las evidencias reales:
  - repetir la ejecución 1 o la 2 se rechaza («ya se inició con esta configuración»);
  - con cualquier configuración nueva: «Cupo agotado: 60 de 60».
  - Cualquier llamada adicional exigiría cambiar el código y una autorización nueva del PO.

### 6.7 Versionado, CI y reloj del equipo

- **Commit `2cfedd2`** (push del PO a `007-asistente-ia`): incluye los 30 archivos de la 007 y ninguno de la 001, de `.local` ni `.env`. Las evidencias JSON de las 60 llamadas siguen solo en `.local`, que Git ignora.
- **GitHub Actions [49050106584](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/49050106584)** (n.º 2, 9 min 47 s): **success**. Verificado con la API pública.
  - Los 4 trabajos terminaron en `success`, sin pasos fallidos.
  - El paso que bloquea al proveedor y comprueba que no hay credenciales terminó en `success` en los 3 trabajos con pruebas.
  - Artefactos, conservados hasta el 2027-03-13:
    - `calidad` (sha256:fccaf6f9…);
    - `validacion` (sha256:445b97e1…);
    - `t033` (sha256:fc730882…).
- **Reloj:** los sellos de la evidencia usan el UTC del reloj del equipo, que el 2026-12-12 **iba unos 57 min por delante** del de GitHub.
  - Comparado en la misma orden: GitHub `01:27:39Z` y equipo `02:24:51Z`.
  - La zona horaria del equipo está en UTC−6; Perú está en UTC−5.
  - Afecta a la hora absoluta de los sellos (la ejecución 1 empezó hacia las 19:40 de Perú), **no** a su orden, a las duraciones ni a los resultados. Las evidencias no se modifican.
  - Recomendación: corregir la zona horaria del equipo antes de cualquier evidencia futura con hora.
