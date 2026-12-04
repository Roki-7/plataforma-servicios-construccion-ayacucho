# Diseño de la API REST

La aplicación web se comunica con el backend solo mediante esta API (RC06, ADR-003). Este documento fija las convenciones y la lista de recursos por módulo. Cada funcionalidad de Spec Kit detalla sus contratos en `specs/<funcionalidad>/contracts/`.

## 1. Convenciones

| Tema | Regla |
|---|---|
| Base | Todas las rutas empiezan por `/api/v1`. |
| Formato | JSON en peticiones y respuestas, con nombres en español y estilo `camelCase`. |
| Recursos | Sustantivos en plural: `/solicitudes`, `/cotizaciones`. Las acciones que cambian un estado se expresan como subrecurso: `/contrataciones/{id}/confirmacion`. |
| Autenticación | Cabecera `Authorization: Bearer <token>`; la renovación usa una cookie `httpOnly`. |
| Idempotencia | Las operaciones críticas exigen la cabecera `Idempotency-Key`. |
| Concurrencia | Las modificaciones envían la versión que el usuario consultó; si cambió, se responde 409. |
| Paginación | `?pagina=1&tamano=20`; la respuesta incluye `total` y `pagina`. En la 002 `tamano` admite de 1 a 50 (20 por defecto) y `pagina` empieza en 1. |
| Escrituras de 002 | Exigen `Origin` con el origen HTTPS configurado y `Idempotency-Key`; las modificaciones envían la versión esperada. Todas las respuestas de 002 llevan `Cache-Control: no-store`. |
| Entradas estrictas | Las consultas rechazan parámetros desconocidos o repetidos con 400, y los cuerpos rechazan propiedades no declaradas (por ejemplo `cuentaId`, `rol` o `activa`). |
| Fechas e importes | Fechas en ISO 8601 (UTC). Importes en céntimos y moneda `PEN`. |
| Errores | Cuerpo `{ "codigo", "mensaje", "detalles" }` con un código estable. |

| Estado HTTP | Uso |
|---|---|
| 200 / 201 / 204 | Consulta correcta / recurso creado / acción sin contenido |
| 400 | Datos con formato inválido o falta una cabecera obligatoria |
| 401 | Sin sesión o sesión vencida |
| 403 | Sin permiso o sin participación en la operación |
| 404 | El recurso no existe o no es visible para el usuario |
| 409 | Conflicto: versión desactualizada, contratación activa, clave reutilizada, confirmación u impacto obsoletos, nombre de clasificación en uso |
| 422 | Regla de negocio incumplida |
| 429 | Demasiados intentos |
| 413 | Cuerpo o archivo demasiado grande (`CUERPO_DEMASIADO_GRANDE`, `ARCHIVO_DEMASIADO_GRANDE`) |
| 500 / 503 | Error inesperado / dependencia necesaria no disponible (`DEPENDENCIA_NO_DISPONIBLE`) |

## 2. Endpoints por módulo

### Usuarios y acceso

| Método y ruta | Descripción | RF |
|---|---|---|
| `POST /cuentas` | Crear una cuenta de cliente o prestador | RF01 |
| `POST /sesiones` · `DELETE /sesiones/actual` | Iniciar y cerrar sesión | RF02 |
| `POST /sesiones/renovacion` · `GET /sesiones/csrf` | Renovar la sesión y obtener el token CSRF de la cookie de renovación | RF02 |
| `POST /sesiones/reautenticacion` | Acreditar la contraseña en la sesión (autenticación reciente, hasta 300 s) | RF02, RF05 |
| `POST /recuperaciones` · `POST /recuperaciones/{token}` | Pedir y usar el enlace de recuperación | RF03 |
| `GET /perfil` · `PATCH /perfil` | Consultar y actualizar el perfil propio | RF05 |
| `POST /perfil/perfiles` | Añadir el perfil faltante (cliente o prestador) con confirmación explícita. No concede verificación ni administración | RF01, RF04 |
| `POST /perfil/cambios-correo` · `POST /perfil/cambios-correo/{token}/confirmacion` | Solicitar y confirmar el cambio de correo de acceso | RF05 |
| `POST /perfil/cambios-contrasena` | Cambiar la contraseña con la contraseña actual | RF03, RF05 |
| `POST /perfil/fotografias` · `GET /perfil/fotografias/{fotografiaId}` | Cargar y leer la fotografía privada del titular | RF05 |
| `GET /salud` | Comprobar disponibilidad (soporte operativo, sin datos privados) | — |

