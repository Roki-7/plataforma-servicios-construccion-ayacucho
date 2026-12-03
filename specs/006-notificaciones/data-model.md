# Modelo de datos — 006 Notificaciones

Una migración aditiva, posterior a `1796000000011` (la última de la 005), en el módulo dueño de la tabla (Notificaciones). No elimina datos ni columnas, no crea tablas y no toca `avisos_pendientes` (001).

| Migración | Módulo | Contenido |
|---|---|---|
| `1796000000012` | Notificaciones | Columnas de lectura y de entrega en `avisos_negocio`, restricciones de coherencia, dos índices parciales y un disparador de protección |

Registro: `composicion/migraciones-003.ts` la añade al final de la lista; el recuento de migraciones pasa de 28 a **29**.

## 1. `avisos_negocio` (ampliación)

Columnas existentes (sin cambios): `id`, `cuenta_destinatario_id`, `tipo`, `solicitud_id`, `version_trabajo`, `clave_logica`, `estado` (heredada, siempre `REGISTRADO`), `creado_en`, `contratacion_id`, `observacion_id`.

| Columna nueva | Tipo | Regla |
|---|---|---|
| `leido_en` | `timestamptz` nulo | Nulo = no leído. Una vez fijado no cambia ni vuelve a nulo |
| `entrega_correo` | `text NOT NULL DEFAULT 'NO_APLICA'` | `NO_APLICA`, `PENDIENTE`, `ENVIANDO`, `ENVIADO`, `FALLIDO`, `OMITIDO`. Las filas existentes quedan `NO_APLICA` (D7) |
| `prioridad` | `smallint NOT NULL DEFAULT 0` | 0 normal; 1 requiere respuesta antes de un vencimiento (`SELECCION_RECIBIDA`) |
| `intentos_entrega` | `smallint NOT NULL DEFAULT 0` | 0 a 8 |
| `proximo_intento_en` | `timestamptz` nulo | Obligatorio con `PENDIENTE` |
| `lease_hasta` | `timestamptz` nulo | Obligatorio con `ENVIANDO`; nulo en los demás |
| `enviado_en` | `timestamptz` nulo | Obligatorio con `ENVIADO`; nulo en los demás |
| `recuperaciones` | `smallint NOT NULL DEFAULT 0` | 0 a 10. Cuántas veces la recuperación automática devolvió el aviso a `PENDIENTE` (tope automático: 3) |
| `motivo_entrega` | `text` nulo | `SMTP_NO_DISPONIBLE`, `ENTREGA_NO_CONFIRMADA`, `SIN_CORREO`, `PLAZO_VENCIDO`. Obligatorio con `FALLIDO` y `OMITIDO`; nulo con `PENDIENTE`/`ENVIANDO` salvo el último fallo transitorio (`SMTP_NO_DISPONIBLE`) |

Ninguna columna guarda una dirección de correo, un asunto ni un cuerpo: el mensaje se compone al enviar a partir del tipo y de la prioridad.

### Restricciones (`CHECK`)

- `avisos_negocio_entrega_dominio`: estados y motivos permitidos; `intentos_entrega BETWEEN 0 AND 8`; `prioridad IN (0,1)`.
- `avisos_negocio_entrega_coherente`:
  - `NO_APLICA`: sin intentos, sin fechas ni motivo.
  - `PENDIENTE`: `proximo_intento_en` no nulo, `lease_hasta` nulo, `enviado_en` nulo.
  - `ENVIANDO`: `lease_hasta` no nulo, `intentos_entrega >= 1`.
  - `ENVIADO`: `enviado_en` no nulo, `lease_hasta` nulo, `motivo_entrega` nulo.
  - `FALLIDO`: `motivo_entrega` no nulo, `lease_hasta` nulo.
  - `OMITIDO`: `motivo_entrega IN ('SIN_CORREO','PLAZO_VENCIDO')`, `lease_hasta` nulo.
- `avisos_negocio_recuperaciones`: `recuperaciones BETWEEN 0 AND 10`.
- `avisos_negocio_prioridad_tipo`: `prioridad = 1` solo con `tipo = 'SELECCION_RECIBIDA'`.
- `avisos_negocio_sin_correo_tipo`: los tipos `SOLICITUD_CAMBIADA` y `SOLICITUD_CERRADA` solo admiten `NO_APLICA`.

### Disparador `avisos_negocio_proteger` (BEFORE UPDATE OR DELETE)

- `DELETE`: error de integridad (no se eliminan avisos; D6).
- `UPDATE`: no puede cambiar `id`, `cuenta_destinatario_id`, `tipo`, `solicitud_id`, `version_trabajo`, `clave_logica`, `estado`, `creado_en`, `contratacion_id`, `observacion_id` ni `prioridad`.
- `leido_en`: si `OLD.leido_en` no es nulo, `NEW.leido_en` debe ser igual.
- `entrega_correo`: solo las transiciones de la tabla siguiente; `intentos_entrega` nunca disminuye salvo en `FALLIDO → PENDIENTE`, que lo pone en 0 (liberación y reencolado manual) o en 7 (sonda de un solo intento); `recuperaciones` no disminuye nunca.

