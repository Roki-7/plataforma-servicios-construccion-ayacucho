# Modelo `gemini-3.5-flash-lite` y calibración de tokens (fase 1)

**Fecha** · 2026-12-10

**Decisiones del PO:**

- Modelo `gemini-3.5-flash-lite`.
- Autorizadas hasta 90 solicitudes a `countTokens` con datos ficticios, siempre que no generen cargos.
- **No autorizadas** las interacciones reales.

**Estado:**

- Cambio de modelo y coste aplicados y verificados con simuladores.
- Herramienta de calibración lista y probada sin red.
- **Fase 1 ejecutada por el PO el 2026-12-10** desde su consola: 90/90 mediciones válidas (§7). Hubo una segunda ejecución no autorizada de 73 solicitudes, registrada como desviación (§7.2). Desde el 2026-12-11 la herramienta impide repeticiones y ejecuciones simultáneas (§8).

## 1. Comprobación documental del modelo

Consulta del 2026-12-10. El detalle está en [revision-api.md](revision-api.md).

| Punto pedido | Resultado | Cómo se confirma en el proyecto |
| --- | --- | --- |
| Disponibilidad en el proyecto | El modelo es «Stable», sin fecha de retiro anunciada. **La disponibilidad en el proyecto no puede verificarse sin la sesión del PO.** | AI Studio → <https://aistudio.google.com/rate-limit>: comprobar que el modelo aparece con cuotas. Lo hace el PO. |
| Cuotas RPM/TPM/RPD | Google **no publica** las del nivel gratuito para este modelo. Se aplican por proyecto, no por clave. | La misma página. Lo registra el PO en [cuotas.md](cuotas.md). |
| API `v1`, Interactions y salida estructurada | El modelo figura en `model` de `POST /v1/interactions`. La salida estructurada es «Supported» y `response_format` admite un esquema JSON. El uso de `enum` en `v1` solo se ve en ejemplos `v1beta`. | Con la primera interacción autorizada. Si responde 400 con el esquema, se detiene y se informa. |
| Pensamiento | `minimal` por omisión; niveles `minimal`, `low`, `medium` y `high`. No se documenta que se pueda desactivar. | El adaptador fija `minimal` y 256 tokens de salida, pensamiento incluido. |

## 2. Precios y coste corregido (D-704a revisada)

Los precios publicados coinciden con los indicados por el PO:

- **US$0,30 por millón de tokens de entrada.**
- **US$2,50 por millón de salida, pensamiento incluido.**
- Gratuitos en el nivel gratuito.

| Concepto | `gemini-3.1-flash-lite` (D-704a) | **`gemini-3.5-flash-lite`** |
| --- | --- | --- |
| Entrada máxima (2 048 tokens) | 512 µUS$ | **614,4 µUS$** |
| Salida máxima (256 tokens) | 384 µUS$ | **640 µUS$** |
| **Reserva por intento** | 896 000 nanodólares | **1 254 400 nanodólares (US$0,0012544)** |
| Último intento admitido antes de US$2 | 2 232 | **1 594**: 1 594 × 1 254 400 = 1 999 513 600; el siguiente superaría 2 × 10⁹ |
| Tope de 3 000 intentos | No se alcanza | No se alcanza: US$2 llega primero |

- Sin cambios: 2 048 tokens de entrada, 256 de salida, 3/min y 15/24 h por cuenta, 150/24 h globales, 5 s y 8 s.
- En el nivel gratuito el cargo real es 0. La reserva es un control interno.
- Lugares actualizados:
  - código: `admision-asistencia-007.ts` y `metricas-asistencia-007.ts`;
  - pruebas: `admision-postgres`, `cuotas-y-circuito`, `privacidad-y-salida`, `vocabulario-cerrado` (corte en 1 594) y `metricas`;
  - documentación: spec, research, plan, decision-i4 y cuotas.

## 3. `countTokens`: coste y alcance