Las 17 operaciones de esta tabla coinciden con el OpenAPI versionado de 001. 001 no define rutas ni roles administrativos: el registro y la edición rechazan `administrador`, `rol`, `permisos` e identificadores (CA-AUT-04, CA-AUT-07).

### Prestadores (002)

| Método y ruta | Descripción | RF |
|---|---|---|
| `GET /prestadores/perfil` · `PUT /prestadores/perfil` | Consultar y registrar o actualizar el perfil profesional propio (especialidades, experiencia, zonas y disponibilidad declarada). El alta usa `version: 0` | RF06 |
| `POST /prestadores/perfil/trabajos` · `PATCH /prestadores/perfil/trabajos/{trabajoId}` | Agregar y editar trabajos anteriores (hasta 10 por perfil) | RF06 |
| `POST /prestadores/perfil/trabajos/{trabajoId}/fotografias` · `PUT …/{fotografiaId}` · `DELETE …/{fotografiaId}?version=` | Agregar, reemplazar y eliminar fotos de un trabajo (4 por trabajo, 40 por prestador) | RF06 |
| `GET /prestadores/{prestadorId}/trabajos/{trabajoId}/fotografias/{fotografiaId}` | Fotografía pública saneada; 404 si deja de ser publicable | RF10 |
| `GET /prestadores` | Buscar prestadores visibles con filtros | RF09 |
| `GET /prestadores/{prestadorId}` | Perfil público con portafolio, servicios visibles paginados y avisos | RF10 |
| `POST /prestadores/verificacion` | Presentar documentos de verificación (**012**, fuera de la 002) | RF07 |

### Catálogo y búsqueda (002)

| Método y ruta | Descripción | RF |
|---|---|---|
| `GET /servicios` | Buscar servicios visibles con filtros | RF09 |
| `GET /servicios/{servicioId}` | Detalle público, sujeto a visibilidad vigente (404 si no está visible) | RF10 |
| `POST /servicios` | Publicar un servicio propio; nace PUBLICADO | RF08 |
| `GET /servicios/mios` | Listar los servicios propios en los tres estados | RF08 |
| `PATCH /servicios/{servicioId}` | Editar un servicio PUBLICADO o PAUSADO | RF08 |
| `POST /servicios/{servicioId}/transiciones` | Pausar, reactivar o retirar | RF08 |
| `GET /categorias` | Categorías y subcategorías efectivamente activas | RF39 |
| `POST /busquedas/interpretacion` | Interpretar una necesidad con IA (**posterior**, fuera de la 002) | RF11 |

**Filtros reales de la 002** (`GET /servicios` y `GET /prestadores`): `categoria` (UUID; si es una categoría padre incluye sus subcategorías efectivamente activas), `especialidad` (UUID), `distrito` (uno de los cinco distritos admitidos), `disponibilidad` (`true` o `false`, declarada por el prestador), `pagina` y `tamano`. **El filtro por calificación no existe todavía**: depende de las calificaciones de la funcionalidad 011 y hoy se rechaza con 400 como parámetro desconocido. El perfil público muestra los avisos «Calificaciones aún no disponibles» y «Verificaciones aún no disponibles» mientras falten las fuentes de 011 y 012.

**Fotografías.** El cuerpo es JSON con el tipo de contenido (`image/jpeg`, `image/png` o `image/webp`) y la imagen en base64. El transporte admite hasta 14 000 000 bytes, la imagen decodificada hasta 10 000 000 bytes y cada dimensión hasta 4 096 píxeles. El servidor valida el formato real, elimina los metadatos y publica una imagen WebP saneada de hasta 1 600 px por lado; el almacenamiento es un bucket privado accesible solo por el servidor. Los excesos responden 413 y las imágenes inválidas, 422.

### Solicitudes y cotizaciones (003)

