# Matriz de seguridad y privacidad — 006 Notificaciones

Cada fila debe tener una prueba ejecutada antes de cerrar T058.

## Permisos por operación

| Operación | Sin sesión | Cuenta destinataria | Otra cuenta autenticada | Origen distinto | Prueba |
|---|---|---|---|---|---|
| `GET /avisos` | 401 | Solo sus avisos | Solo los suyos (nunca los ajenos) | n/a (GET) | T016, T022 |
| `GET /avisos/resumen` | 401 | Su contador y sus prioritarios | Los suyos | n/a | T017, T022 |
| `PATCH /avisos/{id}` | 401 | 200 idempotente | 404 `RECURSO_NO_DISPONIBLE` idéntico a inexistente | 403 `ORIGEN_NO_ADMITIDO` | T018, T022 |

## Amenazas y controles

| # | Amenaza | Control | Prueba |
|---|---|---|---|
| S1 | Leer avisos de otra persona | Todas las consultas filtran por `cuenta_destinatario_id` de la sesión; sin parámetro de cuenta | T015, T022 |
| S2 | Enumerar identificadores de avisos | 404 idéntico para ajeno e inexistente; UUID v4 | T022 |
| S3 | Marcar como leído un aviso ajeno | `UPDATE … WHERE id AND cuenta_destinatario_id`; 0 filas ⇒ 404 | T018, T022 |
| S4 | Divulgar datos de la contraparte | Catálogo fijo por tipo; el aviso solo guarda identificadores; respuestas con `additionalProperties: false` | T008, T038, T022 |
| S5 | Divulgar el correo del destinatario | Se resuelve al enviar; no se guarda en el aviso, ni en bitácoras, ni en respuestas ni en el script operativo | T022, T034 |
| S6 | Datos sensibles en el correo | Dos plantillas de texto plano sin interpolaciones salvo el enlace | T008, T009, T032 |
| S7 | Inyección en el correo (cabeceras o cuerpo) | Ningún dato de usuario entra en asunto, cuerpo ni cabeceras | T009, T032 |
| S8 | XSS en la bandeja | React escapa; los textos vienen del catálogo; los enlaces se validan como rutas internas conocidas | T046, T048 |
| S9 | Redirección abierta por el enlace de un aviso | `enlace` con patrón `^/[a-z0-9/-]+$` en el contrato y validación en el cliente | T038, T046 |
| S10 | Enlace del correo apuntando a otro origen | Se arma con `PUBLIC_URL` (HTTPS, mismo origen validado al arrancar) | T009 |
| S11 | CSRF al marcar leído | `Origin` exacto exigido; token de sesión en cabecera, no en cookie | T021, T022 |
| S12 | Reproducir el marcado | `Idempotency-Key`; el marcado es idempotente por diseño | T018 |
| S13 | Acceso a un recurso al que ya no se tiene derecho | La bandeja no lee el recurso; la pantalla de destino aplica 404 propio | T053 |
| S14 | Fecha límite de otra persona | `PlazosDeRespuesta` filtra por prestador de la contratación | T020, T022 |
| S15 | Pérdida o borrado de avisos | Disparador impide `DELETE`; sin borrado automático | T004 |
| S16 | Alterar lectura o entrega por una vía no prevista | Disparador: identidad inmutable, `leido_en` fijo, transiciones de entrega acotadas | T004 |
| S17 | Reenvío masivo por error del proceso | Ficha de intento, arrendamiento y `Message-ID` estable; máximo 8 intentos | T026, T027, T029 |
| S18 | Denegación por SMTP lento | Tiempos límite de 8 s por fase, suspensión de 30 s, sin conexión retenida | T028 |
| S19 | Agotamiento del pool | Una conexión por sentencia, lote secuencial | T028 |
| S20 | Correo usado como canal de spam | Solo avisos de negocio ya registrados; sin contenido libre; sin publicidad | T008, T032 |
| S21 | Credenciales SMTP expuestas | Variables `SMTP_*` existentes; nunca en bitácoras, contrato ni evidencia | T022, T067 |
| S22 | Mezcla con los correos de seguridad | Tablas, procesos y plantillas separados; la 001 sin cambios de comportamiento | T033 |
| S23 | Cursor manipulado | Validación estricta del formato; solo ordena dentro de las filas propias | T011, T016 |
| S24 | Exposición de IDs de contratación innecesaria | Solo enlace relativo y UUID propios, ya conocidos por el destinatario | T038 |
| S25 | Reintento sin límite de fallos permanentes o saturación del proveedor al recuperarse (H1/EQ-08) | La recuperación automática solo toca `FALLIDO` transitorios de las últimas 24 h, con a lo sumo 3 liberaciones por aviso; una sola sonda cada 240 s con el proveedor caído; liberación de hasta 100 cada 10 s; `OMITIDO` nunca se recupera | T073, T074 |
| S26 | Doble procesamiento concurrente del mismo aviso | Reclamo con `UPDATE … FOR UPDATE SKIP LOCKED`; el resultado solo se escribe si `intentos_entrega` coincide con el reclamo | T029, T074 |

