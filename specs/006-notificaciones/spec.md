# Especificación de funcionalidad 006 — Notificaciones

**Rama:** `006-notificaciones` · **Estado:** Borrador para aprobación del Product Owner · **Fecha:** diciembre de 2026
**Historia:** HU22 (avisos) · **Requisito:** RF35 · **Atributos y pruebas de plan:** AC08, EQ-08 y PR15 (parte 006)
**Depende de:** 001 (identidad y correo), 003, 004 y 005 (productores de los 13 avisos de negocio). **Prepara:** 007 (visitas: sus avisos usarán el mismo mecanismo), 009 a 012.

## Resumen funcional

Las funcionalidades 003, 004 y 005 ya **registran** avisos de negocio (13 tipos, solo identificadores, estado `REGISTRADO`), pero ninguna persona los ve ni los recibe. La 006 cierra esa brecha con dos canales sobre el mismo registro:

1. **Bandeja dentro de WasiMaki.** Cada persona consulta sus avisos (los 13 tipos), ve cuáles no ha leído, los marca como leídos y llega con un enlace al recurso correspondiente. Un contador de no leídos y una campana en la navegación la hacen visible desde cualquier pantalla.
2. **Correo electrónico transaccional.** Los avisos de 11 de los 13 tipos (todos salvo `SOLICITUD_CAMBIADA` y `SOLICITUD_CERRADA`) se envían por SMTP con un mensaje **genérico**, sin datos de las partes, mediante el patrón Outbox ya usado por la 001: el aviso y su tarea de envío nacen en la misma transacción del hecho de negocio y el envío ocurre después, con reintentos acotados.

Una falla del envío **nunca** revierte ni bloquea una contratación, cotización o finalización: el aviso queda registrado y visible en la bandeja aunque el correo falle. La lectura y la entrega son estados **independientes**. La 006 no cambia a quién se avisa ni cuándo: los productores de 003 a 005 permanecen intactos.

No incluye preferencias por canal, WhatsApp, SMS, push, WebSocket, marketing, chat, avisos por visitas, avisos masivos ni borrado automático (ver «Fuera de alcance»).

## Decisiones del Product Owner

Aprobadas al revisar el análisis de la 006 (alternativa B). Cada una queda incorporada en los requisitos que se indican.

- **D1** — Bandeja dentro de WasiMaki **y** entrega por correo de los avisos de negocio (FR-601 a FR-612).
- **D2** — La bandeja muestra los 13 tipos; el correo se envía para todos excepto `SOLICITUD_CAMBIADA` y `SOLICITUD_CERRADA` (FR-601, FR-607).
- **D3** — Mensajes genéricos: sin correos, teléfonos, precios, descripciones del trabajo ni información privada de las partes (FR-602, FR-608).
- **D4** — SMTP configurable; Mailpit en desarrollo y CI; el proveedor de producción se elige al preparar el despliegue público (FR-618, FR-627).
- **D5** — Sin preferencias avanzadas por canal; correo solo transaccional, sin publicidad (FR-608, FR-629).
- **D6** — Sin eliminación automática de avisos históricos; paginación; política de retención futura documentada, no implementada (FR-624).
- **D7** — Los avisos anteriores a la 006 aparecen en la bandeja y **no** se envían retroactivamente (FR-615).
- **D8** — Se reutiliza el mecanismo de reintentos: hasta 8 intentos, espera máxima de 300 s (FR-611), verificado contra EQ-08 (ver C2).
- **D9** — Los duplicados excepcionales por falta de confirmación SMTP se aceptan; idempotencia y `Message-ID` estable; sin afirmar entrega «exactamente una vez» (FR-612).
- **D10** — Fuera de alcance: WhatsApp, SMS, push, WebSocket, marketing, chat y avisos por visitas.
- **Condiciones técnicas.** Reutilizar PostgreSQL y el patrón Outbox; sin microservicios, Redis adicional ni colas (FR-610); correos de seguridad de la 001 independientes de los de negocio (FR-614); sin retener conexiones ni transacciones durante el SMTP (FR-610); lectura y entrega independientes (FR-605); cada persona solo consulta y marca los suyos (FR-601, FR-604); acceso al recurso asociado validado donde corresponda (FR-606, FR-616); enlaces correctos para desarrollo y despliegue (FR-618); errores, vacíos, contador y leído/no leído accesibles (FR-620); prioridad operativa a los avisos con vencimiento (FR-616); fallo SMTP nunca revierte una operación (FR-613); pruebas de 001–005 sin debilitar (FR-626); PR15 y tareas históricas no se cierran sin evidencia (FR-628).

