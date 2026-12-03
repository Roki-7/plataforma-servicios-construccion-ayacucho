# Modelo de datos — 004 Contratación

PostgreSQL 18 es la fuente de verdad. Todo es **aditivo**: cuatro migraciones nuevas posteriores a `1796000000003` (la última de la 003), en la misma base integrada `ayacucho_003_validacion`. No hay claves foráneas entre módulos (convención de la 002 y la 003): la integridad entre módulos se valida mediante las APIs públicas dentro de la misma transacción. Importes en céntimos de PEN; instantes en UTC.

| Migración | Módulo | Contenido |
|---|---|---|
| `1796000000004` | Contrataciones | Tablas nuevas `contrataciones`, `contrataciones_terminos` y `contrataciones_transiciones`. |
| `1796000000005` | Solicitudes | Estado `CONTRATADA`, tipo de bitácora `CONTRATADA` y protección de la fila. |
| `1796000000006` | Cotizaciones | Estados `SELECCIONADA` y `NO_SELECCIONADA` y columna `seleccion_pendiente`. |
| `1796000000007` | Notificaciones | Seis tipos nuevos de `avisos_negocio` y su clave lógica. |

## 1. `contrataciones` (propietario: Contrataciones)

| Columna | Tipo | Reglas |
|---|---|---|
| `id` | uuid | PK. |
| `solicitud_id` | uuid | Inmutable. Sin FK. |
| `cotizacion_id` | uuid | Inmutable. Sin FK. |
| `cliente_cuenta_id` | uuid | Copia del dueño de la solicitud. Inmutable. |
| `prestador_id`, `prestador_cuenta_id` | uuid | Copia del autor de la cotización. Inmutables. |
| `estado` | texto | `EN_CONFIRMACION`, `CONFIRMADA`, `RECHAZADA`, `VENCIDA` o `CANCELADA`. |
| `causa` | texto | Nula salvo en `CANCELADA`: `SELECCION_RETIRADA`, `SOLICITUD_EDITADA` o `SOLICITUD_CERRADA`. `CHECK ((estado = 'CANCELADA') = (causa IS NOT NULL))`. |
| `fecha_limite` | timestamptz | Menor entre `creada_en + 24 h` y la vigencia de la cotización. Inmutable. |
| `version` | integer | Control optimista. Sube con cada transición. |
| `creada_en`, `actualizada_en` | timestamptz | `actualizada_en` es la fecha de la última transición. |

**Unicidad (RF21, DA04):** `CREATE UNIQUE INDEX ux_contratacion_activa ON contrataciones (solicitud_id) WHERE estado IN ('EN_CONFIRMACION','CONFIRMADA','EN_EJECUCION','CIERRE_SOLICITADO')`. Es la definición documentada en `modelo-de-datos.md`; la 004 solo produce los dos primeros, y la 005 y la 010 no tendrán que cambiarla.

**Índices de lectura:** `(cliente_cuenta_id, estado, actualizada_en DESC, id)`, `(prestador_cuenta_id, estado, actualizada_en DESC, id)` y parcial `(fecha_limite) WHERE estado = 'EN_CONFIRMACION'` para el vencimiento.

**Disparadores:** `DELETE` prohibido; la identidad no cambia; los estados terminales (`RECHAZADA`, `VENCIDA`, `CANCELADA`) son de solo lectura; solo se admiten las transiciones `EN_CONFIRMACION → CONFIRMADA | RECHAZADA | VENCIDA | CANCELADA` (defensa en profundidad: la regla vive también en el dominio).

## 2. `contrataciones_terminos` (instantánea, 1:1)

| Columna | Reglas |
|---|---|
| `contratacion_id` | PK. |
| `cotizacion_version` | Número de la versión vigente de la cotización al elegir. |
| `version_trabajo_solicitud` | Versión de trabajo sobre la que se cotizó. |
| `alcance`, `exclusiones`, `materiales`, `mano_de_obra`, `forma_calculo`, `condiciones_pago` | Copias de la versión aceptada. `alcance`, `condiciones_pago` y `precio_centimos` y `plazo_dias` son NOT NULL porque solo se elige una `DEFINITIVA`. |
| `precio_centimos`, `plazo_dias`, `vigente_hasta` | Copias. |
| `aceptados_en` | Fecha de la elección. |