Dieciocho operaciones bajo `/api/v1`, todas protegidas por el Bearer de la 001 y ninguna pública. Las mutaciones exigen `Origin` con el origen HTTPS configurado e `Idempotency-Key`. Contrato normativo: `specs/003-solicitudes-y-cotizaciones/contracts/openapi.json` (espejo ejecutable `tecnologia/backend/contracts/solicitudes-cotizaciones.openapi.json`, idéntico byte a byte).

| Método y ruta | Descripción | Acceso | RF |
|---|---|---|---|
| `POST /solicitudes` | Crear una solicitud (nace en borrador; solo `tipo` es obligatorio) | Cliente | RF12 |
| `GET /solicitudes` | Listar las solicitudes propias (`rol=cliente`, por defecto) o, con `rol=prestador`, las dirigidas al prestador en cualquier estado salvo borrador y aquellas donde tiene una cotización no retirada. Filtro `estado` | Cliente o prestador | RF12, RF14 |
| `GET /solicitudes/oportunidades` | Publicadas compatibles y dirigidas, solo ABIERTAS | Prestador | RF14 |
| `GET /solicitudes/{solicitudId}` | Vista privada (dueño) o visible (prestador con título); 404 sin título | Dueño o prestador con título | RF12, RF14 |
| `PATCH /solicitudes/{solicitudId}` | Editar con la versión de control (`version`) | Dueño | RF13 |
| `POST /solicitudes/{solicitudId}/publicacion` | Publicar: queda ABIERTA con la versión de trabajo 1 | Dueño | RF12 |
| `POST /solicitudes/{solicitudId}/cierre` | Cerrar | Dueño | RF13 |
| `GET /solicitudes/{solicitudId}/historial?tipo=versiones\|bitacora` | Versiones de trabajo (dueño, destinatario y autores no retirados) o bitácora (solo el dueño) | Según el tipo | RF13 |
| `POST /solicitudes/{solicitudId}/archivos` | Cargar una fotografía (una por petición, hasta 10 000 000 bytes decodificados, recodificada a WebP sin metadatos) | Dueño | RF12 |
| `GET /solicitudes/{solicitudId}/archivos/{archivoId}` | Fotografía saneada, solo por la API y según la política de fotografías; 404 sin permiso | Dueño o prestador con título | RF12 |
| `POST /solicitudes/{solicitudId}/cotizaciones` | Enviar una cotización | Prestador compatible o destinatario | RF17 |
| `GET /solicitudes/{solicitudId}/cotizaciones` | Cotizaciones recibidas, paginadas y sin clasificación de «mejor». Con `ids` (hasta 10), vista de comparación | Dueño | RF19 |
| `GET /cotizaciones` | Cotizaciones propias | Prestador | RF17 |
| `GET /cotizaciones/{cotizacionId}` | Cotización con todas sus versiones | Autor y dueño de la solicitud | RF17 |
| `POST /cotizaciones/{cotizacionId}/versiones` | Actualizar: crea una versión nueva (`versionCotizacion`) | Autor | RF18 |
| `POST /cotizaciones/{cotizacionId}/retiro` | Retirar | Autor | RF18 |
| `POST /cotizaciones/{cotizacionId}/aclaraciones` | Escribir una aclaración (hasta 1 000 caracteres y 20 por hilo) | Dueño o autor | RF18 |
| `GET /cotizaciones/{cotizacionId}/aclaraciones` | Leer el hilo | Dueño o autor | RF18 |

**Visitas (RF16)** pertenecen a la 008 y no existen todavía: `POST /solicitudes/{id}/visitas` y `POST /visitas/{id}/confirmacion` siguen siendo diseño.

**Parámetros y versiones.** `pagina` desde 1 y `tamano` hasta 50, con orden determinista y total de la misma lectura. El historial y la bitácora comparten operación (`tipo`). La comparación usa `ids` sobre el listado de cotizaciones. La localización de una dirigida cerrada usa `rol=prestador`. Tres versiones distintas: **`version`** (control de las modificaciones de la solicitud, 409 `VERSION_DESACTUALIZADA`), **`versionTrabajo`** (la que una cotización revisó, 409 `SOLICITUD_MODIFICADA` si cambió) y **`versionCotizacion`** (protege la actualización y el retiro).