## Clarificaciones resueltas durante la especificación

Detalles técnicos habituales resueltos de forma autónoma, con la opción más simple y segura. El Product Owner puede revocarlos al aprobar este documento.

- **C1 — La bandeja se apoya en `avisos_negocio`.** No hay tabla nueva: una migración aditiva agrega columnas de lectura y de entrega a la tabla que ya registra los avisos. La columna heredada `estado` (siempre `REGISTRADO`) no se toca; así no se relaja ninguna restricción de 003 a 005. La lectura (`leido_en`) y la entrega (`entrega_correo`) son columnas separadas.
- **C2 — Recuperación automática tras una caída del correo (EQ-08).** EQ-08 exige que, restablecido el servicio, se registre un nuevo intento en **≤ 5 min**. La política normal (8 intentos; esperas de 4, 8, 16, 32, 64, 128 y 256 s) deja el aviso en `FALLIDO` tras ≈ 8,5 min de caída continua. El Product Owner dispuso que esa recuperación **no dependa de una acción manual**. Se añade una **recuperación automática y acotada** sobre los `FALLIDO` por causas transitorias (`SMTP_NO_DISPONIBLE`, `ENTREGA_NO_CONFIRMADA`): (a) una **sonda** cada 240 s que devuelve a `PENDIENTE` un solo aviso recuperable con un único intento restante (un solo envío al proveedor por sonda, aunque haya miles de avisos; **la sonda no consume el cupo de recuperaciones**); (b) si el proveedor responde (cualquier envío exitoso en los últimos 60 s), una **liberación** de hasta 100 avisos recuperables cada 10 s, con la política normal de 8 intentos; **solo la liberación incrementa `recuperaciones`**; (c) límites: solo avisos de las últimas 24 h, como máximo 3 recuperaciones (liberaciones) por aviso, y nunca los `OMITIDO` (permanentes: `SIN_CORREO`, `PLAZO_VENCIDO`). El reclamo usa `SKIP LOCKED`, de modo que dos procesos no recuperan el mismo aviso. El peor caso tras restablecerse el proveedor es ≈ 240 s de sonda más ≈ 1 s de sondeo, menor que 300 s. El procedimiento manual `avisos:reencolar` queda como respaldo operativo. Los avisos con más de 24 h o con 3 recuperaciones agotadas solo se recuperan con el procedimiento manual.
- **C3
- **C3 — Contenido del correo.** Texto plano, dos plantillas fijas (aviso general y aviso que requiere respuesta antes de un plazo), asunto fijo y un enlace a `{PUBLIC_URL}/avisos`. No lleva identificadores, nombres, tipo de aviso ni datos de negocio. La bandeja sí muestra un título y un mensaje por tipo, tomados de un catálogo único, también sin datos de las partes.
- **C4 — Dirección de correo.** Se resuelve al enviar, mediante un puerto que la composición implementa con una operación pública nueva de Usuarios. Nunca se guarda en el aviso ni se registra en bitácoras.
- **C5 — Prioridad operativa.** El único aviso con respuesta antes de un vencimiento es `SELECCION_RECIBIDA` (el prestador tiene 24 h). Se envía antes que los demás, se omite si el plazo ya venció y la bandeja lo destaca con su fecha límite mientras la contratación siga en confirmación.
- **C6 — Operaciones nuevas.** Tres: `GET /avisos`, `GET /avisos/resumen` y `PATCH /avisos/{avisoId}`. Con las 71 existentes forman 74. «Marcar todos como leídos» queda fuera (no aprobado).
- **C7 — Estado de entrega no expuesto.** La API no devuelve el estado del correo: la interfaz nunca afirma que algo «se envió». Solo la operación interna lo conoce.
- **C8 — Lectura al abrir.** Abrir el enlace de un aviso desde la bandeja lo marca como leído (mejor esfuerzo; si falla, el enlace funciona igual).
- **C9 — Mismo servicio, otro proceso.** El envío usa un segundo proceso periódico dentro del monolito (como el de la 001), con su propia clase, sin compartir estado con el de seguridad.

## Escenarios de usuario y pruebas

