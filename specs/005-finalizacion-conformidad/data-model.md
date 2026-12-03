# Modelo de datos — 005 Finalización y conformidad

Cuatro migraciones aditivas, posteriores a `1796000000007` (la última de la 004), cada una en el módulo dueño de la tabla. Ninguna elimina datos ni columnas; las de ampliación de restricciones se reemplazan dentro de una transacción por migración y son reversibles mientras no existan filas con los valores nuevos.

| Migración | Módulo | Contenido |
|---|---|---|
| `1796000000008` | Contrataciones | Estados `CIERRE_SOLICITADO` y `FINALIZADA`; transiciones y actores; disparador de protección ampliado; índice de cierres pendientes |
| `1796000000009` | Solicitudes | Estado `COMPLETADA`, tipo de bitácora `COMPLETADA`, disparador `CONTRATADA → COMPLETADA` |
| `1796000000010` | Notificaciones | Cuatro tipos de aviso, columna `observacion_id`, reglas de clave lógica |
| `1796000000011` | Seguimiento | Tabla `seguimiento_observaciones` con restricciones y disparadores |

Registro: `composicion/migraciones-003.ts` (o el `oferta` que las agrupe) añade las cuatro al final de la lista de la 004; el orden por marca de tiempo es el de ejecución.

## 1. Contrataciones (`1796000000008`)

Sin columnas nuevas: el estado es la única información nueva y las fechas viven en el historial inmutable.

- `contrataciones_estado_dominio`: `estado IN ('EN_CONFIRMACION','CONFIRMADA','RECHAZADA','VENCIDA','CANCELADA','CIERRE_SOLICITADO','FINALIZADA')`. `EN_EJECUCION` sigue sin admitirse (010).
- `contrataciones_transiciones_hacia/desde/origen` se reemplazan para admitir exactamente los pares nuevos y su actor (tabla en §5).
- Coherencia con el índice único: `ux_contratacion_activa` ya cubre `CIERRE_SOLICITADO` y no cubre `FINALIZADA`; **no cambia**. Una finalizada deja de ser activa; el estado de la solicitud (`COMPLETADA`, no `ABIERTA`) impide una nueva elección.
- Disparador `contrataciones_proteger_cambios` (reemplazado): ya no bloquea todo cambio fuera de `EN_CONFIRMACION`. Reglas:
  - `OLD.estado = 'EN_CONFIRMACION'`: como en la 004.
  - `CONFIRMADA → CIERRE_SOLICITADO` y `CIERRE_SOLICITADO → FINALIZADA`: solo pueden cambiar `estado`, `version` (+1) y `actualizada_en`; **ninguna columna de términos** puede cambiar (FR-513).
  - `OLD.estado IN ('RECHAZADA','VENCIDA','CANCELADA','FINALIZADA')`: solo lectura.
  - Cualquier otro cambio: error de integridad `contrataciones_*` traducido a 409.
- Borrado: sigue prohibido (disparador existente).
- Índice de desacuerdo prolongado (FR-511): `CREATE INDEX contrataciones_cierre_pendiente ON contrataciones (actualizada_en, id) WHERE estado = 'CIERRE_SOLICITADO'` y `CREATE INDEX contrataciones_transiciones_por_hacia ON contrataciones_transiciones (hacia, creada_en, contratacion_id)`. Con ellos, «contrataciones en cierre solicitado con su fecha de solicitud» es una sola consulta indexada.

## 2. Solicitudes (`1796000000009`)

- `solicitudes_estado_dominio`: `IN ('BORRADOR','ABIERTA','CERRADA','CONTRATADA','COMPLETADA')`.
- `solicitudes_bitacora_tipo`: añade `COMPLETADA`.
- `solicitudes_proteger_cambios` (reemplazado): `COMPLETADA` es de solo lectura (salvo los contadores de archivos, como `CONTRATADA`); la única transición hacia `COMPLETADA` parte de `CONTRATADA`; no existe transición desde `COMPLETADA`.
- `solicitudes_cierre_coherente` (`(estado='CERRADA') = (cerrada_en IS NOT NULL)`) no cambia: `COMPLETADA` no es un cierre por el cliente.

## 3. Notificaciones (`1796000000010`)

- `avisos_negocio_tipo_dominio`: añade `CIERRE_SOLICITADO`, `OBSERVACION_REGISTRADA`, `OBSERVACION_ATENDIDA` y `CONTRATACION_FINALIZADA`.
- Columna nueva `observacion_id uuid NULL` (sin clave foránea: es una referencia de identificador entre módulos, como `contratacion_id` en la 004).
- La clave lógica de la 004 (`tipo:contratacionId:cuentaId`) no distingue varias observaciones: para `OBSERVACION_REGISTRADA` y `OBSERVACION_ATENDIDA` pasa a `tipo:observacionId:cuentaId`. Restricciones: los dos tipos de observación exigen `observacion_id` y `contratacion_id`; los otros dos exigen `contratacion_id` y prohíben `observacion_id`; la 003 y la 004 no cambian. Índice único de la clave lógica ampliado en consecuencia.
- Solo identificadores; ningún texto libre (FR-525).