| Desde | Hacia permitido |
|---|---|
| `NO_APLICA` | ninguno |
| `PENDIENTE` | `ENVIANDO`, `OMITIDO` |
| `ENVIANDO` | `ENVIANDO` (nuevo arrendamiento), `ENVIADO`, `PENDIENTE`, `FALLIDO`, `OMITIDO` |
| `FALLIDO` | `PENDIENTE` (recuperación automática o reencolado operativo) |
| `ENVIADO`, `OMITIDO` | ninguno |

### Índices

- `avisos_negocio_por_destinatario (cuenta_destinatario_id, creado_en, id)` (existente): lista completa por cursor, recorrida en orden inverso.
- `avisos_negocio_no_leidos (cuenta_destinatario_id, creado_en DESC, id DESC) WHERE leido_en IS NULL`: lista y contador de no leídos.
- `avisos_negocio_entrega_pendiente (prioridad DESC, proximo_intento_en, id) WHERE entrega_correo IN ('PENDIENTE','ENVIANDO')`: cola del proceso de envío. Los `ENVIANDO` con arrendamiento vencido se reclaman por el mismo índice.
- `avisos_negocio_prioritarios (cuenta_destinatario_id, contratacion_id) WHERE tipo = 'SELECCION_RECIBIDA'`: resumen de avisos con respuesta pendiente.

- `avisos_negocio_fallidos_recuperables (prioridad DESC, creado_en, id) WHERE entrega_correo = 'FALLIDO' AND motivo_entrega IN ('SMTP_NO_DISPONIBLE','ENTREGA_NO_CONFIRMADA')`: selección de la recuperación automática.

### Reversión

`down` falla con un mensaje claro si existe algún aviso con `leido_en` no nulo o con `entrega_correo <> 'NO_APLICA'`; si no, elimina disparador, índices, restricciones y columnas y deja la tabla como en la 005.

## 2. Registro con estado de entrega inicial

`AvisosNegocioPostgres.registrar` (Notificaciones) sigue siendo la única puerta de entrada y conserva su firma. Al insertar, calcula a partir del catálogo: `entrega_correo = 'PENDIENTE'` y `proximo_intento_en = clock_timestamp()` para los 11 tipos con correo, `NO_APLICA` para los otros dos, y `prioridad = 1` solo para `SELECCION_RECIBIDA`. Sigue siendo una sola sentencia con `ON CONFLICT (clave_logica) DO NOTHING`: un hecho repetido no duplica avisos ni tareas.

## 3. Catálogo de avisos (código, no tabla)

Archivo `notificaciones/dominio/catalogo-avisos.ts`: una entrada por tipo con `familia`, `titulo`, `mensaje`, `ruta` de destino, `correo` (sí o no) y `prioridad`. Una prueba verifica que contiene exactamente los 13 tipos de `tiposAvisoNegocio` y que ningún texto incluye datos de negocio.

| Tipo | Destinatario (heredado) | Enlace | Correo | Prioridad |
|---|---|---|---|---|
| `SOLICITUD_DIRIGIDA_PUBLICADA` | prestador | `/prestador/solicitudes/{solicitudId}` | sí | 0 |
| `SOLICITUD_CAMBIADA`, `SOLICITUD_CERRADA` | prestadores interesados | `/prestador/solicitudes/{solicitudId}` | **no** | 0 |
| `SELECCION_RECIBIDA` | prestador | `/contrataciones/{contratacionId}` | sí | **1** |
| `CONTRATACION_CONFIRMADA`, `SELECCION_RECHAZADA` | cliente | `/contrataciones/{contratacionId}` | sí | 0 |
| `SELECCION_VENCIDA` | ambos | `/contrataciones/{contratacionId}` | sí | 0 |
| `SELECCION_RETIRADA`, `COTIZACION_NO_SELECCIONADA` | prestador | `/contrataciones/{contratacionId}` | sí | 0 |
| `CIERRE_SOLICITADO` | cliente | `/contrataciones/{contratacionId}` | sí | 0 |
| `CONTRATACION_FINALIZADA` | prestador | `/contrataciones/{contratacionId}` | sí | 0 |
| `OBSERVACION_REGISTRADA` | prestador | `/contrataciones/{contratacionId}` | sí | 0 |
| `OBSERVACION_ATENDIDA` | cliente | `/contrataciones/{contratacionId}` | sí | 0 |

## 4. Puertos (sin tablas nuevas)

- `DirectorioDeCorreos.correoDe(cuentaId): Promise<string | null>` (definido en Notificaciones; implementado en la composición con una operación pública nueva de Usuarios y Acceso que lee `usuarios.correo`).
- `PlazosDeRespuesta.abiertosPara(cuentaId, contratacionIds): Promise<ReadonlyMap<string, Date>>` (definido en Notificaciones; implementado en la composición con una operación pública nueva de Contrataciones que devuelve `fecha_limite` solo de contrataciones `EN_CONFIRMACION` cuyo prestador es la cuenta y cuyo plazo está abierto).

Ambos puertos se implementan en la composición para no crear dependencias circulares: Usuarios y Contrataciones ya dependen de Notificaciones.

## 5. Evolución y retención

Sin borrado automático (D6). Política futura propuesta, documentada en `docs/` y **no** implementada: conservar los avisos leídos 18 meses y los no leídos mientras la cuenta exista; archivar, no eliminar, y solo mediante una funcionalidad aprobada que levante el disparador de borrado con una migración propia.
