# Seguridad y privacidad

Atiende AC04 (seguridad), DA03, DA11, RC09, RC14 y las decisiones ADR-006 y ADR-011.

## 1. Principios

1. **El servidor decide.** La interfaz puede ocultar botones, pero la API comprueba identidad, permiso y participación en cada operación.
2. **Mínimo privilegio.** Cada rol accede solo a lo que necesita.
3. **Participación.** Además del rol, se comprueba que el usuario sea parte de la solicitud o contratación que intenta ver o modificar.
4. **Datos mínimos.** Solo se pide y se envía a terceros la información necesaria.
5. **Secretos fuera del código.** Las credenciales viven en variables de entorno del servidor.

## 2. Matriz rol × operación

| Operación | Visitante | Cliente | Prestador | Administrador |
|---|---|---|---|---|
| Buscar servicios y ver perfiles públicos | ✓ | ✓ | ✓ | ✓ |
| Crear y editar una solicitud | — | ✓ propia | — | — |
| Ver solicitudes publicadas compatibles | — | — | ✓ | — |
| Ver una solicitud dirigida | — | ✓ propia | ✓ si va dirigida a él | — |
| Enviar o retirar una cotización | — | — | ✓ propia | — |
| Aceptar una cotización | — | ✓ de su solicitud | — | — |
| Confirmar o rechazar una selección | — | — | ✓ de su cotización | — |
| Registrar avances y finalización | — | — | ✓ participante | — |
| Dar conformidad y calificar | — | ✓ participante | — | — |
| Registrar un pago directo | — | ✓ participante | ✓ confirma | — |
| Gestionar categorías y subcategorías (RF39, 002) | — | — | — | ✓ solo con el permiso persistente vigente |
| Gestionar verificaciones (RF07 y RF41, 012) | — | — | — | ✓ (pendiente de la 012) |
| Publicar y editar servicios y portafolio propios (002) | — | — | ✓ titular con perfil habilitado | — |
| Restringir cuentas y atender incidencias | — | — | — | ✓ con registro de auditoría |

Una misma cuenta puede tener los perfiles de cliente y de prestador; los permisos se evalúan según el papel que cumple en cada operación. En la 002 no existe un rol «administrador» en la 001: la gestión de categorías la autoriza un **permiso específico y persistente de RF39** por identificador de cuenta, que Administración e incidencias verifica en cada operación.

## 3. Amenazas, controles y verificación

| Amenaza | Control | Verificación |
|---|---|---|
| Adivinar contraseñas | Bloqueo de 15 min tras 5 intentos fallidos; hash de contraseñas | Prueba de bloqueo (EQ-04) |
| Robo de sesión | Sesión de 15 min, renovación con cookie `httpOnly` y `Secure`, cierre de sesión que invalida la renovación | Prueba de sesión vencida |
| Acceder a datos de otro usuario | Permiso por participación en cada caso de uso | Matriz de accesos no autorizados (EQ-04) |
| Modificar una contratación ajena | Validación del actor y de su papel en la contratación | Pruebas de permisos por escenario |
| Repetir una petición para duplicar registros | Clave de idempotencia | Prueba de reintento (EQ-09) |
| Inyección de SQL o de datos | Validación de entrada y consultas parametrizadas | Pruebas de validación |
| Archivos maliciosos | Solo JPG, PNG, WEBP o PDF; máximo 10 MB; acceso solo mediante la API. En la 002: formato real comprobado, máximo 10 000 000 bytes y 4 096 px por lado, recodificación a WebP saneado sin metadatos y bucket privado | Pruebas de carga de archivos y matriz de seguridad de 002 (T079) |
| Operar categorías sin permiso, con permiso revocado o con una sesión ya abierta tras la revocación | Permiso persistente comprobado en la base en cada operación y bloqueado en cada mutación; concesión y revocación solo por un procedimiento interno; auditoría atómica con la mutación | Matriz PR04 de 002 (T079) y pruebas de RF39 |
| Fijar el nombre de una clasificación duplicado o confuso | Unicidad entre hermanas en PostgreSQL y en la aplicación (409) | Pruebas de INC-002-01 |
| Filtración de secretos | `.env` ignorado por Git y `.env.example` sin valores reales | Revisión del repositorio |
| Instrucciones maliciosas a la IA | La IA solo sugiere filtros; el servidor los valida antes de consultar | Pruebas del contrato de IA (EQ-05) |