**Códigos de error de la 003** (cuerpo `{ codigo, mensaje, detalles }`): 400 `DATOS_INVALIDOS`, `PROPIEDAD_NO_ADMITIDA`, `CABECERA_REQUERIDA`; 401 `NO_AUTENTICADO`, `SESION_NO_VALIDA`; 403 `SIN_PERMISO`, `ORIGEN_NO_ADMITIDO`; 404 `RECURSO_NO_DISPONIBLE` (también sin título, sin revelar la existencia); 409 `VERSION_DESACTUALIZADA`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `SOLICITUD_MODIFICADA`, `SOLICITUD_NO_ABIERTA`, `COTIZACION_EXISTENTE`, `COTIZACION_RETIRADA`, `CONFLICTO_CONCURRENTE`; 413 `ARCHIVO_DEMASIADO_GRANDE`, `CUERPO_DEMASIADO_GRANDE`; 422 `SOLICITUD_INCOMPLETA`, `COTIZACION_INCOMPLETA`, `CAMPO_NO_MODIFICABLE`, `COTIZACION_PROPIA`, `DATOS_PERSONALES_EN_TEXTO`, `LIMITE_ARCHIVOS`, `ARCHIVO_NO_LISTO`, `ARCHIVO_EXPIRADO`, `IMAGEN_FORMATO_NO_ADMITIDO`, `LIMITE_ACLARACIONES`, `LIMITE_COMPARACION` y los de validación de destinatario y fechas del contrato; 503 `DEPENDENCIA_NO_DISPONIBLE`. La lista completa está en `contracts/README.md`.

**Límites.** La 003 no ofrece selección, aceptación ni contratación (004) ni entrega o lectura de avisos (006): el aviso solo se registra y nunca se afirma como enviado. `motivosNoAceptable` vacío no significa que una cotización pueda aceptarse.

### Contratación (004)

Siete operaciones bajo `/api/v1/contrataciones`, todas protegidas por el Bearer de la 001 y ninguna pública. Las mutaciones exigen `Origin` con el origen HTTPS configurado e `Idempotency-Key` (un UUID por intención; repetir la misma clave con el mismo contenido devuelve la misma respuesta sin repetir efectos, y con otro contenido responde 409 `CLAVE_IDEMPOTENCIA_REUTILIZADA`). Contrato normativo: [`specs/004-contratacion/contracts/openapi.json`](../../specs/004-contratacion/contracts/openapi.json), con espejo idéntico en `tecnologia/backend/contracts/contratacion.openapi.json`.

| Método y ruta | Descripción | Quién | RF |
|---|---|---|---|
| `POST /contrataciones/aceptaciones` | Elegir una cotización definitiva: crea una selección `EN_CONFIRMACION` con plazo (el menor entre 24 h y la vigencia de la cotización) y deja la cotización con `seleccionPendiente`. 201 | Cliente dueño de la solicitud | RF20 |
| `POST /contrataciones/{contratacionId}/confirmacion` | Confirmar: la contratación pasa a `CONFIRMADA`, la cotización a `SELECCIONADA`, las demás a `NO_SELECCIONADA` y la solicitud a `CONTRATADA`, todo en una transacción | Prestador autor de la cotización | RF21 |
| `POST /contrataciones/{contratacionId}/rechazo` | Rechazar: la contratación pasa a `RECHAZADA`; la cotización vuelve a ser elegible mientras esté vigente | Prestador autor | RF21 |
| `POST /contrataciones/{contratacionId}/retiro` | Retirar la selección pendiente: `CANCELADA` con causa `SELECCION_RETIRADA` | Cliente dueño | RF21 |
| `GET /contrataciones` | Mis contrataciones (filtros `rol`, `estado`; paginación con orden estable) | Cliente o prestador, solo las propias | RF26 |
| `GET /contrataciones/{contratacionId}` | Detalle con términos aceptados, plazo y `acciones` permitidas ahora | Participante | RF26 |
| `GET /contrataciones/{contratacionId}/historial` | Historial de transiciones con actor, causa y fecha | Participante | RF26 |

