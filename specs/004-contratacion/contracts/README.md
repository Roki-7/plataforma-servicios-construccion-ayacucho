# Contratos — 004 Contratación

[openapi.json](openapi.json) define **7 operaciones nuevas** bajo `/api/v1`. Con las 58 de 001, 002 y 003 forman **65**. Es aditivo: reutiliza `IdempotencyKey`, `Origin` y `bearerAuth` idénticos a los de las funcionalidades anteriores y no cambia ninguna ruta existente. El espejo ejecutable irá a `tecnologia/backend/contracts/contratacion.openapi.json` y una prueba exigirá que sea idéntico a esta fuente.

## Operaciones

| Método y ruta | `operationId` | Quién | Descripción |
|---|---|---|---|
| `POST /contrataciones/aceptaciones` | `elegirCotizacion004` | Cliente dueño | Elige una cotización. 201 con la contratación `EN_CONFIRMACION`. Cuerpo `{ cotizacionId, versionCotizacion }`. |
| `POST /contrataciones/{id}/confirmacion` | `confirmarContratacion004` | Prestador autor | Confirma antes de la fecha límite. Cuerpo `{ version }`. |
| `POST /contrataciones/{id}/rechazo` | `rechazarSeleccion004` | Prestador autor | Rechaza. Cuerpo `{ version }`. |
| `POST /contrataciones/{id}/retiro` | `retirarSeleccion004` | Cliente dueño | Retira una selección pendiente (`CANCELADA` / `SELECCION_RETIRADA`). Cuerpo `{ version }`. |
| `GET /contrataciones` | `listarContrataciones004` | Participante | Lista propia, con `rol`, `estado`, `pagina` y `tamano` (hasta 50). |
| `GET /contrataciones/{id}` | `obtenerContratacion004` | Participante | Detalle con la instantánea de términos y las acciones permitidas. |
| `GET /contrataciones/{id}/historial` | `historialContratacion004` | Participante | Transiciones en orden cronológico. |

Las rutas y los nombres de `api-rest.md` se respetan donde existían (`aceptaciones`, `confirmacion`, `rechazo`, `historial`). `POST /contrataciones/{id}/retiro` es nueva y distinta de `POST /contrataciones/{id}/cancelaciones` (011), que cancela una contratación confirmada y no existe aquí. `GET /contrataciones/{id}/acuerdo`, `/cambios` y `/cambios/{id}/aceptacion` quedan para la 009.

## Reglas comunes

- Las cuatro mutaciones exigen `Origin` y `Idempotency-Key`, y devuelven `Cache-Control: no-store`.
- Recurso ajeno o inexistente: **404** `RECURSO_NO_DISPONIBLE`, sin distinguir.
- Errores `{ codigo, mensaje, detalles }`. Códigos nuevos: 409 `CONTRATACION_ACTIVA_EXISTENTE`, `SELECCION_NO_PENDIENTE` y `SELECCION_VENCIDA`; 422 `COTIZACION_NO_ACEPTABLE` (con los motivos en `detalles`). Se reutilizan `VERSION_DESACTUALIZADA`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `CONFLICTO_CONCURRENTE`, `COTIZACION_PROPIA` y los de autenticación.
- Las respuestas no incluyen correos, teléfonos, identificadores de cuenta ni texto libre de otras personas.

## Cambios aditivos al contrato de la 003

Se aplican a `specs/003-solicitudes-y-cotizaciones/contracts/openapi.json` y a su espejo, **sin cambiar ninguna operación existente**:

| Esquema | Cambio |
|---|---|
| `C003EstadoSolicitud` | Añade `CONTRATADA`. |
| `C003EstadoCotizacion` | Añade `SELECCIONADA` y `NO_SELECCIONADA`, con la prioridad `RETIRADA > NO_SELECCIONADA > SELECCIONADA > VENCIDA > PENDIENTE_REVISION > VIGENTE`. |
| `C003MotivoNoAceptable` | Añade `SELECCIONADA`, `NO_SELECCIONADA` y `SELECCION_PENDIENTE`. |
| `C003Cotizacion` | Añade `seleccionPendiente` (booleano, requerido). |
| `C003FiltroEstadoSolicitud` | Añade `CONTRATADA`. |
| `C003Error409` | Añade `COTIZACION_BLOQUEADA` (`detalles[].motivo`: `SELECCION_PENDIENTE`, `SELECCIONADA` o `NO_SELECCIONADA`). |

`POST /cotizaciones/{id}/versiones` y `POST /cotizaciones/{id}/retiro` responden 409 `COTIZACION_BLOQUEADA` en los casos del spec (FR-406 y FR-411). `PATCH /solicitudes/{id}`, `POST /solicitudes/{id}/cierre` y el envío de cotizaciones responden 409 `SOLICITUD_NO_ABIERTA` (existente) sobre una solicitud `CONTRATADA`.

## Pruebas del contrato

Contrato de la 004 y espejo idénticos; 65 operaciones sin colisiones; cada ruta literal antes de la parametrizada que podría ocultarla (`/contrataciones/aceptaciones` antes de `/contrataciones/{contratacionId}`); cada operación mutante con `Origin`, `Idempotency-Key` y `x-limite-cuerpo-bytes`; cada respuesta con `Cache-Control: no-store`; la 003 conserva sus 18 operaciones y solo cambia lo anterior.