## 4. Autenticación y sesiones

| Elemento | Decisión |
|---|---|
| Contraseña | Hash con un algoritmo de derivación lento (bcrypt o Argon2). Nunca se guarda ni se registra en texto plano. |
| Sesión | Token de acceso de 15 minutos; renovación hasta 7 días mediante una cookie `httpOnly`. |
| Recuperación | Enlace de un solo uso que vence en 30 minutos. |
| Cierre de sesión | Invalida la renovación en el servidor. |
| Acciones administrativas | Se registran con responsable, fecha, acción y motivo (RF45). |

## 5. Privacidad y protección de datos personales (Ley N.º 29733)

| Principio de la ley | Aplicación en la plataforma |
|---|---|
| Consentimiento | El usuario acepta la política de privacidad al registrarse; el contacto por WhatsApp o llamada usa solo datos que autorizó (RC13). |
| Finalidad | Los datos se usan solo para buscar, contratar y dar seguimiento a servicios. |
| Proporcionalidad | El perfil público no muestra correo, documento ni dirección exacta. |
| Seguridad | Permisos por participación, cifrado en tránsito (HTTPS) y copias de seguridad. |
| Derechos del titular | El usuario puede consultar y actualizar sus datos (RF05) y solicitar su eliminación, conservando lo que la ley exige guardar. |
| Terceros | Al proveedor de IA solo se envía la descripción de la necesidad, sin datos personales (ADR-008). |

## 6. Autorización y auditoría de RF39 (002)

| Aspecto | Decisión |
|---|---|
| Quién puede operar | Una cuenta con sesión de la 001 y el permiso `RF39_CATEGORIAS` en estado `VIGENTE`. Los perfiles de cliente y de prestador no lo traen por sí mismos. Si la sesión o el permiso no pueden comprobarse, la operación se rechaza. |
| Comprobación | En cada operación, contra PostgreSQL. Las mutaciones bloquean la fila del permiso y la revisan de nuevo antes de cualquier resultado idempotente o acción de negocio. Después de confirmada una revocación se rechaza toda operación nueva, aunque la sesión siga abierta. |
| Alta inicial | La designa el Product Owner sobre una cuenta existente. La persona designada acredita su identidad con su propia sesión y obtiene una **constancia** de vida corta; el Product Owner emite una **aprobación firmada** (Ed25519) que incluye acción, cuenta, motivo, entorno, vigencia y la constancia; un comando interno, ejecutado por una persona operativa distinta de quien firma, verifica la firma con una clave pública configurada fuera del repositorio y confirma permiso y auditoría en una sola transacción. No existe ruta HTTP para conceder o revocar. |
| Revocación | Por el mismo procedimiento y con aprobación firmada. |
| Auditoría | Cada concesión, revocación y modificación de una clasificación (alta, edición, activación y desactivación) registra **responsable, fecha UTC, acción, recurso afectado y motivo**, además del identificador de aprobación cuando corresponde. La tabla es inmutable (sin modificaciones, borrados ni truncado) y la auditoría se confirma en la misma transacción que el cambio: si falla, tampoco se confirma el cambio. |
| Desactivación | Antes de aplicarla se informa el recuento de servicios afectados y se exige una confirmación temporal vinculada al operador, la clasificación, su versión y la revisión de la oferta; vence a los cinco minutos y se consume en la misma transacción. |
| Escrituras de 002 | Exigen `Origin` con el origen HTTPS configurado e `Idempotency-Key`, y rechazan propiedades de identidad (`cuentaId`, `rol`, `activa`). Las respuestas llevan `Cache-Control: no-store`. |

