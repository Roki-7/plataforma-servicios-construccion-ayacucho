# Matriz de seguridad de la 004 · Contratación (PR04)

Cada celda es la respuesta **observada** en la prueba `tecnologia/backend/test/integration/contratacion/permisos-avisos.spec.ts` (PostgreSQL real, API HTTP real). Un acceso rechazado nunca modifica datos: la prueba comprueba que el estado sigue siendo `EN_CONFIRMACION` tras todos los rechazos.

Identidades: **anónimo** (sin sesión); **cliente dueño** (dueño de la solicitud); **cliente ajeno** (otro cliente, sin perfil de prestador); **prestador autor** (autor de la cotización elegida); **prestador ajeno** (otro prestador, que también cotizó la misma solicitud).

| Operación | Anónimo | Cliente dueño | Cliente ajeno | Prestador autor | Prestador ajeno |
|---|---|---|---|---|---|
| `POST /contrataciones/aceptaciones` (elegir) | 401 | **201** | 404 | 403 | 403 |
| `POST /contrataciones/{id}/confirmacion` | 401 | 403 | 403 | **200** | 404 |
| `POST /contrataciones/{id}/rechazo` | 401 | 403 | 403 | **200** | 404 |
| `POST /contrataciones/{id}/retiro` | 401 | **200** | 404 | 403 | 403 |
| `GET /contrataciones/{id}` | 401 | **200** | 404 | **200** | 404 |
| `GET /contrataciones/{id}/historial` | 401 | **200** | 404 | **200** | 404 |
| `GET /contrataciones` | 401 | **200** (solo las propias) | 200 (sin las ajenas) | **200** (solo las propias) | 200 (sin las ajenas) |

Lectura de la matriz:

- **401** es la falta de sesión; **403 `SIN_PERMISO`** es una cuenta autenticada sin el perfil que la operación exige (un cliente no confirma; un prestador no elige ni retira); **404 `RECURSO_NO_DISPONIBLE`** es un recurso al que la cuenta no tiene título, con el mismo cuerpo que un identificador inexistente.
- La lista nunca contiene contrataciones ajenas: no hay manera de enumerar las de otra persona.
- Una cuenta con **ambos perfiles** actúa solo en el papel que le corresponde en cada contratación; no puede elegir su propia cotización (404 si la solicitud no es suya; 422 `COTIZACION_PROPIA` en el caso que la solicitud sí fuera suya) ni una cotización sobre una solicitud que no es suya.

## Datos que ninguna respuesta debe exponer

La prueba `permisos-avisos.spec.ts › las respuestas y los avisos no exponen correos, teléfonos ni cuentas` recorre las respuestas de las siete operaciones y de los avisos registrados y comprueba que no contienen correos, teléfonos ni identificadores de cuenta. El cliente recibe el nombre público del prestador y el prestador no recibe datos del cliente. El historial expone el **rol** del actor (`CLIENTE`, `PRESTADOR`, `SISTEMA`), nunca su cuenta.

## Controles transversales verificados

| Control | Dónde se verifica |
|---|---|
| `Origin` obligatorio en mutaciones (400 `CABECERA_REQUERIDA` si falta) y validación de forma antes de cualquier efecto (campos de más → 400 `PROPIEDAD_NO_ADMITIDA`; identificadores inválidos → 400) | `permisos-avisos.spec.ts` · «la validación de forma precede a todo» |
| `Idempotency-Key` obligatoria y con forma de UUID; repetir con el mismo contenido devuelve lo mismo; con otro contenido, 409 `CLAVE_IDEMPOTENCIA_REUTILIZADA`; una clave de otra cuenta no se mezcla | `idempotencia-atomicidad.spec.ts` |
| Comprobación del plazo en el servidor, no en el navegador (no se puede confirmar pasada la fecha límite aunque el proceso periódico no haya corrido) | `responder.spec.ts`, `vencimiento.spec.ts`, `dominio.spec.ts` |
| Una sola contratación activa por solicitud, sostenida por el índice único parcial | `migraciones.spec.ts`, `concurrencia.spec.ts` (100 × 10) |
| Disparadores: sin `DELETE`, estados terminales de solo lectura, términos e historial inmutables | `migraciones.spec.ts` |
| Sin texto libre, correo ni datos personales en los avisos | `permisos-avisos.spec.ts`, `avisos-negocio.spec.ts` |
| `Cache-Control: no-store` en las respuestas de elegir, responder y leer | `elegir.spec.ts`, `responder.spec.ts`, `lecturas.spec.ts` (el contrato declara la cabecera en las siete operaciones y `composicion-contratos.spec.ts` lo verifica sobre el contrato) |
| Navegador: Bearer en memoria, sin cookies ni caché, sin datos de contacto en pantalla | `aplicacion-api.test.ts`, `pantallas.test.tsx` (FE) |

## Alcance honesto

Demuestra los casos evaluados con cuentas ficticias; no demuestra la ausencia de cualquier vulnerabilidad. No se hizo una prueba de intrusión externa ni se evaluó la capa de red del proxy más allá de lo que ya cubre la 001.