**Retiro frente a cancelación.** *Retirar* (`/retiro`) es la acción del cliente sobre una selección **pendiente**. La *cancelación* de una contratación ya confirmada es otra operación y no existe en la 004 (D-05, de la 011). Además, una selección pendiente se cancela sola, con causa `SOLICITUD_EDITADA` o `SOLICITUD_CERRADA`, cuando el cliente edita con un cambio relevante o cierra la solicitud (el actor registrado es el cliente).

**Reglas de acceso.** Una contratación solo la ven y operan sus dos participantes: la persona que no participa recibe el mismo 404 `RECURSO_NO_DISPONIBLE` que ante un identificador inexistente. Ninguna respuesta incluye correos, teléfonos ni identificadores de cuenta; el cliente recibe el nombre público del prestador y el prestador no recibe datos del cliente.

**Códigos de error de la 004** (cuerpo `{ codigo, mensaje, detalles }`): 400 `DATOS_INVALIDOS`, `PROPIEDAD_NO_ADMITIDA`, `CABECERA_REQUERIDA`; 401 `NO_AUTENTICADO`, `SESION_NO_VALIDA`; 403 `SIN_PERMISO`, `ORIGEN_NO_ADMITIDO`; 404 `RECURSO_NO_DISPONIBLE`; 409 `VERSION_DESACTUALIZADA`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `CONTRATACION_ACTIVA_EXISTENTE`, `SELECCION_NO_PENDIENTE`, `SELECCION_VENCIDA`, `SOLICITUD_NO_ABIERTA`, `CONFLICTO_CONCURRENTE`; 413 `CUERPO_DEMASIADO_GRANDE`; 422 `COTIZACION_NO_ACEPTABLE` (con los motivos en `detalles`), `COTIZACION_PROPIA`; 503 `DEPENDENCIA_NO_DISPONIBLE`.

**Cambios aditivos en la 003.** Las lecturas de cotizaciones añaden `seleccionPendiente` y los estados `SELECCIONADA` y `NO_SELECCIONADA`; las solicitudes añaden el estado `CONTRATADA`; actualizar o retirar una cotización con selección pendiente o seleccionada responde 409 `COTIZACION_BLOQUEADA`. Ninguna operación de la 003 cambia de ruta ni de método.

**Límites.** Los avisos de la 004 solo se **registran** (un aviso por destinatario, solo identificadores): su entrega, visualización y lectura son de la 006 y nunca se afirma que se enviaron (D-02). No hay aceptación directa (D-01), seguimiento más allá del estado (D-03), resumen ni documento (D-04) ni cancelación de una contratación confirmada (D-05). Detalle en [`excepciones.md`](../../specs/004-contratacion/excepciones.md).

### Finalización y conformidad (005)

Seis operaciones bajo `/api/v1/contrataciones`, todas protegidas por el Bearer de la 001 y ninguna pública. Las mutaciones exigen `Origin` con el origen HTTPS configurado e `Idempotency-Key`; las respuestas con datos de negocio llevan `Cache-Control: no-store`. El contrato es `specs/005-finalizacion-conformidad/contracts/openapi.json` (operationIds terminados en `005`).

| Método y ruta | Descripción | Quién | RF |
|---|---|---|---|
| `POST /contrataciones/{contratacionId}/cierre` | Solicitar el cierre: `CONFIRMADA` → `CIERRE_SOLICITADO` (versión obligatoria) | Prestador autor | RF30 |
| `POST /contrataciones/{contratacionId}/observaciones` | Registrar una observación inmutable (texto de 10 a 1000 caracteres, hasta 10 abiertas a la vez). 201 | Cliente dueño | RF31 |
| `GET /contrataciones/{contratacionId}/observaciones` | Seguimiento: estado, papel, acciones permitidas ahora, resumen y observaciones numeradas con paginación (`pagina`, `tamano`) | Participante | RF31 |
| `POST /contrataciones/{contratacionId}/observaciones/{observacionId}/respuesta` | Atender: la observación pasa de `ABIERTA` a `ATENDIDA` con la respuesta | Prestador autor | RF31 |
| `POST /contrataciones/{contratacionId}/observaciones/{observacionId}/resolucion` | Resolver una observación atendida (resolución `CLIENTE`) | Cliente dueño | RF31 |
| `POST /contrataciones/{contratacionId}/conformidad` | Dar la conformidad: `FINALIZADA` y solicitud `COMPLETADA` en una transacción; las observaciones `ATENDIDA` quedan resueltas con resolución `CONFORMIDAD` | Cliente dueño | RF32 |

