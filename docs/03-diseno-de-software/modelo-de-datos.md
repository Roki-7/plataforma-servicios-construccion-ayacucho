# Modelo de datos

> **Proyecto:** Plataforma web para la búsqueda y contratación de servicios de construcción civil en Ayacucho.  
> **Motor:** PostgreSQL (ADR-005 y ADR-013).  
> **Estado:** diseño propuesto para los módulos pendientes; las estructuras de Usuarios y acceso (001) y de Prestadores, Catálogo y Administración (002) están materializadas en PostgreSQL y se describen con sus nombres reales.

## 1. Objetivo

Mostrar las tablas principales, sus relaciones y las restricciones que protegen las reglas críticas del negocio, en especial la regla de **una sola contratación activa por solicitud** (DA04).

## 2. Diagrama

![Modelo de datos de la plataforma](../../img/modelo-datos.png)

[Archivo editable en Draw.io](../../img/fuentes-svg/modelo-datos.drawio) · [Versión SVG](../../img/fuentes-svg/modelo-datos.svg)

El diagrama usa la notación pata de gallo: una línea doble indica «uno», el tridente indica «muchos» y el círculo indica que la relación es opcional.

## 3. Tablas y módulo propietario

| Tabla | Módulo propietario | Contenido |
|---|---|---|
| usuarios | Usuarios y acceso | Cuenta, contraseña cifrada con hash e intentos fallidos de acceso (AC04). |
| prestadores_perfiles, prestadores_especialidades, prestadores_zonas, prestadores_trabajos, prestadores_fotografias, prestadores_objetos_pendientes | Prestadores | Perfil profesional, especialidades y zonas declaradas, trabajos anteriores y sus fotografías, y tareas técnicas de preparación y purga de objetos (002). La verificación pertenece a la 012. |
| catalogo_clasificaciones, catalogo_servicios, catalogo_distritos, catalogo_proyeccion_prestadores, catalogo_revision_oferta, catalogo_confirmaciones_desactivacion | Catálogo y búsqueda | Categorías y subcategorías, servicios, distritos de cobertura, proyección de búsqueda, revisión durable de la oferta y confirmaciones temporales de desactivación (002). |
| administracion_permisos, administracion_constancias, administracion_aprobaciones, administracion_auditoria | Administración e incidencias | Permiso persistente de gestión de categorías, constancias y aprobaciones del alta inicial y auditoría inmutable de RF39 (002). |
| solicitudes, solicitudes_versiones, solicitudes_bitacora, solicitudes_archivos, solicitudes_objetos_pendientes | Solicitudes y visitas (003) | Necesidad del cliente (dirigida o publicada; borrador, abierta o cerrada), sus versiones de trabajo inmutables, la bitácora del dueño, las fotografías y las preparaciones y purgas de objetos. |
| cotizaciones, cotizaciones_versiones, cotizaciones_aclaraciones | Cotizaciones (003) | Oferta del prestador sobre una solicitud, sus versiones inmutables (importe, plazo y vigencia) y el hilo de aclaraciones. |
| contrataciones, contrataciones_terminos, contrataciones_transiciones | Contrataciones (004) | La selección y contratación de una cotización: estado (`EN_CONFIRMACION`, `CONFIRMADA`, `RECHAZADA`, `VENCIDA`, `CANCELADA`), causa de cancelación, versión y fecha límite (el menor entre 24 h y la vigencia); la instantánea inmutable de los términos aceptados; y el historial inmutable de transiciones con actor (rol, nunca cuenta). Sin claves foráneas entre módulos. |
| seguimiento_observaciones | Seguimiento (005) | Observaciones inmutables del cliente sobre una contratación en cierre solicitado: número consecutivo por contratación, texto original, estado (`ABIERTA`, `ATENDIDA`, `RESUELTA`), respuesta del prestador y resolución (`CLIENTE` o `CONFORMIDAD`) con sus fechas y cuentas. |
| versiones_acuerdo | Contrataciones y acuerdos | Condiciones aceptadas por ambas partes; nunca se sobrescriben. |
| avances y pagos_registrados | Seguimiento y pagos registrados | Avances del trabajo y pagos directos declarados y confirmados. |
| calificaciones | Calificaciones | Una calificación por contratación finalizada. |
| avisos_pendientes | Notificaciones | Avisos guardados en la misma transacción y enviados después (Outbox). |
| avisos_negocio | Notificaciones (003) | Aviso REGISTRADO de la primera publicación de una dirigida, de un cambio relevante y del cierre (003) y, desde la 004, de seis resultados de contratación (selección recibida, confirmada, rechazada, vencida, retirada y cotización no seleccionada), con solo identificadores (`contratacion_id` es nulo en los de la 003). Solo se registran: no se entregan ni se leen (006); es independiente de `avisos_pendientes`. |
| claves_idempotencia | Infraestructura compartida | Resultado de cada petición crítica para responder igual a un reintento. |

