# Contratos — 006 Notificaciones

[openapi.json](openapi.json) define **3 operaciones nuevas** bajo `/api/v1` (2 lecturas y 1 mutación). Con las 71 de 001 a 005 forman **74**. Es aditivo: reutiliza `IdempotencyKey`, `Origin` y `bearerAuth` idénticos a los anteriores y no cambia ninguna ruta existente. El espejo ejecutable irá a `tecnologia/backend/contracts/` y una prueba comprobará su igualdad con este archivo y con las rutas reales de la aplicación compuesta.

| Método y ruta | `operationId` | Quién | Descripción |
|---|---|---|---|
| `GET /avisos` | `listarAvisos006` | Cuenta autenticada | Avisos propios, recientes primero, `filtro` (`TODOS`, `NO_LEIDOS`), `limite` 1 a 50 y `cursor`. Respuesta `{ avisos, siguienteCursor }` |
| `GET /avisos/resumen` | `resumirAvisos006` | Cuenta autenticada | `{ noLeidos, requierenRespuesta }` (contador acotado a 1 000 y hasta 20 avisos con plazo) |
| `PATCH /avisos/{avisoId}` | `marcarAvisoLeido006` | Destinatario | Cuerpo `{ "leido": true }`. Idempotente. 200 con el aviso |

## Reglas comunes

- `PATCH` exige `Origin` e `Idempotency-Key`; las tres operaciones devuelven `Cache-Control: no-store`.
- Un aviso ajeno y uno inexistente devuelven el mismo 404 `RECURSO_NO_DISPONIBLE`. No hay 403 por papel: cualquier cuenta autenticada tiene bandeja.
- Los textos (`titulo`, `mensaje`) salen de un catálogo fijo por tipo; ninguna respuesta incluye correos, teléfonos, nombres de la contraparte, precios, descripciones ni textos de observaciones.
- La API **no** expone el estado de entrega por correo: la interfaz nunca afirma que algo se envió.
- `requiereRespuesta.venceEn` aparece solo en `SELECCION_RECIBIDA`, solo para el prestador de esa contratación, y solo mientras la contratación esté `EN_CONFIRMACION` y el plazo abierto.
- Errores: `{ codigo, mensaje, detalles }`, en español; códigos ya usados por la plataforma (`DATOS_INVALIDOS`, `CABECERA_REQUERIDA`, `SESION_NO_VALIDA`, `ORIGEN_NO_ADMITIDO`, `RECURSO_NO_DISPONIBLE`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `CONFLICTO_CONCURRENTE`, `DEPENDENCIA_NO_DISPONIBLE`).

`api-rest.md` ya prevé `GET /avisos` y `PATCH /avisos/{id}`; al implementar se actualiza para añadir `GET /avisos/resumen` y la forma real de las respuestas.
