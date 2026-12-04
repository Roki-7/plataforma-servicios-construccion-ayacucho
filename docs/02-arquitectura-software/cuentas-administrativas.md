# Procedimiento propuesto para las cuentas administrativas

> **Estado: mecanismo aprobado como propuesta por el Product Owner el 3 de diciembre de 2026; el procedimiento NO está operativo ni se declara operativo.** No cambia ninguna regla aprobada ni añade código. Se basa en lo que **ya existe** (RF39, funcionalidad 002). Las cinco condiciones de la sección 2.1 son **previas a producción** y todavía no se han verificado. Redactado el 3 de diciembre de 2026.

## 1. Situación actual (verificada en el código y en `seguridad-y-privacidad.md` §6)

- **No existe un rol «administrador».** El registro público solo crea clientes y prestadores, y la 001 no define cuentas administrativas.
- Lo que sí existe es un **permiso nombrado, `RF39_CATEGORIAS`**, que se concede a una **cuenta ordinaria ya existente**. Se comprueba contra PostgreSQL en cada operación y se bloquea la fila en cada mutación; tras una revocación confirmada se rechaza toda operación nueva aunque la sesión siga abierta.
- **Concesión y revocación no tienen ruta HTTP.** Solo las hace el comando interno `scripts/gestionar-permisos-rf39.ts` (`constancia`, `conceder`, `revocar`) con este circuito:
  1. La persona designada se identifica con su propia sesión y obtiene una **constancia** de vida corta.
  2. El Product Owner emite una **aprobación firmada con Ed25519** (acción, cuenta, motivo, entorno, vigencia y constancia).
  3. **Otra persona operativa** ejecuta el comando. El sistema verifica la firma con una **clave pública** configurada fuera del repositorio (`RF39_CONFIGURACION_PROTEGIDA`, ruta absoluta; se rechaza cualquier clave privada).
  4. El permiso y su **auditoría** se confirman en **una sola transacción** (si falla la auditoría, no hay cambio). La tabla de auditoría es inmutable y guarda responsable, fecha UTC, acción, recurso y motivo.
- La configuración exige **un único firmante y al menos un ejecutor, y un mismo principal no puede tener dos roles**: la separación de funciones está impuesta por el sistema.

Conclusión: **el mecanismo de fondo ya cumple lo que se pide** (restringido, auditable, fuera del registro público y compatible con la arquitectura). Lo que falta es operarlo en producción y cerrar tres huecos.

## 2. Propuesta

**No crear un tipo de cuenta nuevo ni una ruta de alta.** Mantener el modelo actual: *permisos administrativos nombrados, concedidos por aprobación firmada a una cuenta ordinaria dedicada*.

| Regla | Detalle |
|---|---|
| Cuenta dedicada | La persona administradora usa una cuenta **solo para administrar** (sin perfiles de cliente ni de prestador), con correo confirmado y contraseña fuerte. Así sus avisos y su actividad comercial no se mezclan con las de administración. |
| Mínimo privilegio | Cada permiso nombrado cubre una sola función (hoy `RF39_CATEGORIAS`). Los de la 012 (verificación, incidencias, reportes) se añadirían uno a uno, con la misma migración, auditoría y procedimiento, sin un permiso «todo». |
| Pocas personas | Máximo **2 titulares vigentes** por permiso. Una tercera concesión exige revocar una anterior. |
| Doble control | El firmante (Product Owner) y el ejecutor son **personas distintas**; el sistema ya lo impone. |
| Vigencia de la aprobación | Corta (el campo de vigencia ya existe) y de un solo uso. |
| Revisión periódica | Cada trimestre, el Product Owner revisa la lista de titulares y la auditoría. Se revoca lo que no se use. |
| Revocación de emergencia | Mismo comando `revocar`, con motivo «emergencia». Ante sospecha de compromiso se revoca primero y se investiga después. |

### 2.1 Condiciones previas a producción (aprobadas por el Product Owner)

Ninguna está cumplida hoy. Mientras no se verifiquen **todas**, el procedimiento no puede declararse operativo ni usarse con datos reales.