Cada módulo modifica solo sus tablas. Cuando necesita datos de otro módulo, usa su operación pública. En el diseño general las claves foráneas entre módulos aseguran la integridad sin autorizar escrituras cruzadas; **en la 002 materializada las referencias entre módulos no usan claves foráneas** (`cuenta_id`, `prestador_id` de la proyección y de los servicios, `categoria_id` de las especialidades) sino la validación por las APIs públicas dentro de la misma transacción. Las claves foráneas existen solo dentro de cada módulo.

## 4. Restricciones que protegen el negocio

| Regla | Restricción en la base de datos |
|---|---|
| Una sola contratación activa por solicitud (RF21) | Índice único parcial sobre `contrataciones (solicitud_id)` limitado a los estados EN_CONFIRMACION, CONFIRMADA, EN_EJECUCION y CIERRE_SOLICITADO. |
| Evitar sobrescrituras concurrentes | Columna `version`: guardar exige la versión esperada (bloqueo optimista). |
| Evitar duplicados al reintentar | Clave primaria en `claves_idempotencia`. |
| Una calificación por trabajo (RF34) | Restricción única sobre `calificaciones (contratacion_id)`. |
| Importes exactos | Importes en céntimos (`importe_menor`, entero) y moneda PEN. |

```sql
CREATE UNIQUE INDEX ux_contratacion_activa
  ON contrataciones (solicitud_id)
  WHERE estado IN ('EN_CONFIRMACION', 'CONFIRMADA', 'EN_EJECUCION', 'CIERRE_SOLICITADO');
```

Si dos clientes o dos pestañas intentan aceptar a la vez, la base de datos rechaza la segunda inserción aunque ambas hayan pasado la validación previa. El caso de uso traduce ese rechazo a una respuesta 409.

### Persistencia de Contrataciones (004)

Cuatro migraciones aditivas posteriores a la 003 (en total 24 en el entorno integrado): `1796000000004` (tablas `contrataciones`, `contrataciones_terminos` y `contrataciones_transiciones`, con el índice único parcial anterior, restricciones de causa y de actor, y disparadores que prohíben `DELETE`, fijan la identidad, hacen terminales `RECHAZADA`, `VENCIDA` y `CANCELADA`, y solo admiten `EN_CONFIRMACION → CONFIRMADA | RECHAZADA | VENCIDA | CANCELADA`); `1796000000005` (Solicitudes: estado `CONTRATADA`, tipo de bitácora y protección de la fila); `1796000000006` (Cotizaciones: estados `SELECCIONADA` y `NO_SELECCIONADA` y columna `seleccion_pendiente`); y `1796000000007` (Notificaciones: seis tipos de aviso, `contratacion_id` y su clave lógica). La instantánea `contrataciones_terminos` y el historial son inmutables (`UPDATE` y `DELETE` prohibidos). Orden global de bloqueos para evitar interbloqueos: idempotencia → solicitud → cotización → contratación → hijas y avisos.

