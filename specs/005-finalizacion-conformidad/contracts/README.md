# Contratos — 005 Finalización y conformidad

[openapi.json](openapi.json) define **6 operaciones nuevas** bajo `/api/v1` (5 mutaciones y 1 lectura). Con las 65 de 001 a 004 forman **71**. Es aditivo: reutiliza `IdempotencyKey`, `Origin` y `bearerAuth` idénticos a los anteriores y no cambia ninguna ruta existente. El espejo ejecutable irá a `tecnologia/backend/contracts/finalizacion.openapi.json` al implementar, con prueba de igualdad.

## Operaciones

| Método y ruta | `operationId` | Quién | Descripción |
|---|---|---|---|
| `POST /contrataciones/{id}/cierre` | `solicitarCierre005` | Prestador | `CONFIRMADA → CIERRE_SOLICITADO`. Cuerpo `{ version }` (de la contratación). 200 con `{ contratacionId, estado, version, actualizadaEn }`. |
| `POST /contrataciones/{id}/observaciones` | `registrarObservacion005` | Cliente | Cuerpo `{ texto }`. 201 con la observación `ABIERTA`. Límite: 10 `ABIERTA` a la vez; sin límite del total. |
| `GET /contrataciones/{id}/observaciones` | `consultarSeguimiento005` | Participante | Estado, rol, acciones permitidas, resumen y observaciones por número (`pagina`, `tamano` hasta 50). |
| `POST /contrataciones/{id}/observaciones/{obsId}/respuesta` | `atenderObservacion005` | Prestador | Cuerpo `{ version, texto }` (versión de la observación). `ABIERTA → ATENDIDA`. |
| `POST /contrataciones/{id}/observaciones/{obsId}/resolucion` | `resolverObservacion005` | Cliente | Cuerpo `{ version }`. `ATENDIDA → RESUELTA` (resolución `CLIENTE`). |
| `POST /contrataciones/{id}/conformidad` | `darConformidad005` | Cliente | Cuerpo `{ version }`. `CIERRE_SOLICITADO → FINALIZADA` y solicitud `COMPLETADA`, atómico. |

Las rutas respetan los nombres de `api-rest.md` (`finalizacion` se materializa como `cierre`, `observaciones` y `conformidad`); el cambio de nombre de `finalizacion` a `cierre` se documenta al actualizar ese archivo.

## Reglas comunes

- Las cinco mutaciones exigen `Origin` e `Idempotency-Key` y devuelven `Cache-Control: no-store`; la lectura también.
- Recurso ajeno o inexistente: **404** `RECURSO_NO_DISPONIBLE`, sin distinguir. Papel equivocado de un participante: **403**.
- Errores `{ codigo, mensaje, detalles }`. Códigos nuevos: 409 `ESTADO_INCOMPATIBLE`, `OBSERVACIONES_ABIERTAS`, `OBSERVACION_NO_ABIERTA`, `OBSERVACION_NO_ATENDIDA`; 422 `LIMITE_DE_OBSERVACIONES` (motivo en `detalles`: `ABIERTAS`). Se reutilizan `VERSION_DESACTUALIZADA`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `CONFLICTO_CONCURRENTE`.
- Las respuestas no incluyen correos, teléfonos ni identificadores de cuenta; solo el rol y los textos de las observaciones, que son privados entre los dos participantes.
- Las fechas son instantes UTC (ISO 8601).

## Cambios aditivos en contratos anteriores (D4)

1. `specs/004-contratacion/contracts/openapi.json`: la enumeración `C004Estado` admite `CIERRE_SOLICITADO` y `FINALIZADA`; su descripción deja de decir que la 004 solo produce cinco estados. El filtro `estado` de `GET /contrataciones` los admite. Sin rutas nuevas.
2. `specs/003-solicitudes-y-cotizaciones/contracts/openapi.json`: las enumeraciones de estado de solicitud admiten `COMPLETADA` (lecturas y filtros) y se actualiza su descripción.
3. `tecnologia/backend/contracts/…`: espejos actualizados con prueba de igualdad. Las pruebas que fijaban 65 operaciones pasan a 71 (`arranque-completo`, `composicion-contratos`).