## 7. Portafolio, imágenes y protección de datos (002)

- **Datos públicos por lista explícita.** Las consultas públicas proyectan solo campos permitidos: no exponen correo, documento, teléfono, dirección exacta ni datos privados de la cuenta. Un recurso ajeno o no visible responde 404, no 403.
- **Imágenes.** Se valida el formato real (JPG, PNG o WEBP), el tamaño y las dimensiones, se aplica la orientación, se recodifica a WebP y se omiten EXIF, GPS, XMP e IPTC. El bucket es privado, con credenciales y espacio lógico exclusivos de la 002; el enlace público pasa por el servidor, que comprueba en PostgreSQL que la foto siga asociada a un trabajo publicable. Una foto eliminada deja de servirse de inmediato y su objeto se purga después de forma idempotente.
- **Sanitización de textos.** Los textos se validan como texto plano, sin caracteres de control ni marcado ejecutable.
- **Registros.** Los logs guardan operación y resultado agregado; no incluyen filtros personales, cuerpos ni identificadores protegidos.
- **Privacidad del respaldo de la 002.** El manifiesto privado enlaza el volcado de PostgreSQL con el inventario de objetos del mismo corte; los artefactos del respaldo se cifran con una clave que vive fuera del repositorio y el directorio del respaldo debe estar fuera de él. Ninguna credencial aparece en procesos, argumentos, registros ni artefactos. La restauración se hace solo en destinos nuevos y mantiene cerrada la puerta de arranque hasta validar todo; después se asigna un espacio de claves de Redis nuevo. Los respaldos y sus claves contienen datos de la plataforma y se custodian como tales.
- **Redis.** Solo contiene datos públicos de lectura; permisos, sesiones y datos privados nunca se guardan en caché.

## 8. Solicitudes y cotizaciones (003)

El acceso de un prestador a una solicitud es la **unión de tres títulos independientes** (FR-324): (a) ser destinatario de una dirigida, (b) ser compatible con una publicada ABIERTA (servicio publicado y elegible cuya categoría coincide y cobertura del distrito; la especialidad declarada no basta, FR-334) o (c) ser autor de una cotización no retirada. El servidor decide por la identidad de la sesión, nunca por el cuerpo. Una cuenta con ambos perfiles se evalúa según su papel en cada operación. «Autor retirado» es quien retiró su cotización y no tiene otro título: conserva solo la lectura de su propia cotización y de su hilo.

| Operación | Visitante | Cliente dueño | Destinatario (a) | Compatible (b) | Autor no retirado (c) | Autor retirado | Otra cuenta |
|---|---|---|---|---|---|---|---|
| Crear, editar y cerrar solicitud propia | No | Sí | No | No | No | No | No |
| Ver un borrador | No | Sí | No | No | No | No | No |
| Ver dirigida ABIERTA | No | Sí | Sí | n/a | n/a | No | No |
| Ver dirigida CERRADA | No | Sí | Sí, lectura | n/a | n/a | No | No |
| Ver publicada ABIERTA | No | Sí | n/a | Sí | Sí | No | No |
| Ver publicada CERRADA | No | Sí | n/a | No | Sí, lectura | No | No |
| Fotografías de una dirigida (abierta o cerrada) | No | Sí | Sí | n/a | n/a | No | No |
| Fotografías de una publicada ABIERTA | No | Sí | n/a | Solo con permiso vigente | Solo con permiso vigente | No | No |
| Fotografías de una publicada CERRADA | No | Sí | n/a | No | Solo con permiso vigente | No | No |
| Versiones de trabajo (historial autorizado) | No | Sí | Sí | Solo la versión vigente, si está ABIERTA | Sí | No | No |
| Bitácora completa | No | Sí | No | No | No | No | No |
| Cotizar una solicitud ABIERTA | No | No | Sí | Sí | No (ya cotizó) | No | No |
| Actualizar o retirar su cotización (solicitud ABIERTA) | No | No | Su cotización | Su cotización | Su cotización | No | No |
| Leer su propia cotización y sus versiones | No | No | Sí | Sí | Sí | Sí, solo la suya | No |
| Preguntar y responder aclaraciones de una cotización | No | Sí, en las de su solicitud | Autor | Autor | Autor | Lectura de su hilo | No |
| Listar y comparar cotizaciones de una solicitud | No | Sí, de la suya | No | No | No | No | No |