**Respaldo (R-004-03).** El respaldo coherente y la restauración selectiva de la 003 siguen cubriendo Solicitudes y su almacenamiento de archivos; **no se amplían a las tablas de la 004**, que viven en la misma base y quedan cubiertas solo por el respaldo completo de la base de datos. Se verificó que las migraciones nuevas no rompen la restauración de la 003 (ver `specs/004-contratacion/implementation-status.md`).

Las fotos y los documentos no se guardan en las tablas: el almacenamiento de objetos conserva el archivo y la base de datos solo su referencia y permisos (ADR-011).

### Persistencia de Seguimiento (005)

Cuatro migraciones aditivas posteriores a la 004 (en total 28 en el entorno integrado), cada una en el módulo dueño de la tabla: `1796000000008` (Contrataciones: estados `CIERRE_SOLICITADO` y `FINALIZADA`, sus transiciones y actores, disparador de protección ampliado e índices de cierres pendientes), `1796000000009` (Solicitudes: estado `COMPLETADA` de solo lectura y su bitácora), `1796000000010` (Notificaciones: cuatro tipos de aviso y la columna `observacion_id`) y `1796000000011` (Seguimiento: tabla `seguimiento_observaciones`).

**Qué protege PostgreSQL.** Los términos de la contratación no pueden cambiar en ninguna transición; las observaciones solo se insertan con la contratación en `CIERRE_SOLICITADO` y con el número siguiente; el texto y la respuesta son inmutables y el estado solo avanza (`ABIERTA` → `ATENDIDA` → `RESUELTA`); una contratación `FINALIZADA` y una solicitud `COMPLETADA` son de solo lectura y no admiten borrado. Las migraciones son reversibles y no eliminan datos; el detalle está en `specs/005-finalizacion-conformidad/data-model.md`.

**Respaldo.** Las tablas de la 005 viven en la misma base y quedan cubiertas por el respaldo completo; se verificó que las migraciones no rompen la restauración de la 003 (`respaldo-restauracion-005.spec.ts`).

### Persistencia de Usuarios y acceso

Las migraciones de 001 crean cuentas, perfiles habilitados, sesiones, desafíos
de recuperación y cambio de correo, referencias de fotografías, consentimientos,
claves idempotentes y avisos pendientes. El índice de correo vigente impone
unicidad y las versiones distinguen conflictos de perfil y credenciales.
Una foto conserva su titular y la referencia al objeto privado. Una restauración
de la base debe comprobar la correspondencia entre referencias y objetos.
El Outbox persiste el aviso en la transacción que lo origina y un worker del
backend lo entrega después. [Modelo y reglas de 001](../../specs/001-usuarios-y-acceso/data-model.md)

### Persistencia de Prestadores, Catálogo y Administración (002)

Las migraciones aditivas de la 002 (1795000000001 a 1795000000009, junto a las ocho de la 001) crean 16 tablas propias (más la puerta de restauración que se crea solo en una base restaurada). [Modelo y reglas de 002](../../specs/002-prestadores-y-catalogo/data-model.md)