**Reglas.** Las observaciones mantienen la contratación en `CIERRE_SOLICITADO`; la conformidad es imposible mientras haya alguna `ABIERTA` (409 `OBSERVACIONES_ABIERTAS`); no hay cierre automático por silencio ni límite total de observaciones. Una contratación `FINALIZADA` y su solicitud `COMPLETADA` son de solo lectura y no admiten contrataciones nuevas.

**Texto.** Observaciones y respuestas son texto plano de 10 a 1000 caracteres: el marcado HTML (un `<` seguido de una letra, `/`, `!` o `?`) se rechaza con 400 `DATOS_INVALIDOS` sin reflejar el valor, como en 002 y 003.

**Acceso.** Una persona que no participa recibe el mismo 404 `RECURSO_NO_DISPONIBLE` que ante un identificador inexistente; un participante con el papel equivocado recibe 403 `SIN_PERMISO`. Ninguna respuesta incluye correos, teléfonos ni identificadores de cuenta.

**Códigos de error de la 005** (cuerpo `{ codigo, mensaje, detalles }`): 400 `DATOS_INVALIDOS`, `CABECERA_REQUERIDA`; 401 `NO_AUTENTICADO`; 403 `SIN_PERMISO`, `ORIGEN_NO_ADMITIDO`; 404 `RECURSO_NO_DISPONIBLE`; 409 `VERSION_DESACTUALIZADA`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `ESTADO_INCOMPATIBLE`, `OBSERVACIONES_ABIERTAS`, `OBSERVACION_NO_ABIERTA`, `OBSERVACION_NO_ATENDIDA`, `CONFLICTO_CONCURRENTE`; 413 `CUERPO_DEMASIADO_GRANDE`; 422 `LIMITE_DE_OBSERVACIONES`; 503 `DEPENDENCIA_NO_DISPONIBLE`.

**Cambios aditivos en la 003 y la 004.** La contratación añade los estados `CIERRE_SOLICITADO` y `FINALIZADA` y la solicitud añade `COMPLETADA`; `CONFIRMADA` deja de ser terminal. No cambia ninguna operación anterior ni su ruta.

**Límites.** Los avisos de la 005 (cierre solicitado, observación registrada, observación atendida y contratación finalizada) solo se **registran**, con identificadores: su entrega es de la 006. No hay avances ni pagos (009/010), calificaciones (012), cancelación (011) ni `EN_EJECUCION`.

### Contrataciones y acuerdos

Las operaciones de aceptación, confirmación, rechazo, retiro y consulta están **implementadas en la 004** (sección anterior). Siguen planificadas las demás:

| Método y ruta | Descripción | RF |
|---|---|---|
| `GET /contrataciones/{id}/acuerdo` | Versión vigente del acuerdo | RF23 |
| `POST /contrataciones/{id}/cambios` · `POST /cambios/{id}/aceptacion` | Proponer y aceptar cambios | RF25 |
| `POST /contrataciones/{id}/cancelaciones` | Proponer una cancelación | RF33 |

### Avances y pagos registrados (planificado)

| Método y ruta | Descripción | RF |
|---|---|---|
| `POST /contrataciones/{id}/avances` | Registrar avances y fotos | RF27 |
| `POST /contrataciones/{id}/pagos` · `POST /pagos/{id}/respuesta` | Registrar y confirmar pagos directos | RF28, RF29 |

### Calificaciones, Notificaciones y Administración