### Historia 1 — Consultar mi bandeja de avisos (prioridad P1)

**Pruebas de aceptación**

1. **Dado** una cuenta con avisos de cualquiera de los 13 tipos, **cuando** consulta `GET /avisos`, **entonces** recibe solo los suyos, del más reciente al más antiguo, con tipo, título, mensaje, fecha, estado de lectura y enlace, paginados (hasta 50 por página) mediante un cursor.
2. **Dado** una página con siguiente cursor, **cuando** se pide con ese cursor, **entonces** continúa sin repetir ni omitir avisos, aunque lleguen avisos nuevos entre páginas.
3. **Dado** `filtro=NO_LEIDOS`, **entonces** solo los no leídos; con `TODOS` (por omisión), todos.
4. **Dado** un cursor mal formado, un `limite` fuera de 1 a 50 o un filtro desconocido, **entonces** 400 `DATOS_INVALIDOS` sin reflejar el valor.
5. **Dado** una cuenta sin avisos, **entonces** lista vacía y contador 0.
6. **Dado** avisos de otra persona, **entonces** nunca aparecen, ni en conteos ni en cursores.
7. **Dado** una respuesta cualquiera, **entonces** no contiene correos, teléfonos, nombres de la contraparte, precios ni descripciones; solo tipo, textos del catálogo, fechas y un enlace relativo.
8. **Dado** un usuario sin sesión, **entonces** 401.

### Historia 2 — Leer y marcar avisos (prioridad P1)

**Pruebas de aceptación**

1. **Dado** un aviso propio no leído, **cuando** se marca como leído con `PATCH /avisos/{id}` y `{ "leido": true }`, **entonces** queda leído con su fecha y el contador baja en uno.
2. **Dado** un aviso ya leído, **cuando** se repite, **entonces** 200 con el mismo resultado y la fecha original, sin cambios.
3. **Dado** el aviso de otra persona o un identificador inexistente, **entonces** 404 `RECURSO_NO_DISPONIBLE` idéntico en ambos casos.
4. **Dado** un cuerpo distinto de `{ "leido": true }` (por ejemplo `false` o campos extra), **entonces** 400 `DATOS_INVALIDOS`: un aviso leído no vuelve a no leído.
5. **Dado** la misma `Idempotency-Key` con el mismo cuerpo, **entonces** el mismo resultado; con otro cuerpo, 409 `CLAVE_IDEMPOTENCIA_REUTILIZADA`. Sin `Origin` o con otro, 400 o 403.
6. **Dado** el marcado de lectura, **entonces** no cambia ningún dato de entrega del aviso, y una entrega no cambia la lectura.
7. **Dado** dos marcados simultáneos del mismo aviso, **entonces** ambos terminan bien y la fecha de lectura es la del primero.

### Historia 3 — Recibir avisos por correo (prioridad P1)

**Pruebas de aceptación**

1. **Dado** un hecho de negocio que registra un aviso de un tipo con correo, **entonces** en la misma transacción queda el aviso con entrega `PENDIENTE`; si la transacción se revierte, no queda ni aviso ni tarea.
2. **Dado** un aviso `PENDIENTE`, **cuando** el proceso de envío lo toma, **entonces** resuelve la dirección de la cuenta, envía por SMTP **fuera de cualquier transacción** y lo deja `ENVIADO` con su fecha.
3. **Dado** un aviso `SOLICITUD_CAMBIADA` o `SOLICITUD_CERRADA`, **entonces** su entrega es `NO_APLICA` y nunca se envía; sí aparece en la bandeja.
4. **Dado** un aviso anterior a la 006, **entonces** su entrega es `NO_APLICA`, aparece en la bandeja y no se envía.
5. **Dado** el correo recibido (Mailpit), **entonces** es texto plano con asunto fijo, el cuerpo de una de las dos plantillas y el enlace `{PUBLIC_URL}/avisos`; no contiene identificadores, nombres, tipo de aviso, teléfonos, precios ni descripciones.
6. **Dado** una cuenta sin dirección utilizable, **entonces** el aviso queda `OMITIDO` con motivo `SIN_CORREO`, sin reintentos, y sigue en la bandeja.
7. **Dado** que se envían avisos a ambas partes de una misma operación, **entonces** cada destinatario recibe un solo correo por aviso.

### Historia 4 — Fallos de entrega, reintentos y duplicados (prioridad P1)