Inmutable (`UPDATE` y `DELETE` prohibidos). Es la versión 1 del acuerdo. Al ser copia, no depende de que la versión de la cotización permanezca igual (aunque tampoco puede cambiar mientras haya selección o contratación). La 009 la ampliará con versiones posteriores sin migrar esta tabla.

## 3. `contrataciones_transiciones` (historial)

| Columna | Reglas |
|---|---|
| `id` | bigint identity, PK (orden estable). |
| `contratacion_id` | uuid. |
| `desde` | texto, nulo en la creación. |
| `hacia` | texto, los cinco estados. |
| `causa` | texto, nulo salvo `CANCELADA`. |
| `actor_rol` | `CLIENTE`, `PRESTADOR` o `SISTEMA`. |
| `actor_cuenta_id` | uuid, nulo si `SISTEMA`. `CHECK ((actor_rol = 'SISTEMA') = (actor_cuenta_id IS NULL))`. |
| `creada_en` | timestamptz. |

Inmutable. Índice `(contratacion_id, id)`. La API no expone `actor_cuenta_id`, solo el rol.

## 4. Cambios en tablas de la 003

**`solicitudes` (`…005`).**
- `solicitudes_estado_dominio` admite `CONTRATADA`.
- `solicitudes_proteger_cambios` trata `CONTRATADA` como `CERRADA` (solo lectura salvo los contadores de archivos) y solo admite `ABIERTA → CONTRATADA`.
- `solicitudes_bitacora_tipo` admite `CONTRATADA`.
- Una solicitud `CONTRATADA` no tiene `cerrada_en` y mantiene `publicada_en`: `solicitudes_cierre_coherente` no cambia.
- Los índices de oportunidades y de dirigidas abiertas ya filtran por `estado = 'ABIERTA'`, así que la excluyen sin cambios.

**`cotizaciones` (`…006`).**
- `cotizaciones_estado_dominio` admite `ACTIVA`, `RETIRADA`, `SELECCIONADA` y `NO_SELECCIONADA`.
- Columna `seleccion_pendiente boolean NOT NULL DEFAULT false`: `true` mientras exista una contratación `EN_CONFIRMACION` sobre la cotización. Solo la modifica la API pública de Cotizaciones, llamada por Contrataciones en la misma transacción.
- `cotizaciones_proteger_cambios` admite solo `ACTIVA → SELECCIONADA | NO_SELECCIONADA | RETIRADA`; `SELECCIONADA`, `NO_SELECCIONADA` y `RETIRADA` son terminales, y rechaza `seleccion_pendiente = true` junto a un estado distinto de `ACTIVA`.
- El índice único `(solicitud_id, prestador_id) WHERE estado <> 'RETIRADA'` no cambia: una `SELECCIONADA` o `NO_SELECCIONADA` sigue ocupando la posición del prestador (la solicitud ya no admite cotizaciones).
- Las nuevas versiones y el retiro de una cotización con `seleccion_pendiente` o en un estado terminal se rechazan en la aplicación (409 `COTIZACION_BLOQUEADA`) y, como defensa, `cotizaciones_versiones_consecutiva` rechaza versiones nuevas de una cotización bloqueada.

**`avisos_negocio` (`…007`).**
- Columna `contratacion_id uuid` (nula).
- `tipo` admite seis valores nuevos: `SELECCION_RECIBIDA`, `CONTRATACION_CONFIRMADA`, `SELECCION_RECHAZADA`, `SELECCION_VENCIDA`, `SELECCION_RETIRADA` y `COTIZACION_NO_SELECCIONADA`.
- Para los nuevos tipos, `contratacion_id` es obligatorio, `version_trabajo` es nulo y `clave_logica = tipo:contratacionId:cuentaId`. Los tres tipos de la 003 conservan su regla. Un único `CHECK` por rama garantiza que la clave coincida con sus columnas.
- Sigue siendo solo identificadores. Estado único `REGISTRADO`. Sin entrega ni lectura (006).