| Método y ruta | Descripción | RF |
|---|---|---|
| `POST /contrataciones/{id}/calificacion` | Calificar un trabajo finalizado | RF34 |
| `GET /avisos` · `PATCH /avisos/{id}` | Consultar y marcar avisos | RF35 |
| `GET /historial` | Historial de operaciones propias | RF36 |
| `POST /incidencias` · `GET /incidencias/{id}` | Reportar y consultar problemas | RF37, RF38 |
| `GET /admin/categorias` · `POST /admin/categorias` · `PATCH /admin/categorias/{categoriaId}` | Listar (estado propio, efectivo y versión), crear (nace inactiva) y renombrar clasificaciones; el nombre debe ser único entre hermanas (409 `NOMBRE_CLASIFICACION_EN_USO`) | RF39 |
| `POST /admin/categorias/{categoriaId}/previsualizaciones-desactivacion` · `POST …/desactivaciones` · `POST …/activaciones` | Informar el impacto, confirmar la desactivación (con evidencia temporal) y activar | RF39 |
| `PATCH /admin/cuentas/{id}` | Restringir o suspender cuentas | RF40 |
| `POST /admin/verificaciones/{id}/resultado` | Aprobar o rechazar una verificación | RF41 |
| `GET /admin/reportes` | Reportes de actividad | RF44 |

## 3. Reglas de contrato

- La API valida identidad, permisos y datos aunque la interfaz ya los haya comprobado.
- Un recurso que pertenece a otra persona responde 404, no 403, cuando revelar su existencia expondría información privada.
- Los contratos se documentan en OpenAPI dentro de cada funcionalidad de `specs/` y se prueban automáticamente.
- Un cambio incompatible en un contrato exige una nueva versión de la ruta (`/api/v2`).

### Composición de la 001 y la 002 en `/api/v1`

El arranque completo publica **40 operaciones en un solo monolito NestJS**: las **17** de la 001 y las **23** de la 002. La 002 es **aditiva**: no cambia ninguna operación de la 001, rechaza colisiones de `operationId` y de ruta y usa el mismo adaptador HTTP de validación. Los contratos de partida son [001](../../specs/001-usuarios-y-acceso/contracts/openapi.json) y [002](../../specs/002-prestadores-y-catalogo/contracts/openapi.json) (con su espejo en `tecnologia/backend/contracts/`). La composición base sin la 002 conserva sus 17 operaciones.

**Precedencia de rutas.** Las rutas literales se registran antes que las de parámetro: `/prestadores/perfil` antes de `/prestadores/{prestadorId}` y `/servicios/mios` antes de `/servicios/{servicioId}`. La aplicación comprueba el orden al arrancar.

**Seguridad.** Las operaciones protegidas usan el Bearer opaco de la 001; las de gestión de categorías exigen además el permiso vigente de RF39, que se comprueba en cada operación. El alta y la revocación de ese permiso no tienen ruta HTTP: pertenecen a un procedimiento operativo interno.

**Errores de la 002.** Cuerpo `{ codigo, mensaje, detalles }` con códigos estables: 400 `DATOS_INVALIDOS` y `PROPIEDAD_NO_ADMITIDA`; 401 `NO_AUTENTICADO` o `SESION_NO_VALIDA`; 403 `SIN_PERMISO` u `ORIGEN_NO_ADMITIDO`; 404 `RECURSO_NO_DISPONIBLE` (también para recursos ajenos o no visibles); 409 `VERSION_DESACTUALIZADA`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `CONFIRMACION_NO_VALIDA`, `IMPACTO_DESACTUALIZADO` y `NOMBRE_CLASIFICACION_EN_USO`; 413 `CUERPO_DEMASIADO_GRANDE` o `ARCHIVO_DEMASIADO_GRANDE`; 422 reglas de negocio (jerarquía, estado, cuota, formato); 503 `DEPENDENCIA_NO_DISPONIBLE`. Redis caído no produce error: se consulta PostgreSQL.

### Avisos y notificaciones (006)

Tres operaciones bajo `/api/v1/avisos`, todas protegidas por el Bearer de la 001 y ninguna pública. Solo lectura y marcado de lectura propia; no hay creación por HTTP (los avisos nacen en el servidor, en la misma transacción que el hecho de negocio). Las respuestas llevan `Cache-Control: no-store`. El contrato es `specs/006-notificaciones/contracts/openapi.json` (espejo idéntico en `tecnologia/backend/contracts/notificaciones.openapi.json`).