**Pruebas de aceptación** (PR15)

1. **Dado** SMTP no disponible durante una contratación, cotización o finalización, **entonces** la operación termina con su resultado normal y el aviso queda registrado, visible en la bandeja y `PENDIENTE` para reintento.
2. **Dado** un envío fallido, **entonces** se reintenta con esperas de 4, 8, 16, 32, 64, 128 y 256 s (tope 300 s), hasta 8 intentos; al restablecerse SMTP, el siguiente intento ocurre en ≤ 300 s y el aviso pasa a `ENVIADO` sin duplicar el aviso ni ningún efecto de negocio.
3. **Dado** tres fallos consecutivos del proveedor, **entonces** el proceso suspende los envíos 30 s y los reanuda solo.
4. **Dado** el octavo fallo, **entonces** `FALLIDO` con motivo sanitizado (`SMTP_NO_DISPONIBLE` o `ENTREGA_NO_CONFIRMADA`), que sigue visible en la bandeja.
5. **Dado** que el proceso se interrumpe tras enviar y antes de registrarlo, **entonces** al vencer el arrendamiento el aviso se reenvía con el **mismo** `Message-ID`; es un duplicado excepcional aceptado y documentado, nunca un aviso nuevo.
6. **Dado** dos procesos concurrentes, **entonces** ningún aviso lo envían dos a la vez (bloqueo `SKIP LOCKED`).
7. **Dado** un envío en curso, **entonces** no hay conexión ni transacción de PostgreSQL abierta durante el SMTP, y un SMTP lento no agota el pool.
8. **Dado** un aviso `FALLIDO`, **cuando** el procedimiento operativo lo reencola, **entonces** vuelve a `PENDIENTE` con sus intentos en cero y se envía; el procedimiento no toca avisos `ENVIADO`, `OMITIDO` ni `NO_APLICA`.
9. **Dado** avisos `FALLIDO` por una caída del proveedor mayor a 8,5 min, **cuando** el proveedor se restablece, **entonces** el primer envío ocurre en ≤ 300 s (sonda de 240 s) y el resto se libera en tandas de hasta 100 cada 10 s, sin acción manual y sin duplicar avisos ni efectos de negocio (EQ-08).
10. **Dado** que el proveedor sigue caído, **entonces** hay como máximo un envío de sonda cada 240 s (la sonda no cuenta como recuperación) y cada aviso se libera a lo sumo 3 veces tras un restablecimiento del proveedor; después queda `FALLIDO` hasta el procedimiento manual.
11. **Dado** un aviso `OMITIDO` (`SIN_CORREO` o `PLAZO_VENCIDO`) o con más de 24 h, **entonces** la recuperación automática no lo toca.
12. **Dado** dos procesos concurrentes, **entonces** ningún aviso lo recupera ni lo envía más de un proceso a la vez.

### Historia 5 — Avisos que requieren respuesta antes de un vencimiento (prioridad P2)

**Pruebas de aceptación**

1. **Dado** un aviso `SELECCION_RECIBIDA` y otros pendientes, **entonces** el proceso de envío lo atiende primero.
2. **Dado** que el plazo de 24 h ya venció cuando le toca el envío, **entonces** `OMITIDO` con motivo `PLAZO_VENCIDO`: no se envía un correo que ya no es accionable. Sigue en la bandeja.
3. **Dado** la contratación aún `EN_CONFIRMACION` y el plazo abierto, **entonces** en la bandeja y en el resumen el aviso trae `requiereRespuesta.venceEn`; vencida o resuelta, deja de traerlo.
4. **Dado** `GET /avisos/resumen`, **entonces** devuelve el contador de no leídos y hasta 20 avisos que requieren respuesta, solo del prestador de esa contratación.
5. **Dado** la interfaz, **entonces** esos avisos aparecen destacados con la fecha límite en un bloque propio sobre la lista, sin depender solo del color.

### Historia 6 — Privacidad, permisos y errores (prioridad P1)

**Pruebas de aceptación**