## Evidencia ejecutada (T058)

Resultados reales de la ejecución local del 2026-12-03 contra PostgreSQL 18, Redis, Garage y Mailpit del entorno `ayacucho-003-validacion`.

| Controles | Prueba que los verifica |
|---|---|
| Permisos por operación, S1, S2, S3, S5, S11, S12, S23 | `test/integration/notificaciones/bandeja.spec.ts` (cuentas distintas, ajeno = inexistente, sin sesión, origen, idempotencia, cursor) |
| S4, S9, S24 | `test/contract/notificaciones/composicion-contratos.spec.ts` y `bandeja.spec.ts` (esquemas con `additionalProperties: false`, patrón de enlaces) |
| S6, S7, S20 | `test/unit/notificaciones/catalogo-avisos.spec.ts` y `entrega.spec.ts` contra Mailpit real (texto sin datos centinela) y e2e `notificaciones.spec.ts` (correo sin precio, nombres ni identificadores) |
| S8, S13 | `frontend/test/unit/notificaciones/pantallas.test.tsx` y e2e de estados de la bandeja |
| S10 | `entrega.spec.ts` (el enlace del correo apunta a la bandeja del origen público) |
| S21 | `smtp-opciones.spec.ts` (el fallo del proveedor no expone detalles internos) y `aislamiento-ci.spec.ts` (los scripts operativos no imprimen correos ni identificadores) |
| S14 | `bandeja.spec.ts` (el plazo solo llega al prestador de la contratación) |
| S15, S16 | `migracion.spec.ts` (disparador: sin `DELETE`, identidad inmutable, `leido_en` fijo, transiciones) |
| S17, S18, S19, S26 | `entrega.spec.ts` (8 intentos, `Message-ID` estable, 2 procesos con 200 avisos, sin conexión retenida durante SMTP) |
| S22 | `entrega.spec.ts` (los avisos anteriores no se envían; el proceso de negocio no toca la cola de seguridad) y `test/architecture/notificaciones.spec.ts` |
| S25 | `recuperacion-eq08.spec.ts` (reloj inyectado: primer envío ≤ 300 s, una sonda por intervalo, tope de 3 y ventana de 24 h, tanda de 100, permanentes intactos) |

**No cubierto por una revisión humana firmada:** esta matriz tiene evidencia automática para cada fila; no hay una revisión de seguridad realizada por una persona distinta de quien implementó (ver `implementation-status.md`).

## Datos que la 006 trata

| Dato | Dónde | Quién lo ve | Retención |
|---|---|---|---|
| Identificadores del aviso (cuenta, solicitud, contratación, observación) | `avisos_negocio` | Solo el destinatario, y solo mediante el enlace | Sin borrado automático; política futura (18 meses) documentada |
| Fecha de lectura | `avisos_negocio.leido_en` | El destinatario (como estado leído) | Igual |
| Estado de entrega, intentos y motivo sanitizado | `avisos_negocio` | Solo el proceso interno y los scripts operativos | Igual |
| Dirección de correo | `usuarios.correo` (dueño: Usuarios y Acceso) | Solo el transporte SMTP al enviar | No se copia |
| Texto del correo | No se guarda | El destinatario en su buzón | n/a |