## 4. Seguimiento (`1796000000011`) — `seguimiento_observaciones`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `contratacion_id` | uuid NOT NULL FK → `contrataciones(id)` | `ON DELETE RESTRICT` |
| `numero` | integer NOT NULL | Consecutivo por contratación; `UNIQUE (contratacion_id, numero)` |
| `autor_cuenta_id` | uuid NOT NULL | Cuenta del cliente que escribió la observación (auditoría) |
| `texto` | text NOT NULL | Texto original, 10–1000 caracteres, sin control; inmutable |
| `estado` | text NOT NULL | `ABIERTA`, `ATENDIDA`, `RESUELTA` |
| `respuesta` | text NULL | 10–1000 caracteres cuando existe |
| `respondida_en` | timestamptz NULL | |
| `respondida_por_cuenta_id` | uuid NULL | Cuenta del prestador que atendió |
| `resolucion` | text NULL | `CLIENTE` o `CONFORMIDAD` |
| `resuelta_en` | timestamptz NULL | |
| `resuelta_por_cuenta_id` | uuid NULL | Cuenta del cliente que resolvió o dio la conformidad |
| `version` | integer NOT NULL DEFAULT 1 | |
| `creada_en`, `actualizada_en` | timestamptz NOT NULL | |

Guarda autor, fechas, texto original, atención del prestador y resolución del cliente: es el historial auditable completo (una sola tabla, aprobada por el Product Owner). Nada se sobrescribe: cada dato se escribe una vez. Las cuentas no se exponen en la API.

Restricciones:

- `seguimiento_observaciones_texto`: `char_length(btrim(texto)) BETWEEN 10 AND 1000` y sin caracteres de control (`texto !~ '[[:cntrl:]]'`, con salto de línea admitido mediante la normalización de la aplicación a espacios).
- `seguimiento_observaciones_respuesta`: igual para `respuesta` cuando no es nula.
- `seguimiento_observaciones_coherencia`: `ABIERTA` ⇒ sin respuesta, sin resolución; `ATENDIDA` ⇒ respuesta, `respondida_en` y `respondida_por_cuenta_id`, sin resolución; `RESUELTA` ⇒ `resolucion`, `resuelta_en`, `resuelta_por_cuenta_id`, `respuesta`, `respondida_en` y `respondida_por_cuenta_id` presentes.
- Nota: una observación `ABIERTA` nunca pasa a `RESUELTA` (la conformidad exige que no existan `ABIERTA`), así que toda `RESUELTA` tiene respuesta; la restricción lo exige.
- `seguimiento_observaciones_numero`: `numero >= 1`.
- Índices: `UNIQUE (contratacion_id, numero)`; `(contratacion_id, estado)` para contar abiertas y atendidas.

Disparadores:

- `seguimiento_observaciones_proteger`: sin `DELETE`; `contratacion_id`, `numero`, `texto`, `creada_en` inmutables; `respuesta` y `respondida_en` inmutables una vez escritas; transiciones solo `ABIERTA → ATENDIDA` y `ATENDIDA → RESUELTA`; `version` aumenta exactamente en 1 en cada cambio; una `RESUELTA` es de solo lectura.
- `seguimiento_observaciones_insertar`: solo se inserta si la contratación está `CIERRE_SOLICITADO` y `numero` es el siguiente consecutivo; defensa en profundidad del control de la aplicación (que opera bajo bloqueo).

Lo que PostgreSQL **no** hace por sí solo (cruza módulos y se comprueba en la aplicación bajo bloqueo, con pruebas de integración y de concurrencia): «no hay `ABIERTA` al finalizar» y el límite de 10 abiertas. Se discute en `research.md` R-05.

## 5. Transiciones y actores

```
EN_CONFIRMACION ──► CONFIRMADA ──► CIERRE_SOLICITADO ──► FINALIZADA
      │ ├─► RECHAZADA (prestador)        (prestador)          (cliente)
      │ ├─► VENCIDA   (sistema)
      │ └─► CANCELADA (cliente / sistema)
```

| Desde | Hacia | Actor | Causa |
|---|---|---|---|
| `CONFIRMADA` | `CIERRE_SOLICITADO` | `PRESTADOR` | — |
| `CIERRE_SOLICITADO` | `FINALIZADA` | `CLIENTE` | — |

Todas las demás parejas fuera de las de la 004 se rechazan en dominio y en PostgreSQL. Observaciones: `ABIERTA → ATENDIDA` (prestador), `ATENDIDA → RESUELTA` (cliente o conformidad); nada más.

## 6. Reglas derivadas

- `observacionesAbiertas = count(estado='ABIERTA')`; la conformidad exige 0.
- Límite de 10 `ABIERTA` simultáneas (configurable); sin límite del total.
- Desacuerdo prolongado = contratación en `CIERRE_SOLICITADO` con fecha de solicitud de cierre (transición) y conteo por estado de observaciones.

## 7. Orden global de bloqueos

solicitud (`FOR UPDATE`) → cotización → contratación → observaciones por `numero` ascendente. Cierre: contratación. Observar, atender y resolver: contratación (compartido o exclusivo, ver plan) y la observación. Conformidad: solicitud → contratación → observaciones. Todas las lecturas dentro de la transacción usan el mismo contexto de transacción (la reserva de conexiones es de 6).

## 8. Respaldo y restauración

`seguimiento_observaciones` vive en la misma base y se incluye en el volcado completo ya probado para la 004. Una prueba nueva (hermana de `respaldo-restauracion-004`) comprueba huellas, índices y disparadores de la tabla nueva y de los estados nuevos tras restaurar en una base descartable.

## 9. Reversión

Las migraciones `down` eliminan lo nuevo solo si no hay filas con los valores nuevos (observaciones, estados, tipos de aviso); en otro caso fallan con un mensaje claro. Nunca eliminan datos existentes.