1. **Dado** una cuenta ajena a un aviso, **entonces** 404 idéntico al de un identificador inexistente.
2. **Dado** un enlace de aviso a un recurso al que la persona ya no tiene acceso, **entonces** la pantalla de destino aplica su propia regla (404 `RECURSO_NO_DISPONIBLE`) y la bandeja no revela nada del recurso.
3. **Dado** cualquier respuesta, registro o correo, **entonces** no contiene la dirección de correo del destinatario fuera del envío SMTP, ni el cuerpo de observaciones, ni datos de la contraparte.
4. **Dado** `PUBLIC_URL`, **entonces** el enlace del correo usa exactamente ese origen configurado; en desarrollo apunta al entorno local y en producción al dominio público.
5. **Dado** un error de la API, **entonces** la interfaz lo explica con un mensaje accesible, ofrece reintentar y no pierde el estado de lectura de los demás avisos.

## Requisitos funcionales

- **FR-601** `GET /avisos` lista solo los avisos de la cuenta autenticada, de los 13 tipos, del más reciente al más antiguo, con paginación por cursor (1 a 50, 20 por omisión) y filtro `TODOS` o `NO_LEIDOS`.
- **FR-602** Cada aviso muestra únicamente: tipo, familia, título y mensaje del catálogo, fecha, lectura, enlace relativo y, si aplica, plazo. Ningún correo, teléfono, precio, descripción, texto de observación ni dato de la contraparte.
- **FR-603** `GET /avisos/resumen` devuelve el contador de no leídos y los avisos que requieren respuesta.
- **FR-604** `PATCH /avisos/{avisoId}` marca como leído un aviso propio; idempotente; solo `{ "leido": true }`; ajeno o inexistente, 404 idéntico.
- **FR-605** La lectura (`leido_en`) y la entrega (`entrega_correo`) son independientes: ninguna operación de una cambia la otra.
- **FR-606** Cada aviso trae un enlace relativo fijo por tipo; la pantalla de destino ya valida la participación. La bandeja no consulta ni revela el recurso.
- **FR-607** Se envía correo para `SELECCION_RECIBIDA`, `CONTRATACION_CONFIRMADA`, `SELECCION_RECHAZADA`, `SELECCION_VENCIDA`, `SELECCION_RETIRADA`, `COTIZACION_NO_SELECCIONADA`, `CIERRE_SOLICITADO`, `CONTRATACION_FINALIZADA`, `OBSERVACION_REGISTRADA`, `OBSERVACION_ATENDIDA` y `SOLICITUD_DIRIGIDA_PUBLICADA`; no para `SOLICITUD_CAMBIADA` ni `SOLICITUD_CERRADA`.
- **FR-608** El correo es texto plano, con asunto fijo y dos plantillas (general y con plazo), sin datos de negocio y con un único enlace a `{PUBLIC_URL}/avisos`. Sin publicidad, sin pie de baja ni preferencias.
- **FR-609** El estado de entrega inicial (`PENDIENTE` o `NO_APLICA`) lo fija el mismo registro del aviso, en la transacción del hecho de negocio; los productores de 003 a 005 no cambian.
- **FR-610** El envío ocurre fuera de transacción: se reclama el aviso con una sola sentencia corta, se resuelve la dirección y se envía por SMTP sin conexión de PostgreSQL retenida, y se registra el resultado con otra sentencia corta. Sin colas, microservicios ni Redis adicionales.
- **FR-611** Reintentos: hasta 8 intentos, espera `min(300, 2^(intento+1))` s, arrendamiento por intento, suspensión de 30 s tras 3 fallos consecutivos, tiempos límite de 8 s por fase SMTP. **Recuperación automática (C2):** sonda cada 240 s y liberación de hasta 100 avisos cada 10 s tras un envío exitoso, solo para `FALLIDO` transitorios de las últimas 24 h y con a lo sumo 3 recuperaciones por aviso; sin reintentos ilimitados de fallos permanentes.
- **FR-612** `Message-ID` estable por aviso (`<{avisoId}@{host de PUBLIC_URL}>`); un reenvío tras una confirmación perdida repite el mismo identificador. Duplicados excepcionales aceptados; no se afirma entrega única.
- **FR-613** El registro del aviso y el envío son posteriores al hecho de negocio: un fallo SMTP, una cuenta sin correo o la caída del proceso de envío no revierten ni retrasan ninguna operación de 003 a 005.
- **FR-614** El registro, el proceso de envío, las plantillas, los estados y las tablas de los correos de seguridad de la 001 (`avisos_pendientes`, `WorkerCorreo`, `plantillas-seguridad`) no se modifican ni se comparten con los de negocio.
- **FR-615** Los avisos anteriores a la migración de la 006 conservan su entrega `NO_APLICA`: aparecen en la bandeja y no se envían.
- **FR-616** `SELECCION_RECIBIDA` tiene prioridad de envío, se omite con `PLAZO_VENCIDO` si el plazo ya venció, y se destaca con `venceEn` mientras la contratación esté `EN_CONFIRMACION` y el plazo abierto; la fecha solo se entrega al prestador de esa contratación.
- **FR-617** Cuenta sin dirección utilizable: `OMITIDO` con motivo `SIN_CORREO`, sin reintentos.
- **FR-618** El enlace del correo usa `PUBLIC_URL` (ya configurado y validado como HTTPS del mismo origen); el remitente y el servidor salen de las variables `SMTP_*` existentes.
- **FR-619** Un `FALLIDO` u `OMITIDO` no se muestra al usuario como entrega; la bandeja no afirma que algo se envió.
- **FR-620** Frontend de calidad de producción: campana con contador en la navegación, pantalla `/avisos` con lista, filtro, paginación, bloque de avisos con respuesta pendiente, estados de carga, vacío y error, lectura accesible, teclado y lector de pantalla; 360, 768 y 1366 px; sin pantallas provisionales.
- **FR-621** `contracts/openapi.json` define 3 operaciones nuevas (74 en total) con espejo ejecutable e igualdad probada.
- **FR-622** `PATCH` exige `Origin` e `Idempotency-Key`; las tres operaciones devuelven `Cache-Control: no-store`.
- **FR-623** Una sola migración aditiva (`1796000000012`, módulo Notificaciones) con 29 migraciones en total; reversible mientras no existan datos de lectura o de entrega.
- **FR-624** No hay borrado automático de avisos; la base impide eliminar avisos; la política de retención futura queda documentada y no implementada.
- **FR-625** Procedimiento operativo (sin API) de respaldo para reencolar `FALLIDO` (incluidos los que la recuperación automática ya no cubre) y para contar avisos por estado de entrega, sin correos ni datos personales en su salida.
- **FR-626** Las pruebas de 001 a 005 no se debilitan; solo se ajustan recuentos (migraciones 28 → 29, operaciones 71 → 74) reforzando la comprobación.
- **FR-627** CI propia (`notificaciones.yml`) con Mailpit; cada flujo selecciona solo las suites de su funcionalidad.
- **FR-628** PR15 se marca verificada únicamente con la evidencia de las suites de la 006; ninguna tarea histórica (T053, T055 de la 005; T071 y D-01 de la 004) se cierra sin su propia evidencia.
- **FR-629** Solo avisos de negocio ya registrados: la 006 no crea tipos de aviso ni cambia destinatarios, y no envía comunicaciones promocionales.