«n/a» indica que el título no aplica a ese tipo de solicitud.

**Fotografías de solicitudes.** Se guardan en el bucket privado y solo se entregan por la API con sesión y autorización por archivo; no hay direcciones públicas ni firmadas (FR-323). En una publicada, el cliente decide si las comparte; **revocar el permiso surte efecto en la siguiente petición para todos los prestadores**, incluidos quienes ya cotizaron, y volver a compartir lo restablece. Sin permiso, un prestador solo ve que existen fotografías no compartidas. Una fotografía solo es accesible si está `CONFIRMADO` (el dueño ve también las `PREPARADO` vigentes). Se recodifican a WebP sin metadatos.

**Solicitud cerrada.** Una solicitud `CERRADA` es terminal. El destinatario de una dirigida conserva la lectura; el autor de una cotización no retirada conserva la lectura de la publicada cerrada (título c); un compatible sin cotización la pierde. Las escrituras sobre una cerrada se rechazan con 409 `SOLICITUD_NO_ABIERTA` sin cambiar datos, y el hilo de aclaraciones pasa a solo lectura.

**Respuestas.** Un recurso ajeno, o al que el solicitante no tiene título, responde **404 `RECURSO_NO_DISPONIBLE`** con el mismo cuerpo que un identificador inexistente; la falta de perfil responde 403 `SIN_PERMISO` y la falta de sesión 401. Ninguna respuesta incluye correo, teléfono, cuentas ni datos de contacto de la otra parte. El nombre público del autor lo recibe solo el cliente dueño dentro de su propia solicitud. Un rechazo no modifica datos.

**Verificación (PR04).** `seguridad-end-to-end.spec.ts` de la 003 ejecuta 320 celdas (8 identidades por 40 filas que cubren las 18 operaciones) con PostgreSQL y Garage reales, y compara antes y después 10 tablas y los objetos de almacenamiento. Demuestra los casos evaluados, no la ausencia de cualquier vulnerabilidad.

## 9. Contratación (004)

**Quién puede qué.** Elegir (`POST /contrataciones/aceptaciones`) lo hace solo el cliente dueño de la solicitud, sobre una cotización definitiva, vigente, sin selección pendiente y no propia. Confirmar y rechazar son del prestador autor de la cotización; retirar, del cliente dueño; leer, de los dos participantes y solo de sus propias contrataciones. La sesión se comprueba en cada operación y el papel (cliente o prestador) sale de la contratación, no del navegador: una cuenta con ambos perfiles actúa solo en el papel que le corresponde en cada contratación y nunca sobre su propia cotización (422 `COTIZACION_PROPIA`).

**Respuestas.** Sin sesión, 401; con un perfil que no corresponde, 403 `SIN_PERMISO`; una contratación o cotización ajena responde **404 `RECURSO_NO_DISPONIBLE`** con el mismo cuerpo que un identificador inexistente. Ninguna respuesta incluye correo, teléfono ni identificadores de cuenta de la otra parte; el cliente recibe el nombre público del prestador y el prestador no recibe datos del cliente. El historial expone el **rol** del actor, nunca su cuenta.