| Tabla | Propiedad y contenido | Restricciones y límites |
|---|---|---|
| prestadores_perfiles | Un perfil por cuenta: nombre público, tipo, experiencia, disponibilidad declarada, `publicable`, `version`. | `cuenta_id` único; tipo en `TRABAJADOR_DE_OFICIO`, `TECNICO`, `PROFESIONAL`, `EMPRESA`; textos no vacíos; `version > 0`. |
| prestadores_especialidades, prestadores_zonas | Clave compuesta (prestador, categoría) y (prestador, distrito). | Dependen del perfil por clave foránea; distritos limitados a los cinco admitidos. |
| prestadores_trabajos | Trabajos anteriores con versión propia. | Hasta 10 por perfil, aplicado en la transacción; título y descripción no vacíos. |
| prestadores_fotografias | Referencia a un objeto del bucket privado: clave opaca, tipo, bytes, ancho, alto y checksum. | Clave única con formato `portafolio/<uuid>/<uuid>`; tipo `image/webp`; lado de hasta 1 600 px; checksum de 32 bytes; 4 por trabajo y 40 por perfil, aplicado en la transacción. |
| prestadores_objetos_pendientes | Preparaciones y purgas de objetos con reserva temporal e intentos. | Tipo `PREPARACION` o `PURGA`; sobrevive a reinicios. |
| catalogo_clasificaciones | Categorías (nivel 1) y subcategorías (nivel 2): `nombre`, `nombre_clave`, `nombre_normalizado`, estado propio y versión. | Nace inactiva; `UNIQUE (id, nivel)`; clave foránea a la raíz con `nivel_padre = 1`; padre inmutable (disparador); **unicidad de nombre entre hermanas, incluidas inactivas** (`nombre_clave` generada por `catalogo_clave_nombre` e índice único con `NULLS NOT DISTINCT`, INC-002-01); `nombre_normalizado` es un dato heredado sin garantía. |
| catalogo_servicios | Servicio con su clasificación y su titular (`prestador_id`): título, descripción, estado y versión. | Estados `PUBLICADO`, `PAUSADO`, `RETIRADO`; clave foránea a la clasificación; el retiro conserva el registro (disparadores `catalogo_servicio_retirado` y `catalogo_servicio_conservado`); índices parciales de servicios publicados por categoría y por prestador. |
| catalogo_distritos | Cinco distritos de cobertura con etiqueta y orden. | Código restringido a los cinco canónicos. |
| catalogo_proyeccion_prestadores | Datos mínimos de búsqueda: nombre público, tipo, disponibilidad, especialidades y distritos (arreglos) y `publicable`. | 1 a 5 distritos; al menos una especialidad; índices GIN y parciales solo de los publicables. |
| catalogo_revision_oferta | Fila única con la revisión durable, monotónica y positiva. | Se incrementa en la transacción que cambia la oferta; delimita las lecturas y las claves de Redis. |
| catalogo_confirmaciones_desactivacion | Evidencia temporal con actor, clasificación, versión, revisión y recuento. | Vigencia de cinco minutos; consumo y desactivación en una sola transacción. |
| administracion_permisos | Permiso `RF39_CATEGORIAS` por cuenta: `VIGENTE` o `REVOCADO`, con versión. | La marca de revocación coincide con el estado. |
| administracion_constancias, administracion_aprobaciones | Constancia previa del alta inicial y aprobación firmada que la consume. | Quien firma y quien ejecuta son distintos; motivo obligatorio; una aprobación por constancia. |
| administracion_auditoria | Responsable, aprobación, fecha UTC, acción, recurso y motivo. | Inmutable (sin `UPDATE`, `DELETE` ni `TRUNCATE`); índice por recurso y fecha. |
| restauracion_002 | Puerta de restauración con estado y espacio de Redis; **se crea solo en la base restaurada**, no en la de origen. | Impide arrancar réplicas sobre una base restaurada hasta validar todo. |

### Persistencia de Solicitudes y cotizaciones (003)

Las tablas de la 003 no tienen claves foráneas hacia tablas de otros módulos: los identificadores externos (categoría, prestador, servicio y cuentas) se validan al escribir mediante las APIs públicas y se guardan como identificadores. Detalle completo en `specs/003-solicitudes-y-cotizaciones/data-model.md`. Migraciones aditivas `1796000000001` (Solicitudes), `1796000000002` (Cotizaciones) y `1796000000003` (Notificaciones), posteriores a las de la 002.