| Operación | Propósito | Quién | RF |
|---|---|---|---|
| `GET /avisos` | Bandeja propia con filtro `filtro` (`TODOS` o `NO_LEIDOS`), `limite` (1 a 50) y cursor opaco; los que requieren respuesta traen su plazo real | Cuenta autenticada, solo sus avisos | RF35 |
| `GET /avisos/resumen` | Contador de avisos sin leer (acotado a 1000; la interfaz muestra «99+» desde 100) | Cuenta autenticada | RF35 |
| `PATCH /avisos/{avisoId}` | Marca un aviso propio como leído (idempotente; `leidoEn` se fija una sola vez) | Cuenta autenticada, solo su aviso | RF35 |

**Códigos de error de la 006:** 400 `DATOS_INVALIDOS`; 401 `NO_AUTENTICADO`; 403 `ORIGEN_NO_ADMITIDO`; 404 `RECURSO_NO_DISPONIBLE` (idéntico para un aviso inexistente y para uno ajeno); 503 `DEPENDENCIA_NO_DISPONIBLE`.

**Entrega por correo.** Independiente de la lectura: un proceso de envío propio (outbox transaccional sobre `avisos_negocio`, sin colas externas) manda un correo genérico, sin datos privados, con 8 intentos y recuperación automática y acotada tras una caída del proveedor (EQ-08). El procedimiento manual `avisos:reencolar` queda como respaldo.

### Composición de la 001 a la 006 en `/api/v1`

La composición de la 006 publica **74 operaciones en el mismo monolito**: las 71 de la 005 más las 3 de la 006. Es **aditiva**: no cambia ninguna ruta anterior ni añade contenedores o servicios. Evidencia: `arranque-completo-006.spec.ts` y `composicion-contratos.spec.ts` de Notificaciones. Lo que sigue describe la composición de la 005, que la 006 conserva: publica **71 operaciones en el mismo monolito**: 17 de la 001, 23 de la 002, 18 de la 003, 7 de la 004 y 6 de la 005. Es **aditiva** respecto de la 004, que publicaba 65: no cambia ninguna ruta anterior y no añade contenedores ni servicios. Evidencia: `arranque-completo-005.spec.ts` y `composicion-contratos.spec.ts`.

#### Composición de la 004

La composición completa de la 004 publica **65 operaciones en el mismo monolito NestJS**: 17 de la 001, 23 de la 002, 18 de la 003 y 7 de la 004. Es **aditiva** respecto de la 003, que publicaba 58: no cambia ninguna operación anterior ni su ruta, y el proceso de vencimiento de selecciones corre en el mismo proceso (sin contenedor ni servicio nuevo). Evidencia: `arranque-completo-004.spec.ts` y `composicion-contratos.spec.ts`. Lo que sigue describe la regla de la 003, que la 004 conserva. La 003 es **aditiva**: no cambia ninguna operación anterior, rechaza colisiones de `operationId` y de ruta, y la aplicación comprueba al arrancar que el router coincide exactamente con la unión de los tres contratos y que cada ruta literal precede a la parametrizada que podría ocultarla (por ejemplo `/solicitudes/oportunidades` antes de `/solicitudes/{solicitudId}`). Evidencia: `arranque-completo-003.spec.ts` y `operaciones-003.spec.ts`.

### Operaciones de Usuarios y acceso disponibles en `/api/v1`

El contrato versionado de 001 enumera 17 operaciones. Incluye salud, cuentas,
perfiles habilitados, inicio, renovación y cierre de sesión, obtención de CSRF,
recuperación, consulta y edición de perfil, fotos, reautenticación y cambios de
correo y contraseña. Cada operación declara las cabeceras, límites, estados HTTP
y códigos aplicables. Solo inicio, renovación y cierre emiten o eliminan la cookie
de renovación. La proyección compartible de perfil se prepara en el módulo para
consumo interno. [OpenAPI de 001](../../specs/001-usuarios-y-acceso/contracts/openapi.json)

El inventario de T113 compara el router efectivo con el contrato y prueba las
variantes de transporte, origen y datos malformados. Los resultados se guardan
junto con las suites de cada historia. [Evidencia de 001](../../specs/001-usuarios-y-acceso/implementation-status.md)

---

[Índice del proyecto](../../README.md)