**Integridad.** Las mutaciones exigen `Origin` y `Idempotency-Key`; la validación de forma precede a cualquier efecto (cuerpos con campos de más, identificadores inválidos y origen ausente se rechazan sin tocar datos). El plazo de respuesta se calcula y se comprueba en el servidor con su propio reloj: la pantalla solo lo muestra. La regla de una sola contratación activa por solicitud la sostiene el índice único parcial de la base de datos, no solo la consulta previa; los disparadores impiden borrar, reabrir estados terminales o alterar los términos aceptados y el historial.

**Privacidad de los avisos.** Los avisos de la 004 guardan solo identificadores (destinatario, solicitud, contratación) y el tipo; **no incluyen texto libre, correo ni datos personales**, y solo se registran: no se entregan (006).

**Verificación.** `permisos-avisos.spec.ts` y `api-publicas-003.spec.ts` comprueban la matriz de permisos, el 404 indistinguible y la ausencia de datos de contacto con PostgreSQL real; `concurrencia.spec.ts`, `carreras.spec.ts` e `idempotencia-atomicidad.spec.ts`, las carreras, la idempotencia y la atomicidad. Demuestran los casos evaluados, no la ausencia de cualquier vulnerabilidad. La matriz completa está en [`specs/004-contratacion/evidencia/matriz-de-seguridad.md`](../../specs/004-contratacion/evidencia/matriz-de-seguridad.md).

## 10. Finalización y conformidad (005)

**Quién puede qué.** Solicitar el cierre es del prestador autor de la contratación `CONFIRMADA`; registrar observaciones, resolverlas y dar la conformidad son solo del cliente dueño; atender una observación, del prestador; leer el seguimiento, de los dos participantes. El papel sale de la contratación y no del navegador, y la sesión se vuelve a comprobar dentro de la transacción de cada escritura.

**Respuestas.** Una persona que no participa recibe el mismo 404 `RECURSO_NO_DISPONIBLE` que ante un identificador inexistente; un participante con el papel equivocado recibe 403 `SIN_PERMISO`. Ninguna respuesta incluye correos, teléfonos ni identificadores de cuenta; las observaciones exponen el **papel** del autor, nunca su cuenta.

**Integridad.** Las mutaciones exigen `Origin`, `Idempotency-Key` y la versión vigente; la validación de forma (texto de 10 a 1000 caracteres, sin HTML ni caracteres de control, sin propiedades de más) precede a todo efecto. La imposibilidad de dar la conformidad con observaciones abiertas, el texto inmutable de cada observación, la finalización atómica con la solicitud `COMPLETADA` y la inmutabilidad de los términos las sostienen disparadores y restricciones de PostgreSQL, no solo el código. El orden de bloqueo es solicitud, cotización, contratación y observaciones, y los conflictos se reintentan de forma acotada.

**Privacidad de los avisos.** Los cuatro avisos de la 005 guardan solo identificadores (destinatario, solicitud, contratación y, en su caso, observación) y el tipo; no incluyen el texto de las observaciones ni de las respuestas, y solo se registran: su entrega es de la 006.

**Verificación.** `permisos.spec.ts` y `lecturas.spec.ts` (matriz de permisos, 404 indistinguible, privacidad), `concurrencia.spec.ts`, `idempotencia-atomicidad.spec.ts`, `solicitud-completada.spec.ts` y `avisos.spec.ts`, con PostgreSQL real, y las pruebas de Playwright de errores y permisos. Demuestran los casos evaluados, no la ausencia de cualquier vulnerabilidad. El texto de las observaciones se muestra como texto plano (React lo escapa), nunca como HTML.

### Frontera con la funcionalidad 012

La 002 solo cubre RF39 y la auditoría de sus operaciones. Quedan para la 012: el flujo de verificación de prestadores (RF07 y RF41), el panel y los reportes administrativos, las restricciones de cuentas y el alcance completo de RF45. Mientras la fuente de verificaciones no exista, el perfil público muestra el aviso «Verificaciones aún no disponibles».

---

[Índice del proyecto](../../README.md)