- **Coste.** La página de [facturación](https://aistudio.google.com/docs/billing) dice que las solicitudes a la API «`GetTokens`» no se facturan ni consumen cuota de inferencia.
  - Observación: la página usa el nombre `GetTokens`, no `countTokens`.
  - Con un proyecto **sin facturación vinculada** no puede haber cargo en ningún caso. Por eso la herramienta exige la confirmación expresa `CONFIRMO_SIN_FACTURACION_007=si`.
- **Alcance.** La página de [tokens](https://aistudio.google.com/docs/tokens) dice que devuelve «el total de tokens de la entrada».
  - **No documenta que cuente el esquema de salida.** No lo presuponemos.
  - La herramienta mide la solicitud completa sin esquema (M04) y con esquema (M05).
  - Si la diferencia es 0, el esquema no se contó (o no se admitió). Entonces el contraste con `usage.total_input_tokens` de interacciones reales es imprescindible para acreditar T047.
- **Ruta.** El único ejemplo oficial usa `POST /v1beta/models/{modelo}:countTokens` con `Api-Revision: 2026-05-20`. No hay una ruta `v1` documentada.

## 4. Herramienta de calibración

Código:

- `tecnologia/backend/scripts/calibracion-tokens-007.ts`: el núcleo.
- `scripts/calibrar-tokens-007.ts`: la interfaz de consola.
- Pruebas en `test/unit/asistente-ia/calibracion-tokens.spec.ts`: 11/11, sin red.

| Control | Implementación |
| --- | --- |
| Tope | Plan fijo de **90** mediciones; no planifica ni ejecuta más. Sin reintentos; se detiene en el primer fallo. |
| Datos | Solo instrucciones, esquema, nombres del catálogo de referencia y la descripción sintética más larga del corpus D-705. Ninguna persona real. |
| Clave | Solo desde la variable `GEMINI_CLAVE_CALIBRACION_007` de la consola de ejecución, borrada del entorno tras leerla. Viaja solo en `x-goog-api-key`. Nunca en archivos, salidas ni errores. |
| Red | Host y ruta fijos, `redirect:'error'` y plazo de 10 s. Pausa mínima de 6,1 s entre solicitudes: como máximo 10 por minuto, por debajo de las 15 RPM del proyecto. 90 solicitudes tardan unos 9 minutos. |
| Registro | Solo `totalTokens` por medición. No guarda cuerpos ni cabeceras de respuesta. Archivos nuevos en `tecnologia/.local/evidencia/007/calibracion-tokens/`, sin sobrescribir. |
| Resultado | Propuesta **provisional** `CalibracionVocabulario007` ligada al modelo y a la huella. No se carga en el adaptador hasta el contraste con interacciones. |

**Orden de las mediciones:**

1. M01: instrucciones.
2. M02: esqueleto.
3. M03: lista completa.
4. E001–E085: etiquetas.
5. M04: solicitud sin esquema.
6. M05: solicitud con esquema.

Si M04 o M05 fallan porque `generateContentRequest` no se admite, la base y las etiquetas ya estarán medidas.

**Plan sin red ya generado:** `tecnologia/.local/evidencia/007/calibracion-tokens/plan-2026-12-10T21-46-28-112Z.json`, con 90 solicitudes.

**Mutaciones introducidas para comprobar las pruebas: 4 de 4 detectadas.**

- Aceptar una calibración de otro modelo.
- Admitir `gemini-3.1-flash-lite`.
- Subir el tope a 91.
- Copiar el cuerpo de error.

## 5. Para ejecutar la fase 1 (lo hace el PO; ninguna interacción real)

1. En AI Studio, proyecto correcto:
   - comprobar que **no hay facturación vinculada**;
   - comprobar que `gemini-3.5-flash-lite` aparece en <https://aistudio.google.com/rate-limit>;
   - anotar RPM, TPM y RPD en [cuotas.md](cuotas.md).
2. Crear una clave **restringida a la Generative Language API**, solo para esta medición. Revocarla al terminar si no se usará después.
   - En AI Studio → «API keys»: la clave debe figurar bajo `Default Gemini Project`.
   - En Google Cloud Console → «APIs y servicios» → «Credenciales» → la clave → «Restricciones de API»: solo «Generative Language API».
   - Claude no puede comprobar ninguna de las dos cosas sin la consola. La primera solicitud de la herramienta solo demuestra que la clave sirve para esa API.
3. En una consola PowerShell nueva, desde `tecnologia/backend`. El valor no se escribe en ningún archivo:
   ```powershell
   $s = Read-Host -AsSecureString 'Clave'
   $env:GEMINI_CLAVE_CALIBRACION_007 = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)); Remove-Variable s
   $env:CONFIRMO_SIN_FACTURACION_007 = 'si'
   ..\.local\toolchain\node_modules\node\bin\node.exe node_modules\tsx\dist\cli.mjs scripts\calibrar-tokens-007.ts ejecutar
   Remove-Item Env:GEMINI_CLAVE_CALIBRACION_007, Env:CONFIRMO_SIN_FACTURACION_007
   ```
4. Compartir los archivos `ejecucion-*.json` y `propuesta-*.json`, que contienen solo números.

## 7. Resultados de la fase 1 (T061)

Archivos en `tecnologia/.local/evidencia/007/calibracion-tokens/`, analizados el 2026-12-11 sin nuevas llamadas. Solo contienen números de tokens: ni la clave, ni cuerpos, ni cabeceras.

### 7.1 Ejecuciones

| Ejecución | Hora local del archivo | Solicitudes | Resultados válidos | Final |
| --- | --- | --- | --- | --- |
| `ejecucion-2026-12-10T22-50-31-542Z.json` | 16:50–17:01 | 90 | **90** | Sin fallos. Generó `propuesta-2026-12-10T22-50-31-542Z.json` |
| `ejecucion-2026-12-10T23-01-24-424Z.json` | 17:01–17:10 | 73 | 72 | Detenida en E070 por `transporte` |
| **Total** | | **163** | **162** | |

- **Validez.** Las 72 mediciones de la segunda ejecución coinciden **exactamente** con las de la primera: el conteo es estable y reproducible.
- **Causa de E070.** No se puede determinar con exactitud: la herramienta no registra detalles de error, por diseño. «Transporte» significa que no hubo respuesta HTTP: red, DNS o TLS, plazo de 10 s o redirección rechazada.
  - No fue un error del proveedor: un 400, 403 o 429 se habría registrado como `http-NNN`.
  - No fue la solicitud: la misma medición E070 dio 11 tokens en la primera ejecución.
  - Fue un fallo transitorio de conexión.

### 7.2 Desviación: 73 solicitudes por encima del máximo autorizado

- **Hecho.** La autorización era de hasta 90 solicitudes. Se enviaron 163: la segunda ejecución empezó en el mismo minuto en que terminó la primera, con la herramienta relanzada en la consola del PO.
- **Impacto.**
  - Coste US$0: `countTokens` no se factura ni consume cuota de inferencia, según la página de facturación, y el proyecto está en el nivel gratuito sin facturación.
  - Solo se enviaron datos ficticios.
  - No hubo interacciones de generación.
- **Corrección (2026-12-11).** La herramienta ya no repite una calibración completa con la misma configuración ni admite ejecuciones simultáneas (§8).
- No se borró ninguna evidencia.

### 7.3 Tokens medidos (primera ejecución)

| Parte | Real (`countTokens`) | Estimación (~4 c/token) | Diferencia | Cota por bytes |
| --- | --- | --- | --- | --- |
| Instrucciones (M01) | 116 | 125 | −7 % | 655 |
| Esqueleto del esquema (M02) | 110 | 108 | +2 % | 433 |
| Lista de 85 nombres como texto (M03) | 941 | 941 | 0 % | 4 633 |
| Suma de las 85 etiquetas por separado | 939 (de 5 a 22 por etiqueta) | — | — | — |
| Solicitud con texto, sin esquema (M04) | 135 | — | — | — |
| La misma con `responseJsonSchema` (M05) | **135** | — | — | — |

- **Efecto del esquema: 0.** `countTokens` no contabilizó el esquema de salida, o no lo admitió. Su coste real solo puede medirse con `usage.total_input_tokens` de una interacción.
- **¿Bastan 2 048 tokens?**
  - Si el esquema cuenta como su texto, la solicitud real sería de unos 1 186 tokens con el texto más largo del corpus (116 + 110 + 941 + ~19) y de unos 1 292 con 500 caracteres.
  - El margen es de 750 tokens o más. **Es una estimación, no una acreditación.**

### 7.4 Propuesta provisional (conservada, **no activada** en el adaptador)

- `modelo`: `gemini-3.5-flash-lite`.
- `huellaBase`: `439c6303…5800`, que coincide con las instrucciones y el esquema vigentes.
- `tokensBase`: 319, es decir, (116 + 110 + 64) × 1,10.
- Las 85 etiquetas están medidas.
- `margenPorEntrada`: 2.

**Comprobación local con el adaptador, sin red:**

| Texto | Cota calibrada | Selección |
| --- | --- | --- |
| 30 casos D-705 | de 1 473 a 1 538 | Catálogo completo |
| 500 caracteres ASCII | 1 929 | Catálogo completo |
| 500 caracteres con palabras y espacios | 2 095 | Progresiva: 73 etiquetas |
| 500 «ñ», emoji o espacios | 2 429 | Progresiva: 51 etiquetas |

La parte del texto sigue acotada por bytes, de forma demostrable. Con un texto extremo se reduce la lista en lugar de rechazar la búsqueda.

## 8. Protección contra repeticiones y ejecuciones simultáneas (2026-12-11)

Código: `tecnologia/backend/scripts/proteccion-calibracion-007.ts`, conectado en `calibrar-tokens-007.ts`. Pruebas en `test/unit/asistente-ia/proteccion-calibracion.spec.ts`.

- **Huella de configuración.** SHA-256 de modelo, ruta, revisión, tope, ritmo y plan completo (instrucciones, esquema, catálogo y texto). Las ejecuciones nuevas la guardan como `huellaConfiguracion`.
- **Sin repetición.** Si existe una ejecución completa equivalente, la herramienta se niega **antes de leer la clave**.
  - Las ejecuciones anteriores a la protección se reconocen por sus mediciones y por la huella base de su propuesta.
  - Repetir exige `AUTORIZO_REPETIR_CALIBRACION_007=<huella completa>`, que la negativa muestra. Ningún otro valor sirve.
  - Huella vigente: `cd3d4dbd4e44fc43f8957a20833be129c76865a03d8a9a1cdae619d3049efc13`.
- **Sin simultaneidad.** El archivo `ejecucion-en-curso.lock` se crea en modo exclusivo y la ejecución lo retira al terminar, aunque falle. Si queda huérfano, nunca se retira solo.
- **Cierre seguro.** Una evidencia ilegible bloquea la ejecución.
- **Verificación.**
  - Ejecutada `calibrar-tokens-007.ts ejecutar` sin clave ni red el 2026-12-11: se negó y nombró `ejecucion-2026-12-10T22-50-31-542Z.json`. No dejó bloqueo ni modificó evidencias.
  - Unidad: 26 pruebas nuevas.
  - Mutaciones detectadas: 4 de 4 (bloqueo no exclusivo, ignorar ejecuciones anteriores, aceptar cualquier autorización, contar ejecuciones con fallo).

## 9. Contraste con interacciones reales (autorizado el 2026-12-11: máximo 5)

Herramienta: `tecnologia/backend/scripts/contrastar-interacciones-007.ts`, con el núcleo en `contraste-interacciones-007.ts`.

- Usa el adaptador real y el mismo cuerpo que producción, sin `Api-Revision`.
- Pausa de 6,1 s entre interacciones.
- Se detiene ante el primer error.
- Marca de inicio antes del primer envío.
- Cupo total de 5 entre ejecuciones.

### 9.1 Primera ejecución: detenida en C1 con HTTP 400

Evidencia: `tecnologia/.local/evidencia/007/contraste-interacciones/contraste-2026-12-11T16-27-12-621Z.json` y su marca de inicio.

- **Resultado.** 1 interacción enviada: C1, catálogo completo (85 etiquetas), cota calibrada de 1 538.
  - **HTTP 400**, sin estado de interacción ni consumo.
  - El cuerpo de la respuesta no se registró, porque la versión inicial de la herramienta no guardaba mensajes del proveedor.
  - Quedan **4** interacciones del cupo.
- **Causa: no determinable con la evidencia existente.** La revisión de la documentación oficial (2026-12-11) no demuestra ninguna incompatibilidad:
  - Todos los campos del cuerpo figuran en la referencia de `v1`: `model`, `system_instruction` (cadena), `input` (cadena), `response_format`, `generation_config.max_output_tokens`, `generation_config.thinking_level` («minimal»), `store`, `background` y `stream`.
  - `gemini-3.5-flash-lite` figura en `model`.
  - `store:false` solo es incompatible con `background:true` y `previous_interaction_id`.
  - Las palabras clave del esquema (`enum`, `required`, `additionalProperties`, `minItems`, `maxItems`) figuran como admitidas. Las no aplicadas se ignoran en lugar de producir un error.
- **Hipótesis, sin confirmar:**
  1. **Forma de `response_format` en `v1`.** La forma `{type:"text", mime_type, schema}` solo aparece en ejemplos de `v1beta`. La referencia de `v1` no detalla sus subcampos. Un subcampo desconocido produce `parameter_unknown` (400).
  2. **Lista cerrada de 85 valores.** La documentación no indica límites de tamaño ni de caracteres para `enum`.
  3. **Clave.** La página de solución de problemas dice que los errores de cliente como 400 pueden indicar claves inválidas; la de errores asigna 401 a las claves inválidas, así que las dos páginas se contradicen.
     - Desde el 28 de mayo de 2026 las claves nuevas son «auth keys».
     - «The Gemini API rejects requests from unrestricted standard keys».
     - La clave cargada medía 53 caracteres; el ejemplo de Google mide 39.
     - Si es la misma clave que funcionó con `countTokens` el 2026-12-10, esta hipótesis pierde peso.
- **Información que falta:** `error.code` y `error.message` de la respuesta 400. Según la documentación, nombran el campo rechazado.

### 9.2 Correcciones (2026-12-11, sin llamadas)

- **Diagnóstico saneado.** Para respuestas distintas de 200, la herramienta registra `error.code`, `error.status`, los `reason` de `details` y `error.message`.
  - El mensaje se recorta a 500 caracteres.
  - Se sustituye la clave y cualquier cadena con forma de clave (`AIza…`, `AQ.…`) por `[CLAVE]`.
  - Se eliminan los caracteres de control.
  - El adaptador de producción **no cambia**: sigue sin registrar mensajes del proveedor.
- **Cupo total de 5.** Se suman las interacciones de todas las ejecuciones. Una marca sin resultado cuenta las 5.
  - Continuar con las 4 restantes exigía `AUTORIZO_CONTINUAR_CONTRASTE_007=696687586091f9cc0b64427382ba2a9929df741b82f71c9a405b182f9b1bd3a9`. Esa huella **queda sustituida** por el cambio de esquema de §9.3.
  - Solo se ejecutan los 4 primeros casos (C1–C4) y se detiene en el primer error.
- **Validación previa.** El formato de la clave se valida antes de la marca de inicio.
- **No se ha eliminado** ninguna marca ni bloqueo de seguridad.
- **Pruebas.** Unidad 007 188/188, con 20 de la herramienta de contraste. Contrato del adaptador 30/30. `tsc` y `eslint` sin errores.
- **Comprobación de la herramienta real** sin clave: se negó a continuar y mostró que se consumió 1 de las 5.

### 9.3 Diagnóstico de `maxItems` y una sola interacción adicional (T064, 2026-12-11, sin llamadas)

El PO informó de una incidencia de Google Developers: `maxItems` en `v1/interactions` con 3.5 Flash-Lite produce HTTP 400 y Google la reprodujo. **No se pudo localizar públicamente.** Hay reportes análogos en otros modelos: [500 con `maxItems` grande](https://discuss.ai.google.dev/t/500-internal-error-when-using-structured-output-with-large-maxitems/87466), [INVALID_ARGUMENT con `maxItems`](https://www.googlecloudcommunity.com/gc/AI-ML/INVALID-ARGUMENT-returned-when-using-maxItems-in-response-schema/m-p/824921) y [`maxItems` en gemini-1.5-flash](https://discuss.ai.google.dev/t/gemini-gemini-1-5-flash-latest-doesnt-work-when-setting-maxitems-in-json-schema-output/44464).

- **Inspección del esquema.** La única restricción de cardinalidad era `sugerencias: {minItems: 1, maxItems: 3}`. No hay `minLength`, `maxLength`, `pattern`, `format` ni rangos numéricos. El `enum` de hasta 85 valores se mantiene, porque es la lista cerrada que exige el diseño.
- **`response_format` y `generation_config`.** Sin cambios: ningún campo es incompatible de forma demostrable con la documentación (§9.1). La forma de `response_format` sigue siendo la hipótesis 1.
- **Corrección.** `esquemaSalida007` ya no envía `minItems` ni `maxItems`.
  - **La validación del backend no cambia.** `validarSalidaInterprete` sigue rechazando 0 o más de 3 sugerencias, y la prueba de contrato lo comprueba con 0, 1, 3 y 4.
- **Efecto sobre la calibración.** Cambia el esqueleto y, con él, la huella base: `439c63031edf…` (T061) pasa a ser la de `partesFijas007()` vigente.
  - `calibracionVigente007` reutiliza la medición de T061 **solo** si se demuestra que el esqueleto vigente es exactamente el de T061 sin `"minItems":1,"maxItems":3`. Lo comprueba reconstruyendo el esqueleto anterior y comparando su huella con `439c…`.
  - La cota es **provisional y conservadora**: el esquema enviado es más corto que el medido. La propia interacción comprueba después que el uso real no supera la cota.
  - Cualquier otro cambio exige una calibración nueva autorizada.
- **La protección de T062 se mantiene.** El cambio de huella ya no hace «equivalente» la ejecución del 2026-12-10. Por eso se añadió `calibracionPrevia007`, que bloquea `countTokens` si existe **cualquier** ejecución previa del mismo modelo con resultados, salvo `AUTORIZO_REPETIR_CALIBRACION_007=<huella>`.
- **Modo `diagnostico-c1`.** Ejecuta solo C1, con un tope de `min(restantes, 1)` interacciones, dentro del cupo acumulado de 5 (consumida 1, quedan 4).
  - Tiene su propia huella, distinta de la del plan completo: autorizar el diagnóstico no autoriza C2–C5.
  - Si el resultado es un 400, se guarda solo el error saneado (§9.2) y la herramienta se detiene.
  - La marca de inicio registra el modo.
- **Pruebas (simuladas, sin red ni clave):**

  | Grupo | Resultado |
  |---|---|
  | Unidad `asistente-ia` | 197/197, incluidos contraste 27 y protección 28 |
  | Contrato `asistente-ia` | 74/74, incluido el adaptador 33/33 |
  | Integración 007, PostgreSQL desechable | 104/104 |
  | Arquitectura | 48/48 |

  `tsc` y `eslint` sin errores.
- **Huellas** (`contrastar-interacciones-007.ts plan`):
  - diagnóstico C1: `050de7e4b260344e1e3b7f156aeee5890ad4838c18ed2792a77dbdadb146dede`
  - plan completo: `9ad9a41711985ca636eedf75a0466d1425436ce1938c112c57cbb557bd9829ae`, **no autorizado**.
- **Evidencias anteriores conservadas:** las 4 de calibración y las 2 de contraste.

### 9.4 Diagnóstico C1: HTTP 200 (ejecutado por el PO el 2026-12-11; analizado sin llamadas)

Evidencia: `tecnologia/.local/evidencia/007/contraste-interacciones/contraste-2026-12-11T16-55-54-455Z.json` y su marca de inicio, con `modo: diagnostico-c1`. Se conservan junto a las del HTTP 400 de §9.1.

**Resultado exacto**

| Campo | Valor |
|---|---|
| Huella | `050de7e4b260344e1e3b7f156aeee5890ad4838c18ed2792a77dbdadb146dede` |
| `Api-Revision` enviada | no |
| Estado HTTP | 200 |
| Estado de la interacción | `completed` |
| Etiquetas enviadas | 85 (catálogo completo) |
| `total_input_tokens` | 136 |
| `total_output_tokens` | 64 |
| `total_thought_tokens` | 0 |
| `total_cached_tokens` | 0 |
| `total_tool_use_tokens` | 0 |
| `total_tokens` | 200 |
| Cota calibrada | 1 538 (margen −1 402) |

Salida validada: `PROPUESTA` con una sugerencia de especialidad, «Coberturas de techo (calamina, teja, policarbonato)», cuya categoría padre es «Techos, coberturas e impermeabilización».

**Cupo:** 2 de 5 consumidas (el 400 y este diagnóstico). Quedan **3**, que **no están autorizadas**.

**1. La lista de 85 se envió y la respuesta es válida.** La evidencia no guarda el cuerpo de la petición, por diseño, así que la comprobación se hizo reconstruyéndolo sin red:

- Se usaron el mismo código, sin cambios desde la ejecución, el mismo corpus, la misma calibración derivada y un transporte simulado que solo captura la petición.
- La huella reconstruida coincide con la de la evidencia.
- En `response_format.schema.properties.sugerencias.items.properties.nombre.enum` hay 85 valores, exactamente las 85 clasificaciones del catálogo y ningún valor ajeno. Los otros enumerados son `estado` (3 valores) y `filtro` (2 valores).
- Ninguna etiqueta aparece en `system_instruction` ni en `input`: la lista solo viaja en el esquema.
- El esquema ocupa 4 250 bytes y no contiene `minItems` ni `maxItems`.
- La salida pertenece al catálogo, su padre coincide y está en el `enum`. Esta comprobación se hizo durante el análisis.
  - **Corrección (2026-12-11):** una versión anterior de este apartado decía que la herramienta solo registraba la salida después de `validarSalidaInterprete`. No era así: la registraba tal como la devolvía el adaptador.
  - Desde T065, la herramienta valida cada salida antes de registrarla (§9.5).
- Es **una** muestra: no demuestra que el `enum` se aplique siempre, y el backend sigue validando cada salida.

**2. Por qué 136 y no ~1 500.** Los 941 tokens (M03) medían la lista **como texto**, pero la lista no forma parte del texto de la solicitud: solo está en el esquema.

- La solicitud `countTokens` M04 midió las mismas instrucciones y el mismo texto (D705-09, el más largo del corpus) sin esquema: 135. La interacción informa 136. La diferencia de 1 token no se puede atribuir con la evidencia disponible.
- Por tanto, **`total_input_tokens` incluyó las instrucciones y el texto, pero no el esquema**. Coincide con M05 = M04: `countTokens` tampoco cuenta el esquema.

**3. El esquema y el límite de entrada.**

- La documentación del Gemini API no dice si `total_input_tokens` incluye el esquema, ni si el esquema se factura.
- La de Vertex AI ([salida estructurada](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/control-generated-output)) dice: «The size of your response schema counts towards the input token limit.»
- Es decir: Google procesa el esquema, que cuenta para el límite de contexto del modelo, pero en esta muestra no lo informó en el uso. La facturación del esquema queda **sin determinar**. Comprobarla exigiría facturación activa, que no está autorizada.

**Consecuencias para D-704a.** No se cambia nada.

- **Cota local de 2 048.** Se mantiene contando el esquema, una estimación prudente que cubre el caso en que el esquema sí cuente. C1 da 1 538 ≤ 2 048.
- **Control posterior del adaptador** (`usage.total_input_tokens` > 2 048 → rechazo). Como el uso informado excluye el esquema, este control solo vigila instrucciones y texto. Es una defensa secundaria; la principal es la cota previa al envío.
- **Reserva por intento.** Sigue en 1 254 400 nanodólares y es un tope superior. Coste de C1 a precio de lista: 136 × 300 + 64 × 2 500 = 200 800 nanodólares (US$0,0002), un 16 % de la reserva. En el nivel gratuito, US$0.
- **TPM.** No consta si el esquema cuenta para el TPM. Con el peor caso, 10/min × 2 048 = 20 480, muy por debajo de 250 000.

**4. Causa probable del primer HTTP 400.**

- Entre las dos ejecuciones, la única diferencia del cuerpo fue `"minItems":1,"maxItems":3`. Lo demuestra la huella: el esqueleto vigente es el de T061 sin esos dos campos (§9.3). Según el PO, la clave era la misma.
- La documentación de Vertex AI lo respalda: «A complex schema can result in an `InvalidArgument: 400` error», y cita como causa «long array length limits, enums with many values».
- **Probable, no demostrada:** el mensaje del primer 400 no se registró.

### 9.5 Modo `contraste-c3-c2` (T065: preparado el 2026-12-11; **ejecución no autorizada**)

Preparado con la autorización del PO del 2026-12-11, que no incluye ninguna llamada real.

**Casos, en este orden**

| Caso | Texto | Etiquetas | Cota |
|---|---|---|---|
| C3 | Ficticio, 486 caracteres | 73 (selección progresiva) | 1 941 |
| C2 | D705-09 | Solo las 14 categorías | 584 |

- C3 recibe 73 etiquetas porque el catálogo completo no cabe en 2 048 con ese texto.
- C2 usa el mismo texto que C1, para comparar consumos. Al terminar, la herramienta muestra C2 − C1 tomando la referencia de C1 (136) de su evidencia.

**Controles**

- **Cupo.** Gasta como máximo 2 interacciones y conserva 1 de reserva: tope = min(2, restantes − 1). Con 3 restantes gasta 2; con menos de 2 se niega.
- **Huella propia:** `2acfa9521b2456a00dca6eed088f23338ce5c6c28241bc6d435d75fa17b37d75`.
- **Sin repeticiones.** Se niega si ya existe evidencia con la misma huella, aunque se presente la autorización. Por eso `diagnostico-c1` ya no puede repetirse.
- **Sin ejecuciones simultáneas.** Usa el bloqueo existente.
- **Sin reintentos.**
- **Marca de inicio antes del primer envío.** Si el proceso se interrumpe sin resultado, la marca cuenta como las 5 consumidas, incluida la reserva. Es un cierre seguro.
- **Validación de cada salida antes de registrarla:**
  - con el contrato estricto (`validarSalidaInterprete`);
  - con el catálogo vigente, mediante `ResolverClasificacionesAsistidas`, el resolutor de la aplicación;
  - con la lista cerrada **efectivamente enviada**. En C2, una subcategoría del catálogo se rechaza porque no estaba en la lista.
- **Catálogo de referencia.** Es `catalogo-construccion-ayacucho` 0.1.0, aprobado provisionalmente, con las 85 clasificaciones de las ondas 1 a 3. Su carga en la base de datos **no está autorizada**, así que no se consulta ninguna base real.
- **Parada ante cualquier error.** La herramienta se detiene ante cualquier fallo en C3 y no envía C2: HTTP distinto de 200, interacción no `completed`, plazo, uso no informado, uso mayor que la cota, salida que incumple el contrato, o clasificación fuera del catálogo o de la lista.
- **Clave.** Solo se lee de una variable temporal de la consola. Se borra de `process.env` al leerla y nunca se registra.

**Pruebas (simuladas, sin red)**

- `contraste-interacciones.spec.ts` 42/42. Comprueban:
  - el orden C3 → C2;
  - el tope con la reserva;
  - 2 envíos exactos;
  - las 14 categorías enviadas en C2;
  - la independencia: cada caso, ejecutado solo, produce un cuerpo idéntico al que produce dentro del modo, sin `previous_interaction_id`;
  - que 6 tipos de fallo en C3 impiden C2;
  - el rechazo de una subcategoría en C2;
  - la negativa a repetir;
  - con la evidencia real: quedan 3, el modo puede gastar 2 y la referencia de C1 es 136;
  - con la calibración real: cotas de 1 941 y 584.
- 2/2 mutaciones detectadas: sin reserva y sin parada por salida inválida.
- Unidad `asistente-ia` 212/212, contrato 74/74 (con PostgreSQL desechable), arquitectura 48/48. `tsc` y `eslint` sin errores.

### 9.6 Resultados de C3 y C2 (ejecutados por el PO el 2026-12-11, autorizados; analizados sin llamadas)

Evidencia: `tecnologia/.local/evidencia/007/contraste-interacciones/contraste-2026-12-11T21-21-13-216Z.json` y su marca de inicio (`modo: contraste-c3-c2`, `tope: 2`). Huella: `2acfa9521b2456a00dca6eed088f23338ce5c6c28241bc6d435d75fa17b37d75`. No se envió `Api-Revision`.

**Resultados exactos**

| Caso | HTTP | Estado | Etiquetas enviadas | Entrada informada | Cota | Margen | Salida | Pensamiento | Total |
|---|---|---|---|---|---|---|---|---|---|
| C3 | 200 | `completed` | 73 (selección progresiva) | 226 | 1 941 | −1 715 | 128 | 0 | 354 |
| C2 | 200 | `completed` | 14 (solo categorías) | 136 | 584 | −448 | 57 | 0 | 193 |

En ambos casos, `total_cached_tokens` y `total_tool_use_tokens` valen 0.

**Salidas, validadas por la herramienta antes de registrarlas** (contrato estricto, catálogo de referencia y lista enviada):

- **C3 · `PROPUESTA`, 3/3 válidas.** Las tres son subcategorías con el padre correcto y estaban en la lista enviada:
  - «Coberturas de techo (calamina, teja, policarbonato)»;
  - «Impermeabilización y control de humedad»;
  - «Supervisión e inspección de obra», coherente con «que revise todo y me diga qué conviene hacer primero».
- **C2 · `PROPUESTA`, 1/1 válida.** «Techos, coberturas e impermeabilización» es una categoría y estaba entre las 14 enviadas.

**Comparación con C1.** C2 − C1 = 136 − 136 = **0 tokens**, con el mismo texto y las mismas instrucciones. C1 enviaba 85 etiquetas en el `enum` y C2, 14. Con 3 muestras (C1, C3 y C2) queda confirmado que `total_input_tokens` **no incluye el esquema de salida**.

**Contraste de la cota (paso d de [decision-i4.md](decision-i4.md) §5).** La cota supera el uso informado en las 3 interacciones completadas:

| Caso | Cota | Uso informado |
|---|---|---|
| C1 | 1 538 | 136 |
| C3, entrada máxima del contraste | 1 941 | 226 |
| C2 | 584 | 136 |

- La cota sigue contando el esquema. Es una estimación prudente: Vertex AI documenta que el esquema cuenta para el límite de entrada, y su facturación no está determinada.
- Con la calibración derivada, la prueba local confirma que `cotaAcreditada` es `true` para el catálogo vigente completo y para las 14 categorías, y `false` sin calibración.

**Consumo a precio de lista** (US$0 en el nivel gratuito sin facturación):

| Caso | Cálculo | Nanodólares |
|---|---|---|
| C3 | 226 × 300 + 128 × 2 500 | 387 800 |
| C2 | 136 × 300 + 57 × 2 500 | 183 300 |

Los dos quedan por debajo de la reserva de 1 254 400 por intento.

**Cupo.** 4 de 5 consumidas: el HTTP 400, el diagnóstico C1 y C3 + C2. **Queda 1, reservada.** No se puede usar sin una autorización nueva, y la herramienta ya se niega a repetir C1 o C3 + C2 y a tocar la reserva.

**Observación O-1 (calidad, no seguridad).** C2 devolvió una **categoría** con `filtro: "especialidad"`.

- **Por qué la aplicación la acepta.** El esquema no liga `filtro` al nivel de la clasificación, y la aplicación tampoco lo hace.
- **Efecto en la búsqueda:**
  - `especialidad` busca prestadores que declararon exactamente esa clasificación (`pr.especialidades @> ARRAY[id]`);
  - `categoria` incluye también sus subcategorías (`s.categoria_id = id OR c.categoria_padre_id = id`).
  - Por tanto, esta combinación es válida y segura, pero puede dar menos resultados de los esperados.
- **Qué no está afectado.** No altera la cota ni la custodia, y la confirmación del cliente se mantiene.
- **Resuelta (T066, 2026-12-11).** El PO eligió la opción (a): una categoría principal sugerida con `especialidad` se aplica como `categoria`. Una subcategoría conserva su filtro. Solo cambia el tipo de criterio, nunca el catálogo; detalle y pruebas en `tasks.md` T066.

## 10. Siguiente paso

- **No queda ninguna interacción de contraste pendiente.** La única restante es la reserva.
- **Cerradas con esta evidencia:**
  - T047: cota contrastada y acreditada;
  - T065: modo preparado, ejecutado y registrado.
- **T049 sigue abierta.** Ya están cerradas T044, T045, T046, T047 y T048, pero falta resolver **I-5** (condiciones de uso y audiencia, T054). El dictamen no se emite como favorable de forma automática.