## Fuera de alcance

WhatsApp, SMS y push; WebSocket y tiempo real; marketing y comunicaciones masivas; chat; avisos por visitas (007); preferencias por canal o baja de correos; «marcar todos como leídos»; borrado o archivado automático; reintento automático de `FALLIDO`; cambios en los productores o destinatarios de 003 a 005; selección del proveedor SMTP de producción.

## Criterios de éxito

- **SC-601** Con 1 000 avisos por cuenta, `GET /avisos` y `GET /avisos/resumen` responden p95 < 500 ms usando índices (sin recorrido completo).
- **SC-602** Con SMTP caído, el 100 % de las operaciones de contratación, cotización y finalización de la prueba terminan con su resultado normal y todos sus avisos visibles en la bandeja.
- **SC-603** Restablecido SMTP, el primer envío tras la caída ocurre en ≤ 300 s, incluso con avisos ya `FALLIDO` (recuperación automática), sin duplicar avisos ni efectos de negocio; la carga hacia el proveedor durante una caída es de una sonda cada 240 s.
- **SC-604** Cero conexiones de PostgreSQL retenidas durante el envío (verificado con un SMTP que tarda 20 s) y cero pérdidas de avisos bajo dos procesos concurrentes.
- **SC-605** Ningún correo, respuesta o registro de la 006 contiene correos, teléfonos, precios, descripciones ni textos de observación (verificado con datos centinela).
- **SC-606** Las suites de 001 a 005 siguen verdes y el recuento de pruebas anteriores no disminuye.
- **SC-607** Interfaz sin violaciones de accesibilidad de nivel A/AA detectables y sin desbordes a 360, 768 y 1366 px en Chromium, Firefox y WebKit.