| Tabla | Propiedad y contenido | Restricciones y límites |
|---|---|---|
| solicitudes | Dueño (`cliente_cuenta_id`, nunca expuesto), tipo `DIRIGIDA`/`PUBLICADA`, estado `BORRADOR`/`ABIERTA`/`CERRADA`, destinatario, campos del trabajo, `compartir_fotografias`, `version` (control) y `version_trabajo`. | Dominios cerrados, `PUBLICADA` sin destinatario, campos obligatorios al publicar, `(publicada_en IS NOT NULL) = (version_trabajo >= 1)`, contadores de archivos de 0 a 5; disparadores de inmutabilidad tras publicar, de terminalidad y de no borrado. |
| solicitudes_versiones | Copia inmutable de cada versión de trabajo (1, 2, …) con el conjunto de archivos. | Clave `(solicitud_id, numero)`, numeración consecutiva por disparador, sin `UPDATE` ni `DELETE`. |
| solicitudes_bitacora | Sucesos del dueño (creada, editada, publicada, privacidad cambiada, cerrada). | Solo para el dueño; inmutable. |
| solicitudes_archivos | Referencia a un objeto del bucket privado: estado `PREPARANDO`/`PREPARADO`/`CONFIRMADO`/`DESCARTADO`/`ELIMINADO`, clave opaca, WebP, bytes, dimensiones y SHA-256. | Clave única con la forma `solicitudes/<solicitud>/<archivo>`; el disparador impide cambiar identidad y contenido y valida las transiciones, y otro mantiene los contadores de la solicitud. |
| solicitudes_objetos_pendientes | Entradas `PREPARACION` (a las 24 h) y `PURGA` de limpieza física, con reserva temporal e intentos. | Sobrevive a reinicios; la limpieza no toca archivos en carga. |
| cotizaciones | Una por prestador y solicitud mientras no esté retirada: estado `ACTIVA`/`RETIRADA`, `version` y `version_actual`. | Índice único parcial `(solicitud_id, prestador_id) WHERE estado <> 'RETIRADA'`; una retirada es de solo lectura. |
| cotizaciones_versiones | Versión inmutable: tipo `ESTIMADA`/`DEFINITIVA`, alcance, importe en céntimos, plazo, condiciones y vigencia. | Clave `(cotizacion_id, numero)`; reglas de campos por tipo; sin `UPDATE` ni `DELETE`. |
| cotizaciones_aclaraciones | Mensaje de texto plano (hasta 1 000 caracteres), autor (cliente o prestador) y versión de la cotización. | Numeración 1 a 20 por hilo, única; inmutables. |
| avisos_negocio | Aviso del tipo `SOLICITUD_DIRIGIDA_PUBLICADA`, `SOLICITUD_CAMBIADA` o `SOLICITUD_CERRADA`, solo con identificadores. | Estado siempre `REGISTRADO`; clave lógica única `tipo:solicitud:versión:cuenta`; se escribe en la misma transacción que el cambio. |
| restauracion_003 | Puerta de restauración (`CERRADO`/`ABIERTO`); **se crea solo en la base restaurada**. | Impide arrancar la 003 sobre una base `ayacucho_003_restauracion_*` hasta validar todo. |

Los índices parciales de oportunidades (`solicitudes_oportunidades`, `solicitudes_dirigidas_abiertas`) y de «mis solicitudes» (`solicitudes_por_cliente`, `solicitudes_dirigidas_del_prestador`) se confirmaron con `EXPLAIN` sobre 20 000 solicitudes y 40 000 cotizaciones ficticias (ver `implementation-status.md`). **Respaldo de la 003.** El volcado incluye todas las tablas; el inventario de objetos sale de `solicitudes_archivos` (estados `PREPARADO` y `CONFIRMADO`) y el manifiesto se guarda cifrado (`specs/003-solicitudes-y-cotizaciones/operacion.md`).

**Inventario de referencias y respaldo coordinado.** El inventario canónico de objetos es `prestadores_fotografias` (referencias vigentes) más `prestadores_objetos_pendientes` (preparaciones y purgas). El manifiesto privado del respaldo enlaza ese inventario con el volcado PostgreSQL del mismo corte, junto con las claves y sumas de verificación de los objetos saneados. Al restaurar, se reconcilian referencias, preparaciones y purgas contra los objetos antes de reactivar el limpiador y el acceso público, y se asigna un espacio de claves de Redis nuevo. Un respaldo solo es compatible con la lista exacta de migraciones del código que lo restaura.

**Datos que no se guardan en tablas.** Las fotografías viven en el bucket privado del almacenamiento de objetos; Redis solo contiene copias de lectura de datos públicos y no es fuente de verdad.

---

[Índice del proyecto](../../README.md)