## 5. Reglas derivadas (no se persisten)

| Regla | Cálculo |
|---|---|
| Acciones permitidas | Según estado y papel: `EN_CONFIRMACION` + prestador autor → `CONFIRMAR` y `RECHAZAR`; `EN_CONFIRMACION` + cliente dueño → `RETIRAR`; el resto, ninguna. Con la hora de la fecha límite ya pasada, ninguna. |
| Estado efectivo de la cotización | `RETIRADA` > `NO_SELECCIONADA` > `SELECCIONADA` > `VENCIDA` > `PENDIENTE_REVISION` > `VIGENTE`. La bandera `seleccionPendiente` se muestra aparte; no cambia el estado. |
| `motivosNoAceptable` de la 003 | Se amplía con `SELECCIONADA`, `NO_SELECCIONADA` y `SELECCION_PENDIENTE`. |
| Disponible de nuevo | Cotización `ACTIVA` sin `seleccion_pendiente`, no vencida, sin pendiente de revisión y con la solicitud `ABIERTA`: lo que ya devuelve `obtenerVigente` con `motivosNoAceptable` vacío (S-1). |

## 6. Transiciones

```text
(creación)  ──elegir (cliente)────────────────▶ EN_CONFIRMACION   [cotización.seleccion_pendiente = true]
EN_CONFIRMACION ──confirmar (prestador, ≤ fecha límite)──▶ CONFIRMADA
    · cotización → SELECCIONADA (seleccion_pendiente = false); las demás no retiradas → NO_SELECCIONADA
    · solicitud → CONTRATADA
EN_CONFIRMACION ──rechazar (prestador)────────▶ RECHAZADA          [seleccion_pendiente = false]
EN_CONFIRMACION ──vence (sistema, > fecha límite)──▶ VENCIDA        [seleccion_pendiente = false]
EN_CONFIRMACION ──retirar (cliente)───────────▶ CANCELADA / SELECCION_RETIRADA
EN_CONFIRMACION ──editar con cambio relevante──▶ CANCELADA / SOLICITUD_EDITADA   (misma transacción de la edición)
EN_CONFIRMACION ──cerrar la solicitud─────────▶ CANCELADA / SOLICITUD_CERRADA    (misma transacción del cierre)
CONFIRMADA, RECHAZADA, VENCIDA, CANCELADA: terminales en la 004.
```

Cada transición inserta su fila de `contrataciones_transiciones` y sus avisos en la misma transacción.

## 7. Orden global de bloqueos

Se extiende el de la 003 (idempotencia → revisión de oferta → solicitud → cotización → hijas → avisos) con **contratación después de cotización**:

1. Idempotencia.
2. Solicitud (`FOR UPDATE` en elegir, confirmar, rechazar, retirar y vencer; `FOR UPDATE` ya existente en editar y cerrar; `FOR SHARE` sin cambios en las operaciones de cotización).
3. Cotización (`FOR UPDATE`); en la confirmación, además las demás cotizaciones de la solicitud, en orden de `id`.
4. Contratación (`FOR UPDATE`).
5. Filas hijas (términos y transiciones) y avisos.

Las operaciones que parten de una contratación leen su `solicitud_id` y su `cotizacion_id` (inmutables) sin bloquear y siguen el mismo orden. El proceso de vencimiento elige candidatos sin bloqueo y repite el orden por cada uno, releyendo el estado ya bloqueado.

## 8. Respaldo

El respaldo y la restauración de la 003 cubren Solicitudes y su almacenamiento de archivos; no se amplían. Las tablas de la 004 viven en la misma base y quedan cubiertas solo por el respaldo de base de datos completo ya existente. Se declara como riesgo R-004-03 del plan y se verifica que las migraciones nuevas no rompen `migracionesEsperadas003`.
