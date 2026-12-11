# T045 · Revisión de Interactions API y modelo candidato

**Fecha de consulta** · 2026-12-10 · **Estado** · PARCIAL: comprobación documental hecha; falta confirmar la disponibilidad en el proyecto del PO.

Fuentes oficiales consultadas el 2026-12-10. Ninguna página indica fecha de última actualización, salvo las indicadas.

- [Crear interacción, revisión `v1`](https://aistudio.google.com/api-reference/interactions-api/create-interaction?api-version=v1)
- [Interactions API](https://aistudio.google.com/docs/interactions-overview)
- [Pensamiento](https://aistudio.google.com/docs/thinking)
- [Salida estructurada](https://aistudio.google.com/docs/structured-output)
- [Modelo](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite)
- [Retiradas](https://aistudio.google.com/docs/deprecations)

## Modelo elegido: `gemini-3.5-flash-lite` (decisión del PO, 2026-12-10)

Fuentes consultadas el 2026-12-10: [modelo](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite), [retiradas](https://aistudio.google.com/docs/deprecations), [pensamiento](https://aistudio.google.com/docs/thinking) y [crear interacción v1](https://aistudio.google.com/api-reference/interactions-api/create-interaction?api-version=v1).

| Dato | Valor publicado | Efecto en la 007 |
| --- | --- | --- |
| Identificador | `gemini-3.5-flash-lite`, «Stable» | Único modelo admitido por el adaptador. `gemini-3.1-flash-lite` se rechaza. |
| Publicación y retiro | 21 de julio de 2026; «No shutdown date announced» | Sin plazo de retiro conocido. |
| Interactions `v1` | Figura entre los valores admitidos de `model` | Compatible en la documentación. **Falta confirmar en el proyecto.** |
| Salida estructurada | «Supported» en la página del modelo; `response_format` con esquema JSON en `v1` | Compatible. El uso de `enum` se muestra en los ejemplos `v1beta`; en `v1` no consta de forma expresa. Se confirma con la primera interacción autorizada. |
| Pensamiento | Por omisión `minimal`; niveles `minimal`, `low`, `medium` y `high`; no se documenta que se pueda desactivar | El adaptador fija `minimal`. `max_output_tokens` incluye el pensamiento. |
| Límites nominales | 1 048 576 tokens de entrada y 65 536 de salida | Los límites de WasiMaki los fija D-704a. |
| Precio | US$0,30/M de entrada y US$2,50/M de salida, pensamiento incluido; gratuito en el nivel gratuito | Reserva de 1 254 400 nanodólares por intento. |
| `countTokens` | Ejemplo oficial: `POST /v1beta/models/{modelo}:countTokens` con `Api-Revision: 2026-05-20`. Devuelve «el total de tokens de la entrada». No consta que cuente el esquema de salida | Herramienta de calibración (T047); el esquema se contrasta con `usage.total_input_tokens`. |

Cambiar de modelo exige repetir D-705 (R-702). La calibración de tokens queda ligada al modelo: el adaptador rechaza una calibración de otro modelo.

## Modelo anterior (historial)

| Dato | Valor publicado | Efecto en la 007 |
| --- | --- | --- |
| Identificador | `gemini-3.1-flash-lite`, listado como «Stable» | Único modelo admitido por el adaptador (`modelosAdmitidos007`). |
| Publicación | 7 de mayo de 2026 | — |
| Retiro | 7 de mayo de 2027, presentado como «fecha más temprana posible» | Vigente hoy. Quedan unos 5 meses de margen. |
| Sustituto recomendado | `gemini-3.5-flash-lite`, publicado el 21 de julio de 2026, sin fecha de retiro | Cambiar de modelo exige revisar la compatibilidad y repetir D-705 (research R-702). |
| Versión preliminar | `gemini-3.1-flash-lite-preview`, retirada el 25 de mayo de 2026 | No debe usarse. |
| Límites nominales | 1 048 576 tokens de entrada y 65 536 de salida | Son capacidades del modelo. Los límites de WasiMaki los fija D-704. |
| Funciones | Salida estructurada y pensamiento: sí | Necesarias y disponibles. |

**Aviso.** La vigencia del candidato es corta. Antes de T052, el PO debe decidir si se evalúa `gemini-3.1-flash-lite` o directamente su sustituto. Evaluar el sustituto implica repetir esta comprobación.

## Revisión de la API

- **Ruta estable.** `POST https://generativelanguage.googleapis.com/v1/interactions`. La revisión beta usa `/v1beta/interactions`. Según la documentación, Interactions API está disponible de forma general desde junio de 2026.
- **Autenticación.** Cabecera `x-goog-api-key`.
- **Cabecera `Api-Revision`.** Los ejemplos de `v1beta` envían `Api-Revision: 2026-05-20`. En la parte leída de `v1` no aparece como obligatoria. El adaptador no la envía. **Pendiente de confirmar.**
- **Campos que usa el adaptador.** Coinciden con los publicados para `v1`:
  - `model`
  - `system_instruction` (cadena en el nivel superior)
  - `input`
  - `response_format`, con el valor `{type:"text", mime_type:"application/json", schema}`
  - `generation_config.max_output_tokens`
  - `generation_config.thinking_level`
  - `store`, `background` y `stream`
- **Configuración fijada en el adaptador.**
  - `store:false`: no se guarda la interacción. Es incompatible con `background` y con `previous_interaction_id`, y no se usa ninguno de los dos.
  - `background:false`
  - `stream:false`
  - `thinking_level:"minimal"`: es el valor por omisión de este modelo y el más bajo. El razonamiento no puede desactivarse.
  - `max_output_tokens:256`: la documentación confirma que **incluye los tokens de pensamiento**.
- **Respuesta.**
  - El texto llega en `steps[]` de tipo `model_output`, dentro de `content[]` de tipo `text`.
  - `status` puede ser `in_progress`, `requires_action`, `completed`, `failed`, `cancelled`, `incomplete` o `requires_continuation`. Este enumerado proviene de un resumen: la página es muy extensa y no se leyó completa.
  - El consumo se informa en `usage.total_input_tokens`, `total_output_tokens` y `total_thought_tokens`.
  - Si se agota `max_output_tokens`, el estado es `incomplete` y el razonamiento se factura igual.
- **Esquema.**
  - Se admiten `enum`, `required`, `additionalProperties`, `minItems` y `maxItems`; estos dos últimos se aplican.
  - **2026-12-11 (T064):** el esquema enviado ya **no** lleva `minItems` ni `maxItems`. El PO informó de una incidencia de Google sobre `maxItems` en `v1/interactions` con 3.5 Flash-Lite, que no se pudo localizar públicamente; hay reportes análogos en otros modelos. El límite de 1 a 3 sugerencias lo sigue imponiendo `validarSalidaInterprete`. Ver [modelo-y-calibracion.md](modelo-y-calibracion.md) §9.3.
  - `minLength` y `maxLength` se ignoran. La aplicación ya valida la salida con `validarSalidaInterprete`.
- **Incidencia no confirmada.** Un hilo del foro de desarrolladores informa de una respuesta `incomplete` que superó `max_output_tokens`. Es un único reporte, sin confirmación oficial. El adaptador descarta las salidas que no sean `completed` y las que informen más de 256 tokens de salida o de razonamiento. Sin embargo, **la facturación real podría superar la reserva** por intento (1 254 400 nanodólares con `gemini-3.5-flash-lite`), y debe vigilarse en T052.

## Confirmación en el proyecto (2026-12-11, cierre de T045)

Diagnóstico C1, ejecutado por el PO con una interacción autorizada y datos ficticios: `tecnologia/.local/evidencia/007/contraste-interacciones/contraste-2026-12-11T16-55-54-455Z.json`.

- **Disponibilidad.** `POST /v1/interactions` con `gemini-3.5-flash-lite` en `Default Gemini Project` respondió HTTP 200 con el estado `completed`.
- **`Api-Revision` no es necesaria en `v1`.** No se envió.
- **Cuerpo aceptado.** Se aceptaron:
  - `system_instruction` e `input` como cadenas;
  - `response_format{type:"text", mime_type:"application/json", schema}` con `enum` de 85 valores;
  - `generation_config{max_output_tokens:256, thinking_level:"minimal"}`;
  - `store:false`, `background:false` y `stream:false`. La llamada fue síncrona.
- **Razonamiento.** 0 tokens. La salida fue de 64 tokens, dentro del límite combinado de 256. El truncamiento por agotamiento no se observó: lo cubren la prueba de contrato y el descarte local en el adaptador.
- **Incompatibilidad registrada (probable).** El esquema con `minItems`/`maxItems` en `sugerencias` produjo HTTP 400 (§9.1). Sin esos campos, la respuesta fue 200. Ver [modelo-y-calibracion.md](modelo-y-calibracion.md) §9.4.
- **Uso informado.** `total_input_tokens` no incluyó el esquema: 136, frente a 135 de M04 sin esquema. Consecuencias en [cota-tokens.md](cota-tokens.md).