| # | Condición | Estado | Cómo se verificará |
|---|---|---|---|
| C1 | **Dos personas responsables identificadas**, con funciones separadas (firmante y ejecutor) | Pendiente: no hay una segunda persona designada | Nombres registrados en la configuración protegida del entorno (el sistema ya impide que un mismo principal tenga dos roles) |
| C2 | **Custodia segura de la clave de firma**, fuera del repositorio y de los servidores | Pendiente | Descripción escrita del dispositivo o gestor de secretos, del respaldo cifrado y del procedimiento de rotación y pérdida |
| C3 | **Segundo factor** para las operaciones administrativas | Pendiente: la 001 solo tiene contraseña. Requiere especificación e implementación (funcionalidad futura), **no se hace en este ciclo** | Prueba de que una operación administrativa exige el segundo factor |
| C4 | **Máximo inicial de dos titulares** por permiso, salvo excepción justificada por escrito | Pendiente: no encontré que el sistema lo imponga; se trata como regla de gestión | Consulta de titulares vigentes y registro de cualquier excepción |
| C5 | **Revisión trimestral de permisos** | Pendiente: sin responsable ni calendario | Acta de la primera revisión y de las siguientes |

## 3. Huecos que impiden usarlo en producción tal como está

| # | Hueco | Qué hace falta | Quién decide |
|---|---|---|---|
| H1 | **Una sola persona hace de firmante y de ejecutor.** Si el equipo es de una persona, no hay doble control real. | Designar una segunda persona de confianza como ejecutora, o registrar por escrito una excepción temporal y compensarla con revisión posterior. | Product Owner |
| H2 | **Gestión de la clave de firma.** La clave privada del firmante no puede estar en el servidor ni en el repositorio. | Guardarla en un dispositivo o gestor de secretos del Product Owner, con respaldo cifrado y un procedimiento de **rotación y pérdida** (cambiar la clave pública configurada y re-emitir aprobaciones pendientes). Documentarlo en el manual de operación. | Product Owner |
| H3 | **Autenticación reforzada.** La 001 solo tiene contraseña. No hay segundo factor. | Antes de abrir un panel administrativo (012), especificar un segundo factor (p. ej. TOTP) para estas cuentas. **No** se implementa en este ciclo. Mientras no exista: sesiones cortas (ya son de 15 min), máximo 2 titulares y un único permiso (RF39, gestión de categorías). | Product Owner (alcance de la 012) |
| H4 | **Entornos.** La configuración protegida incluye `entorno`. | Un archivo y una clave pública **distintos por entorno** (validación y producción), para que una aprobación de uno no sirva en otro. | Operación |
| H5 | **Revisión de la auditoría.** | Definir quién la lee y con qué frecuencia, y cómo se conserva con las copias de seguridad. | Product Owner |

## 4. Recorrido propuesto de alta en producción

1. El Product Owner nombra a la persona y su cuenta dedicada (correo confirmado) y define el motivo.
2. La persona obtiene su **constancia** con su propia sesión (comando `constancia`, leyendo el token por entrada estándar).
3. El Product Owner **firma** la aprobación con su clave (acción, cuenta, motivo, entorno de producción, vigencia corta).
4. El **ejecutor** (otra persona) corre `conceder` con el archivo de aprobación.
5. Se comprueba el resultado: la cuenta puede operar categorías y la auditoría registra responsable, fecha, acción y motivo.
6. El archivo de aprobación se archiva fuera del repositorio. La revocación sigue el mismo circuito con `revocar`.

## 5. Decisiones para el Product Owner

1. ¿Aceptas mantener el modelo de **permisos nombrados sobre cuentas ordinarias dedicadas** en lugar de crear un rol «administrador»?
2. ¿Quién será el **segundo operador** (H1), o aceptas por escrito una excepción temporal?
3. ¿Dónde se custodiará la **clave de firma** y quién guarda su respaldo (H2)?
4. ¿Se exige **segundo factor** antes de exponer cualquier panel administrativo (H3)? Mi recomendación es sí, como requisito de la 012.
5. ¿Se aprueba el límite de **2 titulares** y la revisión trimestral?

---

[Seguridad y privacidad](seguridad-y-privacidad.md) · [Índice del proyecto](../../README.md)
