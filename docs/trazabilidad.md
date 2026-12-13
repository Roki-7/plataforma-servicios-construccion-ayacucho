# Matriz de trazabilidad

Permite responder dos preguntas: **¿de qué requisito sale este componente?** y **¿cómo se comprueba?** La cadena es **HU → RF → AC/EQ → DA → ADR → módulo → prueba → funcionalidad**.

Documentos de origen: [HU](01-analisis-de-sistema/02-historias-de-usuario.md) · [RF](01-analisis-de-sistema/03-requisitos-funcionales.md) · [AC](01-analisis-de-sistema/04-atributos-de-calidad.md) · [EQ](01-analisis-de-sistema/08-escenarios-atributos-calidad.md) · [DA](01-analisis-de-sistema/06-drivers-arquitectonicos.md) · [ADR](01-analisis-de-sistema/07-decisiones-arquitectonicas.md) · [Pruebas](05-gestion/04-pruebas.md) · [Backlog](05-gestion/02-backlog-y-sprints.md)

## 1. Matriz principal (de la necesidad a la prueba)

| HU | RF | AC / EQ | DA | ADR | Módulo | Prueba | Func. |
|---|---|---|---|---|---|---|---|
| HU01 | RF01–RF04 | AC04 / EQ-04 | DA03 | ADR-006 | Usuarios y acceso | PR04, PR13, PR14 | 001 |
| HU02 | RF05 | AC04 / EQ-04 | DA03 | ADR-006 | Usuarios y acceso | PR04 | 001 |
| HU03 | RF06, RF07 | AC04 / EQ-04 | DA03, DA11 | ADR-011 | Prestadores | PR04 | 002, 012 |
| HU04 | RF08 | AC05 / EQ-05 | DA08 | ADR-002 | Catálogo y búsqueda | PR04, PR12 | 002 |
| HU05 | RF09, RF10 | AC01, AC03 / EQ-01, EQ-03 | DA01, DA02 | ADR-010 | Catálogo y búsqueda | PR01, PR03 | 002 |
| HU06 | RF11 | AC05, AC08 / EQ-05, EQ-08 | DA05, DA06 | ADR-007, ADR-008 | Catálogo y búsqueda + adaptador de IA | PR05, PR08 | 007 |
| HU07 | RF12, RF13 | AC06 / EQ-06 | DA09 | ADR-004, ADR-011 | Solicitudes y visitas | PR06 | 003 |
| HU08 | RF14 | AC04 / EQ-04 | DA03 | ADR-006 | Solicitudes y visitas | PR04 | 003 |
| HU09 | RF15, RF16 | AC06 / EQ-06 | DA09 | ADR-004 | Solicitudes y visitas | PR06 | 008 |
| HU10 | RF17, RF18 | AC09 / EQ-09 | DA04 | ADR-005, ADR-012 | Cotizaciones | Integridad de cotizaciones de la 003 (CP-309): `ciclo-cotizaciones.spec.ts`, `concurrencia.spec.ts` y `errores-concurrencia.spec.ts` | 003 |
| HU11 | RF18, RF19 | AC01 / EQ-01 | DA02 | ADR-010 | Cotizaciones | PR01 | 003 |
| HU12 | RF20, RF21 | AC09 / EQ-09 | DA04 | ADR-001, ADR-005 | Contrataciones y acuerdos | PR09, PR10, PR11 | 004 |
| HU13 | RF22 | AC08 / EQ-08 | DA05 | ADR-009 | Contrataciones y acuerdos, Notificaciones | PR15 verificada con la 006 mediante integración, recuperación EQ-08 y el E2E local T054 | 004, 006 |
| HU14 | RF23, RF24 | AC04, AC09 / EQ-04, EQ-09 | DA11 | ADR-011, ADR-012 | Contrataciones y acuerdos | PR04, PR16 | 009 |
| HU15 | RF25 | AC09 / EQ-09 | DA04 | ADR-012 | Contrataciones y acuerdos | PR16 | 009 |
| HU16 | RF26, RF27 | AC09 / EQ-09 | DA09, DA11 | ADR-004, ADR-012 | Contrataciones; Seguimiento y pagos | PR11 | 004, 010 |
| HU17 | RF28, RF29 | AC09 / EQ-09 | DA11 | ADR-012 | Seguimiento y pagos registrados | PR04 | 010 |
| HU18 | RF30, RF31 | AC06 / EQ-06 | DA09 | ADR-004 | Seguimiento y pagos registrados | PR11 | 005 |
| HU19 | RF31, RF32 | AC09 / EQ-09 | DA04 | ADR-005 | Seguimiento; Contrataciones | PR11 | 005 |
| HU20 | RF33 | AC09 / EQ-09 | DA04 | ADR-012 | Contrataciones y acuerdos | PR11 | 011 |
| HU21 | RF34 | AC04 / EQ-04 | DA03 | ADR-006 | Calificaciones | PR04 | 011 |
| HU22 | RF35 | AC08 / EQ-08 | DA05 | ADR-009 | Notificaciones | PR15 (`pr15.spec.ts`, `recuperacion-eq08.spec.ts`, `e2e/notificaciones/smtp-caido.spec.ts`), PR04, PR07, PR12; respaldo y restauración (`respaldo-restauracion-006.spec.ts`); correo real por tipo (`correo-por-tipo.spec.ts`, T032); errores y permisos en el navegador, sesión vencida y destino no disponible (`e2e/notificaciones/notificaciones.spec.ts`, T053) | 006 |
| HU23 | RF36 | AC01, AC04 / EQ-01, EQ-04 | DA02, DA11 | ADR-010 | Varios módulos (consulta) | PR01, PR04 | 011 |
| HU24 | RF37, RF38 | AC04 / EQ-04 | DA11 | ADR-012 | Administración e incidencias | PR04 | 012 |
| HU25 | RF39 | AC05 / EQ-05 | DA08 | ADR-002 | Catálogo; Administración | PR12 | 002 |
| HU26 | RF40–RF42, RF45 | AC04 / EQ-04 | DA03, DA11 | ADR-006, ADR-012 | Administración e incidencias | PR04 | 012 |
| HU27 | RF43, RF45 | AC04 / EQ-04 | DA11 | ADR-012 | Administración e incidencias | PR04 | 012 |
| HU28 | RF44 | AC01 / EQ-01 | DA02 | ADR-010 | Administración e incidencias | PR01 | 012 |

Las decisiones transversales se aplican a todas las filas: ADR-003 (API REST) y ADR-013 (stack).

La funcionalidad 001 dispone de fundación y US1–US7 verificadas en `tecnologia/backend`
y `tecnologia/frontend`. El [estado de implementación](../specs/001-usuarios-y-acceso/implementation-status.md)
vincula T001–T109 verificadas con archivos y resultados por versión: 11 CA-REG, nueve CA-SES, diez CA-REC,
seis CA-PER, siete CA-AUT, seis CA-COR y cuatro CA-CLA comprobados (53/53).
El incidente 503 histórico conserva seguimiento independiente.
La regresión conjunta recuperación/perfil queda en T110. Los nueve proyectos de Linux y Windows
conservan TLS activo y rechazo de certificados no confiables. No acredita la
entrega completa de 001 ni todos los 32 requisitos locales.

| Cadena de US1 | Componentes construidos | Prueba ejecutada |
|---|---|---|
| HU01 → RF01 → FR-001–003/021–022 → AC09/EQ-04 → DA03/DA07 → ADR-002/003/005/006 → Usuarios y acceso | `tecnologia/backend/src/modulos/usuarios-acceso/dominio/cuenta.ts`, `politica-contrasena.ts`, `aplicacion/registrar-cuenta.ts`, repositorio y controlador de registro | `tecnologia/backend/test/unit/usuarios-acceso/registro.spec.ts`, `test/integration/usuarios-acceso/registro.spec.ts`, `test/contract/usuarios-acceso/registro.spec.ts`: CA-REG-01–05, 08–11 según niveles de la matriz. |
| HU01 → RF01 (apoyo HU02/RF05) → FR-028–029 → EQ-04 → DA03 → ADR-002/005/006 → Usuarios y acceso | `dominio/perfiles-habilitados.ts`, `aplicacion/habilitar-perfil.ts`, `presentacion/registro.controller.ts`, composición backend | Las mismas suites backend: CA-REG-06/07; confirmación, titularidad, versión, replay, concurrencia y ausencia de administración. |
| HU01 → RF01 → FR-019/021 → EQ-07 → DA10 → ADR-004/011 → web y fotografías propias | `tecnologia/frontend/src/features/usuarios-acceso/presentacion/Registro.tsx`, `HabilitarPerfil.tsx`, `aplicacion/registro.ts`, composición y adaptador HTTP; foto por adaptador S3 fundacional | `tecnologia/frontend/test/unit/usuarios-acceso/registro.test.tsx` y `test/e2e/usuarios-acceso/registro.spec.ts`: 7 V y 18 E por entorno; 360/768/1366 × Chromium/Firefox/WebKit, backend real. |

Las rutas abreviadas de componentes y pruebas son relativas a las mismas raíces
backend/frontend de cada fila. La [matriz normativa](../specs/001-usuarios-y-acceso/test-matrix.md)
conserva la relación exacta de cada CA con sus niveles. La adición de US1 usa ahora
registro y login reales. US5 resuelve la consulta general de cuenta tras recargar,
con versión y consentimiento efectivos del servidor; sustituye la proyección
provisional en memoria de la entrega anterior. El fixture anterior no se importa en la web.

| Cadena de US2 | Componentes construidos | Prueba ejecutada |
|---|---|---|
| HU01 → RF02 → FR-004–007 → AC04/EQ-04 → DA03 → ADR-002/005/006 → Usuarios y acceso | `tecnologia/backend/src/modulos/usuarios-acceso/dominio/sesion.ts`, `control-intentos.ts`, `aplicacion/iniciar-sesion.ts`, `renovar-sesion.ts`, `obtener-csrf.ts`, `cerrar-sesion.ts`, repositorio de sesiones y controlador | `tecnologia/backend/test/unit/usuarios-acceso/sesiones.spec.ts` (15 U), `test/integration/usuarios-acceso/sesiones.spec.ts` (19 I) y `test/contract/usuarios-acceso/sesiones.spec.ts` (13 C), según niveles CA-SES-01–09; PR04/PR13. |
| HU01 → RF02 y apoyo RF01 → FR-006–007/012/014 → EQ-04/EQ-07 → DA03/DA10 → ADR-004/006 → web | `tecnologia/frontend/src/features/usuarios-acceso/aplicacion/sesion.ts`, `infraestructura/coordinador-renovacion.ts`, `presentacion/Acceso.tsx`, `EstadoSesion.tsx`, composición y HTTP | `tecnologia/frontend/test/unit/usuarios-acceso/sesiones.test.tsx` (9 V), `test/e2e/usuarios-acceso/sesiones.spec.ts` (9 E por entorno), regresión `registro.spec.ts` con login real; Chromium/Firefox/WebKit × 360/768/1366. |

Cookie Secure/HttpOnly/SameSite=Lax/Path y siete días absolutos; rotación y cierre
comprobados en PostgreSQL real, sin caché de permisos. En el cierre anterior de US3,
las matrices pasaron 45/45 en Linux y Windows, incluida recuperación. El inspector SameSite de WebKit Windows tiene
una limitación documentada; la cabecera Lax se exige en todos los motores y su
alcance se detalla en el estado de implementación.

| Cadena de US3 | Componentes construidos | Prueba ejecutada |
|---|---|---|
| HU01 → RF03 → FR-008–011/022/026–027/030 → AC04/EQ-04 → DA03/DA07 → ADR-002/003/005/006 → Usuarios y acceso | `tecnologia/backend/src/modulos/usuarios-acceso/dominio/recuperacion.ts`, migración/entidad y repositorio de recuperación, `aplicacion/solicitar-recuperacion.ts`, `consumir-recuperacion.ts`, controlador y composición; consulta anticipada de replay en idempotencia compartida | `tecnologia/backend/test/unit/usuarios-acceso/recuperacion.spec.ts` (11 U), `test/integration/usuarios-acceso/recuperacion.spec.ts` (14 I), `test/contract/usuarios-acceso/recuperacion.spec.ts` (9 C): CA-REC-01–10 según niveles; PostgreSQL real, vencimiento, carreras y rollback; PR04/PR13. |
| HU01 → RF03 → FR-008/020/026–027 → EQ-04 → DA03/DA05 → ADR-005/006/009 → API de Notificaciones | `tecnologia/backend/src/modulos/notificaciones/infraestructura/plantillas-seguridad.ts`, puerto de Usuarios conectado por composición y Outbox/worker existentes | I/C anteriores y Mailpit E: destinatario registrado, enlace cifrado con 30 min, aviso sin contraseña, fallo/reintento sin revertir reset y un efecto lógico por operación. No implementa el catálogo funcional RF35. |
| HU01 → RF03 → FR-009–011/019/022 → EQ-04/EQ-07 → DA03/DA10 → ADR-003/004/006 → web | `tecnologia/frontend/src/features/usuarios-acceso/aplicacion/recuperacion.ts`, `presentacion/RecuperarAcceso.tsx`, `EstablecerContrasena.tsx`, composición y captura previa del fragmento en `index.html`; reporter de redacción en soporte de pruebas | `tecnologia/frontend/test/unit/usuarios-acceso/recuperacion.test.tsx` (6 V), `test/e2e/usuarios-acceso/recuperacion.spec.ts` (9 E por entorno): URL limpia, memoria, política/confirmación, claves de retry, dos sesiones/refresh revocados, aviso y login habitual. Chromium/Firefox/WebKit × 360/768/1366, TLS estricto. |

La entrega anterior de US3 verificó T049–T062. Respuesta genérica, un uso/1800 s,
hash y revocaciones atómicas, replay exacto conforme a R12 y retorno al login;
sin sesión automática ni permisos administrativos. Regresiones de esa entrega:
68 U, 49 I, 53 C, 29 V y 45 E por entorno. La evidencia ignorada de
`tecnologia/.local/evidencia/001/us3/` vincula diez CA-REC con informes aprobados.
Su evidencia se conserva; la regresión conjunta con perfil se ejecutará en T110.

| Cadena de US5 | Componentes construidos | Prueba ejecutada |
|---|---|---|
| HU02 → RF05 → FR-015–018/021/031 → AC04/EQ-04 → DA03 → ADR-002/003/005/006 → Usuarios y acceso | `tecnologia/backend/src/modulos/usuarios-acceso/dominio/consentimiento-telefono.ts`, migración/entidad 007, repositorios de perfil/consentimiento, `aplicacion/consultar-perfil.ts`, `perfil-resultado.ts`, `actualizar-perfil.ts`, `proyectar-perfil-compartible.ts` y controlador | `tecnologia/backend/test/unit/usuarios-acceso/perfil.spec.ts` (14 U), `test/integration/usuarios-acceso/perfil.spec.ts` (9 I), `test/contract/usuarios-acceso/perfil.spec.ts` (8 C): seis CA-PER según niveles, PostgreSQL real, versión, replay y rollback; PR04. Proyección interna entregada en T069, reutilización transversal pendiente en T082. |
| HU02 → RF05 → FR-015–016/018/021 → EQ-04/EQ-07 → DA03/DA10 → ADR-004/006/011 → fotografía propia | `aplicacion/fotografias.ts`, `presentacion/fotografias.controller.ts`, puertos de perfil y almacenamiento/limpieza S3 existentes; formato base64 canónico acotado en HTTP | I/C anteriores: imagen propia temporal y posterior vinculación, 404 ajena, firma/MIME, 10000000 bytes aceptados y 10000001 rechazados, objeto ausente y compensación/cleanup sin perder foto vigente. |
| HU02 → RF05 → FR-015–016/019/031 → EQ-07 → DA10 → ADR-003/004/006/011 → web | `tecnologia/frontend/src/features/usuarios-acceso/aplicacion/perfil.ts`, `presentacion/Perfil.tsx`, `EditarPerfil.tsx`, composición y rutas `/cuenta` y `/habilitar-perfil` | `tecnologia/frontend/test/unit/usuarios-acceso/perfil.test.tsx` (8 V), `test/e2e/usuarios-acceso/perfil.spec.ts` (nueve proyectos por entorno): persistencia/recarga, dos editores, 409 sin sobrescritura, consentimiento del mismo valor y object URL revocada; PR07/PR12. |

**Registro histórico del cierre US5:** US5 completa T063–T076. Regresión pertinente recuperada: 71 U, 44 I, 52 C, 31 V y
45 E por entorno, con fundación/US1/US2. La reanudación corrige la sincronización
de la prueba con el GET real de perfil y verifica otros 9/9 proyectos US5 en Linux
y Windows; conserva el intento Linux 7/9 y el historial. Sin cambios de TLS ni
credenciales, administración o endpoint público RF10. Evidencia ignorada en
`tecnologia/.local/evidencia/001/us5/`, con seis CA-PER acreditados por nivel.
El corpus completo aprobado de producción continúa pendiente del despliegue;
el fixture no lo sustituye. T077/US4 y siguientes, T110 conjunto recuperación/perfil,
las limitaciones históricas y la DoD global siguen pendientes. No se acredita 001 completa.

## Registro histórico del cierre US4: permisos, titularidad y privacidad

| Cadena de US4 | Componentes construidos | Prueba ejecutada |
|---|---|---|
| HU01 → RF04 → FR-012–014/029 → AC04/EQ-04 → DA03 → ADR-002/003/005/006 → Usuarios y acceso | `aplicacion/evaluar-acceso.ts`, `api-publica.ts`, guard y validación HTTP; perfiles actuales y revalidación dentro de transacción en cuentas/sesiones | `tecnologia/backend/test/unit/usuarios-acceso/permisos.spec.ts` (7 U), `test/integration/usuarios-acceso/permisos.spec.ts` (10 I) y `test/contract/usuarios-acceso/permisos.spec.ts` (16 C), CA-AUT-01–07 según matriz; PR04. |
| HU01/HU02 → RF04/RF05 → FR-017/031 → AC04/EQ-04 → DA03 → ADR-006 → proyección interna | API pública interna reutiliza `aplicacion/proyectar-perfil-compartible.ts` de T069, sin duplicación ni endpoint RF10 | U/C permisos: CA-AUT-06, serialización sin correo/documentos/dirección/credenciales; teléfono solo con consentimiento efectivo del mismo valor. |
| HU01 → RF04 → FR-012/019 → AC04/EQ-04, AC07/EQ-07 → DA03/DA10 → ADR-004/006 → web | `tecnologia/frontend/src/features/usuarios-acceso/presentacion/EstadoAcceso.tsx`, `Perfil.tsx` y `composicion/App.tsx` | `tecnologia/frontend/test/e2e/usuarios-acceso/permisos.spec.ts`: 27 E por entorno, CA-AUT-02 cliente/prestador/ambos × nueve proyectos; servidor rechaza cuerpo manipulado y mantiene datos. |

US4 cierra T077–T085. Regresión completa sin filtros de historias: **89 U, 68 I,
77 C y 37 V**; E cubre **81 casos distintos por entorno** por unión de matrices
80/81 y repeticiones manuales secuenciales de SES Linux 9/9 y REG Windows 18/18.
Los dos fallos iniciales se conservan; no son matrices monolíticas 81/81.
Incluye fundación/registro/sesiones/recuperación/
perfil/permisos (V conserva sus cinco suites existentes). La comparación por caso y
multiplicidad conserva la unión US5 + auditoría REC: 82/58/61/37/54 por entorno,
añadiendo únicamente 7 U/10 I/16 C/27 E de US4. Los históricos no se reescriben.
Comandos, inventario de archivos/rutas, siete CA-AUT, reportes y limitaciones en el
[estado de implementación](../specs/001-usuarios-y-acceso/implementation-status.md)
y `tecnologia/.local/evidencia/001/us4/`. No cambia TLS, administración ni contratos.
T086/US6 y US7 no iniciadas. T110 conserva nuevas variantes y recuperación/perfil
conjuntas; corpus productivo aprobado pendiente antes del despliegue. La limitación
histórica del inspector SameSite WebKit Windows sigue documentada; cabecera Lax
exigida. Sin bloqueo actual de US4; 001 y la DoD global aún no están completas.

## Registro histórico de US6 y su aceptación pendiente anterior

| Cadena de US6 | Componentes construidos | Prueba ejecutada |
|---|---|---|
| HU02/RF05; apoyo HU01/RF02/RF04 → FR-023/032 → AC04/EQ-04 → DA03 → ADR-002/003/005/006 → Usuarios y acceso | Dominio cambio-correo; reautenticar-sesion; solicitud/confirmación; migración008 y repositorio propios; controladores/composición | tecnologia/backend/test/unit/usuarios-acceso/correo.spec.ts (8 U), test/integration/usuarios-acceso/correo.spec.ts (16 I), test/contract/usuarios-acceso/correo.spec.ts (8 C); seis CA-COR según matriz, PR04/PR13. Ventana 0–300 s inclusiva sin tolerancias. |
| HU02/RF05 → FR-001/023/024 → EQ-04 → DA03/DA04 → ADR-005/006 → unicidad/confirmación | Índice único existente, locks y versiones; consumo/resultado atómicos; Outbox cifrado/Notificaciones/ADR-009; iniciar-sesion reconsulta correo bajo lock | I/C: dos confirmaciones/un destino, rollback, no reservar correo, uso/expiración/propósito/idempotencia; barrera login con correo anterior despuéscommit da401sinSetCookie/sin otra sesión. No hay revocación global inferida. |
| HU02/RF05 → FR-019/023/024/032 → EQ-04/EQ-07 → DA03/DA10 → ADR-004/006 → web | CorreoWeb, CambiarCorreo, Reautenticar, ConfirmarCorreo; fragmento en memoria/historial limpio | tecnologia/frontend/test/unit/usuarios-acceso/correo.test.tsx (9 V) y test/e2e/usuarios-acceso/correo.spec.ts (9 E por entorno); confirmación tras 301 s reales en chromium-360 de Linux y Windows. |

Versión final **F3-a6f68f56d2e7d9bb**, baseGit013f02040fb99dd645da15724351f32324cacb08
más cambios locales:185 huellas, comprobadas antes/después de matrices. **97 U/84 I/
88 C/46 V/90 E Linux/90 E Windows**, sin omisiones de casos anteriores. Backend incluye
todos los siete archivos por nivel, en procesos secuenciales por archivo. C conserva
el aborto nativo de registro y su repetición26/26 con observador, unido a62 casos
de los otros seis archivos; no se anuncia como una pasada monolítica sin repeticiones.
V conserva seis archivos, E siete/nueveproyectos,90/90 sin reintentos automáticos.
Las233 huellas de reportes históricos siguen iguales. Intentos V0/V1/V2 reconstruidos
lógicamente, no con huella contemporánea; no se atribuyen a F3 los E anteriores.

Los fixtures nuevos toman la marca del mismo reloj Node que la decisión productiva;
300000 ms aceptados,300001 ms/ausente/futura rechazados. No se amplía la política.
Recuperación permanece incluida:14 I/9 C y 9 E por entorno. El503 histórico de CA-REC-08
no conservó su excepción interna; PostgreSQL no muestra timeout/deadlock en aquel
intervalo. REC14/14,COR16/16 y completaI84/84bajo observador pasaron sin reproducirlo.
**Causa histórica no determinada: T099 pendiente, US6 no cerrada**, sin fallo
funcional actual demostrado. Inestabilidad nativa Windows 0xC0000409también pendiente
de explicación; todos los intentos se conservan. No se interpreta repetir como reparar.

Comandos exactos, archivos, resultados y fuentes en el
[estado de implementación](../specs/001-usuarios-y-acceso/implementation-status.md)
y tecnologia/.local/evidencia/001/us6/{verificacion-f3.json,comandos-y-suites-f3.json,final-f3/}.
TLS y contratos intactos. **US7 no iniciada**. T110, corpus productivo completo
aprobado y DoD global siguen pendientes. Los siguientes párrafos históricos no
sustituyen este estado vigente.

## Registro histórico del diagnóstico acotado de T099 (posterior a F3)

RF03/FR-008–011/030 → AC04/EQ-04 → DA03 → ADR-003/005/006 → Usuarios y acceso
y transacciones compartidas → PR04/PR13. Se añaden diagnóstico seguro en infraestructura
y 10 U/2 I dirigidas, sin nuevos CA ni flujos de US7. Archivos nuevos:
tecnologia/backend/src/compartido/infraestructura/diagnostico-fallos.ts,
test/unit/diagnostico.spec.ts y test/integration/usuarios-acceso/diagnostico-recuperacion.spec.ts.
La composición activa registros seguros en stderr; conserva patrón redactado,
correlación de servidor y clase/código técnico antes de traducir a503.

D099-e333f5a7f71d150f: selección 54 U/57 I/35 C y estáticos aprobados; no es toda la regresión
backend ni una nueva matriz E. Los90/90 E Linux/Windows anteriores siguen asociados
a F3. El lock inducido 55P03 demuestra diagnóstico/rollback/retry, sin atribuir ese
origen al 503 histórico. Los abortos nativos Windows y sus repeticiones permanecen
separados. 417 evidencias previas intactas. Criterio exacto, rutas, intentos y medidas
en [diagnostico-t099.md](../specs/001-usuarios-y-acceso/diagnostico-t099.md).
**T099 pendiente por instrucción expresa; US7 no iniciada; T110/corpus pendientes.**

## Aceptación de T099 por su texto original

T099 aceptada: rutas conectadas, T086–T090, permisos ampliados y regresiones
de acceso/recuperación acreditados con evidencia F3/D099. Fuente actual
D099-e333f5a7f71d150f sin cambios de código; nuevos 10 I/19 C de permisos y 1 E
correo Linux/chromium-768, más selección previa D099. Unión 54 U/67 I/54 C,
sin presentarla como regresión completa. V y matrices completas anteriores son F3.
Tabla y comandos en [aceptacion-t099.md](../specs/001-usuarios-y-acceso/aceptacion-t099.md).
Incidente HTTP 503 abierto, causa indeterminada y medidas de seguimiento conservadas;
abortos nativos Windows separados. T110/corpus pendientes, US7 no iniciada.

## US7 — Cambio controlado de contraseña

| Cadena | Componentes | Evidencia |
|---|---|---|
| HU02/RF05, apoyo HU01/RF02–RF04 → FR-022/025 → AC04/EQ-04 → DA03 → ADR-003/005/006 → Usuarios y acceso | CambiarContrasena, ContrasenaController, política compartida, repositorio de cuentas e idempotencia | CA-CLA-01–04 en U/I/C. Argon2id íntegro, confirmación, versión, replay, carreras y rollback. PR04/PR13. |
| HU02/RF05 → FR-019/022/025 → AC07/EQ-07 → DA10 → ADR-004/006 → web | ContrasenaWeb, CambiarContrasena.tsx y composición | V/E de contraseña. Flujo específico, recuperación, limpieza de campos y login nuevo/anterior. PR07. |
| HU01/RF02–RF04 → FR-004–014/026 → AC04/EQ-04 → DA03 → ADR-005/006 → acceso y recuperación | Reutilización de sesión vigente y bloqueo de cuenta | I cambios de contraseña, recuperación, correo y sesiones. Se comprueban los efectos diferenciados de US7 y recuperación. |

US7-407db07e4ac3dbb3: 114 U, 93 I, 93 C y 53 V. US7 9 E por entorno y selección
de regresión adicional de 10 E por entorno. Comandos, intentos y versiones en el
[estado de implementación](../specs/001-usuarios-y-acceso/implementation-status.md).
Al cierre de US7 quedaban pendientes T110–T119, el incidente 503, los abortos nativos y el corpus productivo; el estado vigente está en el apartado 4.

## 2. Trazabilidad inversa: de cada elemento de los diagramas C4 a su requisito

| Elemento C4 | Nivel | Requisitos y drivers que lo justifican |
|---|---|---|
| Aplicación web (React + Vite) | 2 | RC01, AC07, DA10, ADR-004 |
| API de la plataforma (NestJS) | 2 | RC06, DA07, ADR-001, ADR-003 |
| Base de datos (PostgreSQL) | 2 | AC09, DA04, ADR-005 |
| Caché (Redis) | 2 | AC01, DA02, ADR-010 |
| Almacenamiento de archivos | 2 | RF07, RF24, RF27, DA11, ADR-011 |
| Servicio de IA | 1, 2 | RF11, DA06, ADR-007, ADR-008 |
| Servicio de notificaciones | 1, 2 | RF35, DA05, ADR-009 |
| Mapas | 1, 2 | RF09, RC08, ADR-007 |
| Pasarela de pagos (futura) | 1, 2 | RC11, DA08 |
| Entrada API REST | 3 | RF04, DA03, ADR-006 |
| Módulo Contrataciones y acuerdos | 3 | RF20–RF26, RF33, DA04 |
| Repositorios y unidad de trabajo | 3, 4 | AC09, DA04, ADR-005 |
| Proceso de avisos (Outbox) | 3, despliegue | RF35, AC08, ADR-009 |
| AceptarPropuesta y sus puertos | 4 | RF20, RF21, RF22, ADR-002 |

## 3. Cobertura y verificaciones de coherencia

| Comprobación | Resultado |
|---|---|
| Cada historia de usuario tiene al menos un requisito funcional | 28 de 28 |
| Cada requisito funcional pertenece a una historia | 45 de 45 |
| Cada requisito del MVP está en una funcionalidad del 001 al 006 | 24 de 24 |
| Cada driver tiene al menos una decisión arquitectónica | 11 de 11 |
| Cada escenario de calidad tiene al menos una prueba | 9 de 9 |

## 4. Funcionalidades (SDD con Spec Kit)

| Func. | Nombre | Historias | Estado | Evidencia |
|---|---|---|---|---|
| 001 | Usuarios y acceso | HU01, HU02 | 119/119 tareas completadas (T117–T119 cerradas con limitaciones documentadas). PR #1 fusionado en `main` (`b6c998a`) | [Estado y pruebas](../specs/001-usuarios-y-acceso/implementation-status.md) |
| 002 | Prestadores y catálogo | HU03–HU05, HU25 | Implementada y fusionada en `main` (PR #3, `84d637e`; PR #4 de cierre, `354de88`); CI aprobadas (002 n.º 27 y 28, 001 n.º 17 y 18); T080, T093 y T094 cerradas **por excepción documentada** (no es aprobación técnica completa): PR07 parcial, SC-04 no demostrado, y k6 y Playwright de 002 solo locales | [Estado y pruebas](../specs/002-prestadores-y-catalogo/implementation-status.md) |
| 003 | Solicitudes y cotizaciones | HU07, HU08, HU10, HU11 | Planificada | `specs/003-…` |
| 004 | Contratación | HU12, HU13, HU16 (parcial: estado) | Implementada en su rama con evidencia local; HU13 y HU16 parciales (D-02, D-03); D-01 no satisfecho | `specs/004-contratacion/` (`evidencia/trazabilidad.md`) |
| 005 | Finalización y conformidad | HU18, HU19 | Implementada en su rama con evidencia local (sin commit ni CI ejecutada); HU18 y HU19 en su alcance de la 005 | `specs/005-finalizacion-conformidad/` (`evidencia/trazabilidad.md`, `implementation-status.md`) |
| 006 | Notificaciones | HU22 | Planificada | `specs/006-…` |
| 007 | Asistente de búsqueda con IA | HU06 | **Cierre académico (D-706, 2026-12-12)**: alcance académico terminado; 63 tareas cerradas y 5 diferidas para uso real ([cierre-academico.md](../specs/007-asistente-ia/evidencia/cierre-academico.md)). Implementada en su rama con intérprete **simulado**: commit `265ae6c` y CI en GitHub aprobada ([ejecución 48875060811](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/48875060811), 2026-12-11). Sin Gemini conectado a la aplicación. **D-705 con Gemini aceptada (T052–T053, 2026-12-12)** en un entorno local aislado con datos ficticios: 20/20 y 9/10, y 19/20 y 9/10. Versionado en el commit `2cfedd2`, con CI aprobada ([ejecución 49050106584](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/49050106584), 2026-12-12). No está habilitada para personas reales (T054, T067, T068 y C7 pendientes). T037 cerrada por la excepción EXC-007-01 | `specs/007-asistente-ia/` (`tasks.md`, `evidencia/`) y [apartado 007](#asistente-de-búsqueda-con-ia-007--hu06) |

Al implementar cada funcionalidad se agrega aquí la lista de componentes construidos y los archivos de prueba que la verifican.

### Prestadores y catálogo (002): cadena de trazabilidad y pruebas reales

Cadena **HU → RF → AC/EQ → DA → ADR → módulo → prueba → funcionalidad**, con rutas del repositorio. Los identificadores existentes no se renumeran. Evidencia y estados en [implementation-status.md](../specs/002-prestadores-y-catalogo/implementation-status.md).

| HU | RF | AC / EQ | DA | ADR | Módulo | Pruebas (rutas) | Evidencia |
|---|---|---|---|---|---|---|---|
| HU03 | RF06 | AC04 / EQ-04 | DA03, DA11 | ADR-011 | Prestadores (`tecnologia/backend/src/modulos/prestadores/`) | `backend/test/unit/prestadores-catalogo/perfil-y-portafolio.spec.ts`, `backend/test/contract/prestadores-catalogo/perfil-y-portafolio.spec.ts`, `backend/test/integration/prestadores-catalogo/portafolio.spec.ts`, `frontend/test/e2e/prestadores-catalogo/perfil-y-portafolio.spec.ts` | CA-PRE-01 a 08 aprobados (fase 3) |
| HU04 | RF08 | AC05 / EQ-05 | DA08 | ADR-002 | Catálogo y búsqueda (`…/modulos/catalogo/`) | `backend/test/unit/prestadores-catalogo/estados-servicio.spec.ts`, `backend/test/contract/prestadores-catalogo/servicios-propios.spec.ts`, `backend/test/integration/prestadores-catalogo/ciclo-servicios.spec.ts`, `frontend/test/e2e/prestadores-catalogo/servicios.spec.ts` | CA-SER-01 a 09 aprobados (fase 4) |
| HU05 | RF09, RF10 | AC01, AC03 / EQ-01, EQ-03 | DA01, DA02 | ADR-010 | Catálogo y búsqueda | `backend/test/contract/prestadores-catalogo/busqueda-publica.spec.ts`, `backend/test/integration/prestadores-catalogo/busqueda-publica.spec.ts`, `backend/test/integration/prestadores-catalogo/privacidad-publica.spec.ts`, `frontend/test/e2e/prestadores-catalogo/busqueda.spec.ts` | CA-BUS-01 a 08 aprobados (fase 5) |
| HU25 | RF39 | AC05 / EQ-05, AC04 / EQ-04, AC01 / EQ-01 | DA08, DA03, DA02 | ADR-001, ADR-002, ADR-006, ADR-010 | Catálogo y Administración (`…/modulos/administracion/`) | `backend/test/contract/prestadores-catalogo/categorias.spec.ts`, `backend/test/integration/prestadores-catalogo/autorizacion-y-categorias.spec.ts`, `…/visibilidad-categorias.spec.ts`, `…/redis-revision.spec.ts`, `…/unicidad-concurrencia.spec.ts`, `frontend/test/e2e/prestadores-catalogo/categorias.spec.ts` | CA-CAT-01 a 14 (CA-CAT-11 a 14 por INC-002-01) |

#### Escenarios de la 002 y sus pruebas (35 originales y CA-CAT-11 a 14)

| Escenario | RF | Tareas | Pruebas reales (b = `tecnologia/backend/test/`, f = `tecnologia/frontend/test/e2e/`) |
|---|---|---|---|
| CA-BUS-01 | RF09 | T043, T045, T047, T078 | `b/contract/prestadores-catalogo/busqueda-publica.spec.ts`, `b/integration/prestadores-catalogo/busqueda-publica.spec.ts`, `f/prestadores-catalogo/busqueda.spec.ts` |
| CA-BUS-02 | RF09 | T043, T046, T078 | `b/contract/prestadores-catalogo/busqueda-publica.spec.ts`, `f/prestadores-catalogo/busqueda.spec.ts` |
| CA-BUS-03 | RF10 | T043, T048, T078 | `b/contract/prestadores-catalogo/busqueda-publica.spec.ts`, `f/prestadores-catalogo/busqueda.spec.ts` |
| CA-BUS-04 | RF09 y RF10 | T043, T044, T078 | `b/contract/prestadores-catalogo/busqueda-publica.spec.ts`, `b/unit/prestadores-catalogo/filtros-y-avisos.spec.ts`, `f/prestadores-catalogo/busqueda.spec.ts` |
| CA-BUS-05 | RF10 | T043, T044, T078 | `b/contract/prestadores-catalogo/busqueda-publica.spec.ts`, `b/unit/prestadores-catalogo/filtros-y-avisos.spec.ts`, `f/prestadores-catalogo/busqueda.spec.ts` |
| CA-BUS-06 | RF09 | T049, T053 | `b/integration/prestadores-catalogo/fundamentos-redis.spec.ts`, `b/integration/prestadores-catalogo/redis-revision.spec.ts` |
| CA-BUS-07 | RF09 y RF10 | T044, T046, T073, T078 | `b/unit/prestadores-catalogo/filtros-y-avisos.spec.ts`, `b/integration/prestadores-catalogo/integraciones-futuras.spec.ts`, `f/prestadores-catalogo/busqueda.spec.ts` |
| CA-BUS-08 | RF09 y RF10 | T043, T052, T079 | `b/contract/prestadores-catalogo/busqueda-publica.spec.ts`, `b/integration/prestadores-catalogo/ciclo-servicios.spec.ts`, `b/integration/prestadores-catalogo/privacidad-publica.spec.ts`, `f/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` |
| CA-CAT-01 | RF39 | T054, T061, T079 | `b/contract/prestadores-catalogo/categorias.spec.ts`, `f/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` |
| CA-CAT-02 | RF39, RF08 y RF10 | T056, T062, T064 | `b/integration/prestadores-catalogo/autorizacion-y-categorias.spec.ts`, `b/integration/prestadores-catalogo/visibilidad-categorias.spec.ts` |
| CA-CAT-03 | RF39 | T054, T056, T058, T079 | `b/contract/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/autorizacion-y-categorias.spec.ts`, `f/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` |
| CA-CAT-04 | RF39 y RF08 | T056, T062, T064 | `b/integration/prestadores-catalogo/autorizacion-y-categorias.spec.ts`, `b/integration/prestadores-catalogo/visibilidad-categorias.spec.ts` |
| CA-CAT-05 | RF39 | T056, T059, T060, T079 | `b/integration/prestadores-catalogo/autorizacion-y-categorias.spec.ts`, `f/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` |
| CA-CAT-06 | RF39 | T056, T060, T079 | `b/integration/prestadores-catalogo/autorizacion-y-categorias.spec.ts`, `f/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` |
| CA-CAT-07 | RF39 | T054, T062, T064, T079 | `b/contract/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/visibilidad-categorias.spec.ts`, `f/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` |
| CA-CAT-08 | RF39 y RF08 | T055, T061, T064 | `b/unit/prestadores-catalogo/clasificaciones.spec.ts`, `b/integration/prestadores-catalogo/visibilidad-categorias.spec.ts` |
| CA-CAT-09 | RF39, RF08 y RF10 | T055, T064, T069 | `b/unit/prestadores-catalogo/clasificaciones.spec.ts`, `b/integration/prestadores-catalogo/visibilidad-categorias.spec.ts`, `b/integration/prestadores-catalogo/redis-revision.spec.ts` |
| CA-CAT-10 | RF39, RF09 y RF10 | T049, T064, T069 | `b/integration/prestadores-catalogo/visibilidad-categorias.spec.ts`, `b/integration/prestadores-catalogo/redis-revision.spec.ts` |
| CA-CAT-11 | RF39 | T095 a T100 | `b/unit/prestadores-catalogo/unicidad-nombres.spec.ts`, `b/integration/prestadores-catalogo/nombres-unicos-clasificaciones.spec.ts`, `b/contract/prestadores-catalogo/unicidad-nombres.spec.ts`, `b/integration/prestadores-catalogo/unicidad-concurrencia.spec.ts` |
| CA-CAT-12 | RF39 | T098, T099, T100 | `b/unit/prestadores-catalogo/unicidad-nombres.spec.ts`, `b/integration/prestadores-catalogo/nombres-unicos-clasificaciones.spec.ts`, `b/contract/prestadores-catalogo/unicidad-nombres.spec.ts`, `b/integration/prestadores-catalogo/unicidad-concurrencia.spec.ts` |
| CA-CAT-13 | RF39 | T100 | `b/contract/prestadores-catalogo/unicidad-nombres.spec.ts`, `b/integration/prestadores-catalogo/unicidad-concurrencia.spec.ts` |
| CA-CAT-14 | RF39 | T099, T100 | `b/integration/prestadores-catalogo/nombres-unicos-clasificaciones.spec.ts`, `b/contract/prestadores-catalogo/unicidad-nombres.spec.ts`, `b/integration/prestadores-catalogo/unicidad-concurrencia.spec.ts` |
| CA-PRE-01 | RF06 | T021, T027, T076 | `b/contract/prestadores-catalogo/perfil-y-portafolio.spec.ts`, `f/prestadores-catalogo/perfil-y-portafolio.spec.ts` |
| CA-PRE-02 | RF06 | T021, T027, T076 | `b/contract/prestadores-catalogo/perfil-y-portafolio.spec.ts`, `f/prestadores-catalogo/perfil-y-portafolio.spec.ts` |
| CA-PRE-03 | RF06 | T021, T023, T079 | `b/contract/prestadores-catalogo/perfil-y-portafolio.spec.ts`, `b/integration/prestadores-catalogo/portafolio.spec.ts`, `f/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` |
| CA-PRE-04 | RF06 | T021, T022, T028, T076 | `b/contract/prestadores-catalogo/perfil-y-portafolio.spec.ts`, `b/unit/prestadores-catalogo/perfil-y-portafolio.spec.ts`, `f/prestadores-catalogo/perfil-y-portafolio.spec.ts` |
| CA-PRE-05 | RF06 | T022, T023, T026, T076 | `b/unit/prestadores-catalogo/perfil-y-portafolio.spec.ts`, `b/integration/prestadores-catalogo/portafolio.spec.ts`, `f/prestadores-catalogo/perfil-y-portafolio.spec.ts` |
| CA-PRE-06 | RF06 | T023, T028, T031, T076 | `b/integration/prestadores-catalogo/portafolio.spec.ts`, `f/prestadores-catalogo/perfil-y-portafolio.spec.ts` |
| CA-PRE-07 | RF06 | T023, T029, T076 | `b/integration/prestadores-catalogo/portafolio.spec.ts`, `f/prestadores-catalogo/perfil-y-portafolio.spec.ts` |
| CA-PRE-08 | RF06 | T023, T030, T031, T076 | `b/integration/prestadores-catalogo/portafolio.spec.ts`, `f/prestadores-catalogo/perfil-y-portafolio.spec.ts` |
| CA-SER-01 | RF08 | T034, T038, T077 | `b/contract/prestadores-catalogo/servicios-propios.spec.ts`, `f/prestadores-catalogo/servicios.spec.ts` |
| CA-SER-02 | RF08 | T035, T036, T077 | `b/unit/prestadores-catalogo/estados-servicio.spec.ts`, `b/integration/prestadores-catalogo/ciclo-servicios.spec.ts`, `f/prestadores-catalogo/servicios.spec.ts` |
| CA-SER-03 | RF08 | T034, T036, T079 | `b/contract/prestadores-catalogo/servicios-propios.spec.ts`, `b/integration/prestadores-catalogo/ciclo-servicios.spec.ts`, `f/prestadores-catalogo/categorias.spec.ts`, `b/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` |
| CA-SER-04 | RF08 y RF39 | T035, T038, T064 | `b/unit/prestadores-catalogo/estados-servicio.spec.ts`, `b/integration/prestadores-catalogo/visibilidad-categorias.spec.ts` |
| CA-SER-05 | RF08 | T035, T038, T077 | `b/unit/prestadores-catalogo/estados-servicio.spec.ts`, `f/prestadores-catalogo/servicios.spec.ts` |
| CA-SER-06 | RF08 | T035, T038, T064 | `b/unit/prestadores-catalogo/estados-servicio.spec.ts`, `b/integration/prestadores-catalogo/visibilidad-categorias.spec.ts` |
| CA-SER-07 | RF08 | T035, T039, T077 | `b/unit/prestadores-catalogo/estados-servicio.spec.ts`, `f/prestadores-catalogo/servicios.spec.ts` |
| CA-SER-08 | RF08 y RF10 | T045, T052, T078 | `b/integration/prestadores-catalogo/busqueda-publica.spec.ts`, `b/integration/prestadores-catalogo/ciclo-servicios.spec.ts`, `b/integration/prestadores-catalogo/privacidad-publica.spec.ts`, `f/prestadores-catalogo/busqueda.spec.ts` |
| CA-SER-09 | RF08 | T036, T039, T073 | `b/integration/prestadores-catalogo/ciclo-servicios.spec.ts`, `b/integration/prestadores-catalogo/integraciones-futuras.spec.ts` |

Los 35 escenarios originales son CA-PRE-01 a 08, CA-SER-01 a 09, CA-BUS-01 a 08 y CA-CAT-01 a 10. CA-CAT-11 a CA-CAT-14 los añade la enmienda INC-002-01 (unicidad de nombres de clasificaciones) y no renumeran a los demás. CA-BUS-06 (respaldo con Redis vacío o caído) se verifica en `b/integration/prestadores-catalogo/fundamentos-redis.spec.ts` y `redis-revision.spec.ts`, y en la serie PR01 con Redis detenido.

#### Pruebas de calidad transversales

| Prueba | Alcance en la 002 | Ejecución y archivos | Estado |
|---|---|---|---|
| PR04 / EQ-04 | Matriz de accesos no autorizados de 002 | `backend/test/integration/prestadores-catalogo/seguridad-end-to-end.spec.ts` (T079) | **Aprobada.** La prueba de integración se ejecuta y aprueba en GitHub Actions (n.º 20); la matriz E2E de T079 se ejecutó en local |
| PR07 / EQ-07 | Navegadores a 360, 768 y 1366 px y recorridos manuales | `frontend/test/e2e/prestadores-catalogo/accesibilidad-responsive.spec.ts`: 54 de 54 en 9 proyectos; manual en laptop observado y celular físico sin ejecutar | **Parcial** (EJECUTADA parcial; SC-04 no demostrado). Los 54 de 54 son locales y anteriores a los últimos ajustes visuales; sobre el diseño final de WasiMaki se ejecutaron 30 de 30 pruebas de accesibilidad seleccionadas (no se repitió la matriz completa). La CI no ejecuta Playwright. T080 y T093 cerradas por excepción con riesgo residual aceptado el 2026-11-25 ([informe](../specs/002-prestadores-y-catalogo/evidencia/t080/informe-t080-usabilidad-accesibilidad.md)) |
| PR01 / EQ-01 | 50 usuarios virtuales, 15 min, 1 000 prestadores y 5 000 servicios, con Redis disponible y detenido | `backend/test/performance/prestadores-catalogo.k6.js` (T081, T082) | Medida en local con k6: p95 de 57 a 83 ms, 0 % de errores. La CI no ejecuta k6, así que no hay evidencia de CI de esta medición |
| PR03 / EQ-03 | Una réplica a 25 y 50 usuarios frente a dos réplicas a 50 con el doble de CPU y memoria | mismo escenario k6 y `frontend/scripts/replicas-002.mjs` (T083) | Medida: p95 equivalente (51 ms) y reparto 50/50; no demuestra escalabilidad bajo saturación |
| PR12 (precedente de arquitectura) | Dirección de dependencias y contratos entre módulos | `backend/test/architecture/dependencias.spec.ts` y `prestadores-catalogo.spec.ts` | Aprobadas en local y en GitHub Actions n.º 20 (2 suites, 4 pruebas) |
| Regresión 001 | Composición base de 17 operaciones intacta y regresión de las suites de 001 tras el menú y las enmiendas | `backend/test/contract/prestadores-catalogo/regresion-001-002.spec.ts` y las suites `usuarios-acceso` | Aprobadas (E2E de 001: 8 de 8 en Chromium 360 y 1366; 16 de 16 tras la enmienda de validaciones) |
| Respaldo y restauración | Pareja PostgreSQL y bucket, puerta de restauración y espacio de Redis nuevo | `backend/test/integration/prestadores-catalogo/respaldo-portafolio.spec.ts`, `restauracion-portafolio.spec.ts` (opt-in) | Aprobadas en local y en GitHub Actions n.º 20 (4 suites de infraestructura, 35 pruebas) |

#### Dependencias posteriores a la 002

- **011:** calificaciones; habilita el filtro por calificación (hoy rechazado con 400) y reemplaza el aviso «Calificaciones aún no disponibles».
- **012:** verificación de prestadores y alcance completo de RF45; reemplaza «Verificaciones aún no disponibles».
- **003:** consumirá la elegibilidad de servicios que expone la API interna de Catálogo.
- **008:** el contacto del prestador; la proyección de la 002 omite el teléfono.


### Usuarios y acceso, controles transversales 001

| CA / control | FR / HU / RF | AC / EQ, DA y ADR | Componente y comprobación |
|---|---|---|---|
| CA-REC-08, CA-PER-02 y CA-AUT-01 | FR-026, FR-015 y FR-012 · HU01/HU02 · RF03/RF05/RF04 | AC04/EQ-04 · DA03 · ADR-006/ADR-011 | Usuarios y acceso. `recuperacion-perfil` en I y E, T110. |
| PR04, PR13, PR14 y X-01–X-05 | FR locales de credenciales, sesiones, permisos y recuperación · HU01 · RF01–RF04 | AC04/EQ-04 · DA03 · ADR-006/ADR-009 | Usuarios y acceso y Outbox. `garantias-transversales`, `permisos`, `sesiones`, `recuperacion`, `correo`, T110. |
| X-06/X-07 y X-08 | FR-018/020/021 y contrato 001 · HU01/HU02 · RF01–RF05 | AC04/EQ-04 · DA03 · ADR-003/ADR-006/ADR-011 | Presentación, proxy y Garage. `seguridad-navegador-fotos`, `seguridad-navegador`, `perfil`, `openapi`, T111/T113. |
| PR12 | HU01/HU02 · RF01–RF05 | AC05/EQ-05 · DA08 · ADR-001/ADR-002 | Límites de módulos, capas y composición. `dependencias`, T112. |
| PR02 | Soporte operativo 001 | AC02/EQ-02 · ADR-013 | `salud` HTTPS y caracterización local, T114. |
| PR07 y niveles U/I/C/V/E | FR-019 y los 53 CA · HU01/HU02 · RF01–RF05 | AC07/EQ-07 · DA10 · ADR-004 | Matriz T007, verificador T115 y evidencia de aceptación T116–T118 (ver siguiente apartado); T119 pendiente de cierre. |

#### Evidencia de cierre T116–T117 y su ubicación

| Evidencia | Alcance verificado | Ubicación |
|---|---|---|
| GitHub Actions #5 a #9 | Ejecuciones `success` sobre `d330a06` (#5), `e312f2f` (#6), `a13d0ce` (#7), `47c888e` (#8) y `d534a60` (#9, último commit publicado), comprobadas con la API pública de GitHub: un trabajo `validar` con todos sus pasos en verde. Las #1 a #4 fallaron y se corrigieron. El script `validar-001-ci.sh` termina en `test:coverage:001` con la matriz E exigida. No se pudo leer el recuento: los registros devuelven HTTP 403 y el artefacto exige autenticación; el verde del último paso es la única evidencia remota. | Repositorio remoto; enlaces en `tecnologia/.local/evidencia/001/validacion.md` y en el quickstart. |
| Ensayo de respaldos y recuperación | Reinicio, 8 migraciones, restauración de PostgreSQL y Garage y recuperación de la foto de prueba. | Solo local (`tecnologia/.local/evidencia/001/cierre/t117-operativo-2`, ignorado por Git). |
| Permisos y peticiones manipuladas | Contrato `permisos` 21/21 e integración 10/10; rechazos 400/401/404 contra el entorno local de validación, sin cambios de estado. | Salida de pruebas local; resumen en `validacion.md`. |
| e2e Chromium 360/768/1366 px | 36/36 sobre los cambios de interfaz de T117. | Solo local (`cierre/t117-*`, ignorado por Git). |
| Revisión humana | Parcial: recorridos funcionales confirmados verbalmente y presentación del registro observada a 360, 768 y 1366 px. Sin revisión manual por ancho del resto, sin versión de navegador ni capturas. | `validacion.md`, solo local. |

Limitaciones conservadas: tres fallos intermitentes de navegador sin causa confirmada; Firefox y WebKit constan solo por la CI alojada; el autocompletado de contraseña de Opera normal tras cerrar sesión se atribuye al gestor de contraseñas. La administración queda fuera de 001 (HU25–HU28, RF39–RF45). No se atribuyen PR09–PR11 ni PR15 a esta entrega.

La matriz conserva la cadena de cada CA a su FR y suite. El informe contiene la
versión, el alcance y los resultados. [Matriz de 001](../specs/001-usuarios-y-acceso/test-matrix.md) · [Informe](../specs/001-usuarios-y-acceso/implementation-status.md)

### Solicitudes y cotizaciones 003 · HU07

| HU y requisitos | Atributo y decisiones | Componente y verificación |
|---|---|---|
| HU07 · RF12 · FR-301 a FR-306, FR-315, FR-316 y FR-348 | AC04/EQ-04 y AC06/EQ-06 · DA03 y DA09 · ADR-005, ADR-006 y ADR-011 | Dominio de Solicitudes, Catálogo y Prestadores. CA-BOR, CA-SOL y CA-DAT en `validacion-solicitud.spec.ts`, `datos-personales.spec.ts` y `ciclo-solicitudes.spec.ts`. |
| HU07 · RF13 parcial · FR-307 a FR-312, FR-344 a FR-346 | AC04/EQ-04 · DA11 · ADR-009 y ADR-012 | Solicitudes y registro de avisos. CA-VER, CA-CIE y CA-AVI en `versionado-solicitud.spec.ts` y `ciclo-solicitudes.spec.ts`. |
| HU07 · RF12 · FR-317 a FR-323, FR-327 a FR-329 y FR-347 | AC04/EQ-04 · DA03 y DA11 · ADR-006 y ADR-011 | Autorización, archivos privados y limpieza. CA-ARC y PR04 en `archivos-solicitud.spec.ts`, `seguridad-solicitudes.spec.ts` y `limpieza-solicitudes.spec.ts`. |
| HU07 · recorrido web y API REST | AC07/EQ-07 · DA10 · ADR-004 | `solicitudes.spec.ts` valida las nueve operaciones y sus esquemas. `editor.test.tsx` verifica estados y errores en React. `us1.spec.ts` recorre la aplicación HTTPS con Playwright. |

El [informe de implementación 003](../specs/003-solicitudes-y-cotizaciones/implementation-status.md#9-fase-3--us1-hu07-t043t059) recoge los resultados locales, los pendientes y la ubicación de la evidencia.

### Solicitudes y cotizaciones 003 · HU08, HU10 y HU11 y cierre de la funcionalidad

| HU y requisitos | Atributo y decisiones | Componente y verificación |
|---|---|---|
| HU08 · RF14 · FR-324 a FR-329 y FR-332 a FR-334 | AC04/EQ-04 · DA03 · ADR-006 | Política única de acceso (`politica-acceso.ts`), oportunidades y fotografías por título. CA-OPO y CA-PRI en `oportunidades.spec.ts` y `seguridad-solicitudes.spec.ts`; **PR04 completa** en `seguridad-end-to-end.spec.ts` (320 celdas, 8 identidades, 18 operaciones). |
| HU10 · RF17 y RF18 parcial (E2) · FR-335 a FR-339 | AC09/EQ-09 · DA04 y DA11 · ADR-005 y ADR-012 | Cotizaciones con versiones inmutables y una no retirada por prestador y solicitud. CA-COT y CA-CON en `ciclo-cotizaciones.spec.ts` y `concurrencia.spec.ts`; **CA-ERR-01 a 03 y CP-309** (integridad con interbloqueo real, fallos inyectados y rollback) en `errores-concurrencia.spec.ts`. Las transiciones de la contratación son de otra funcionalidad. |
| HU11 · RF18 y RF19 · FR-340 a FR-343 | AC01/EQ-01 y AC06/EQ-06 · DA02 · ADR-010 | Aclaraciones y comparación neutral. CA-ACL y CA-COT-08/11/12 en `aclaraciones-comparacion.spec.ts`. **PR01 de la 003** (CP-305): `solicitudes-cotizaciones.k6.js` con 20 000 solicitudes y 40 000 cotizaciones. |
| HU07 a HU11 · arquitectura | AC05/EQ-05 · DA08 · ADR-001 y ADR-002 | **PR12:** `test/architecture/solicitudes-cotizaciones.spec.ts` (dominio puro, capas, consumo por `api-publica`, sin ciclos). |
| HU07 a HU11 · recorridos web | AC07/EQ-07 · DA10 · ADR-004 | `us1` a `us4` y `accesibilidad.spec.ts` en Chromium, Firefox y WebKit a 360, 768 y 1366 px. PR07 manual en celular real: pendiente. |
| E1 y E2 | AC08, AC09 · ADR-009 | `diferimientos-e1-e2.spec.ts` y `frontera-004.spec.ts`: sin afirmaciones de entrega de avisos y sin selección ni contratación. |
| Respaldo y restauración (OP-301 a OP-304) | AC08/EQ-08 · DA05 · ADR-005 y ADR-011 | `respaldo-solicitudes.spec.ts` y `restauracion-solicitudes.spec.ts`; procedimiento en `specs/003-solicitudes-y-cotizaciones/operacion.md`. |

### Asistente de búsqueda con IA 007 · HU06

Adición de la 007. No cambia el estado de las decisiones ni de las pruebas pendientes de 001–006. Los resultados son locales, del 2026-12-08, con intérprete simulado y datos ficticios. El 2026-12-11 se confirmaron en GitHub Actions ([ejecución 48875060811](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/48875060811), commit `265ae6c`): calidad, validación 007 (contrato, integración y navegador en 9 proyectos), regresión T033 y controles de SC-707, todos con éxito. La evidencia está en `tecnologia/.local/evidencia/007/`.

| HU y requisitos | Atributo y decisiones | Componente y verificación (resultado real) |
|---|---|---|
| HU06 · RF11 · CA-IA-01 a CA-IA-08 | AC05/EQ-05 · DA06 · ADR-007 y ADR-008 | `interpretar-busqueda.ts` y `confirmar-busqueda-asistida.ts` en Catálogo, con el puerto `asistencia-ia.ts`. **Contrato** `interpretacion` y `confirmacion`: 12/12. **Integración** `catalogo-y-confirmacion` sobre PostgreSQL real aislado: misma página que la búsqueda manual de la 002 y cero llamadas al confirmar. **Unitarias** 59/59. **Navegador** `confirmacion.spec.ts`: 63/63 en 9 proyectos. Evidencia: `us1.md`. |
| HU06 · RF11 · CA-IA-09 a CA-IA-12 · **PR08** | AC08/EQ-08 · DA05 · ADR-007 y ADR-008 | Plazos de 5 s externos y ≤8 s percibidos, cuotas de D-704 en PostgreSQL, pausa y recuperación. **Contrato** `degradacion`: 7/7. **Integración** `cuotas-y-circuito`: 22/22. **Navegador** `degradacion.spec.ts`: 63/63, con mediciones por proyecto. Evidencia: `us2-pr08.md`. |
| HU06 · RF11 · CA-IA-13, CA-IA-14, CA-IA-16 y CA-IA-17 | AC04/EQ-04, privacidad · DA03 y DA10 · ADR-004, ADR-006 y ADR-008 | Validación de entrada, bloqueo de datos personales sin llamar al proveedor, salida no confiable rechazada, errores sin credenciales ni textos. **Integración** `privacidad-y-salida`: 29/29. **Navegador**: aviso previo, bloqueo, corrección y nuevo gesto en las 9 combinaciones. **Reportes seguros** (T036): 6/6. Evidencia: `us3-pr05.md`. |
| HU06 · RF11 · **CA-IA-18 → PR04/EQ-04** | AC04/EQ-04 · DA03 · ADR-006 | Matriz de cinco actores sobre los dos POST (**T031**). `POST /api/v1/busquedas/interpretacion` y `POST /api/v1/busquedas/confirmacion` responden 401 a visitante y a sesión vencida, 403 sin perfil cliente y 200 a cliente y doble perfil. Cero llamadas al intérprete y cero consultas asistidas para los no autorizados. `privacidad-y-salida.spec.ts`. Evidencia: `us3-pr05.md`, sección «C-01». |
| HU06 · RF11 · CA-IA-15 · SC-705 | AC07/EQ-07 · DA10 · ADR-004 | `accesibilidad.spec.ts`: 27/27 en Chromium, Firefox y WebKit a 360, 768 y 1366 px. Observación humana favorable con NVDA + Chrome. **T037 cerrada por la excepción EXC-007-01**: **no se realizaron** las seis observaciones humanas de la guía ni el desglose P1–P9. Riesgo residual a resolver antes de T054. Evidencia: `t037-observacion-lector.md` y `specs/007-asistente-ia/evidencia/excepcion-t037.md`. |
| HU06 · RF11 · CA-IA-19 · SC-706 · **PR05** | AC05/EQ-05 · DA06 · ADR-007 y ADR-008 | Dos adaptadores simulados, inyectados solo por composición. **Búsqueda** `sustitucion-adaptador`: 12/12. **Contratación** de la 004 con cada adaptador (`contratacion-por-adaptador`, T033): 1/1 en T040, fase A. Evidencia: `us3-pr05.md` y `regresion-001-006.md`. |
| HU06 · composición y contratos | AC05/EQ-05 · DA08 · ADR-001 y ADR-002 | **T039:** los 7 contratos son idénticos byte a byte a sus espejos, con inventarios 17/40/58/65/71/74/76 y sin colisiones (16/16). Arquitectura de la 007 con dependency-cruiser: 11/11. Evidencia: `t039-composicion-arquitectura.md`. |
| HU06 · regresión de 001–006 (T040) | AC05/EQ-05 · ADR-002 | Las fases A, B y C se autorizaron y aprobaron: 001 64 + 121, 002 34, 003 por suite, 004 63, 005 26, 006 55, composición 006 sin la asistencia y 007 degradada 6/6. La evidencia histórica de 001–006 quedó idéntica. Evidencia: `regresion-001-006.md`. |
| HU06 · D-705 · **SC-707** | Precisión de la interpretación · ADR-008 | **Corpus** `corpus-d705.json`: 30 casos (20 claros y 10 de tratamiento), verificados contra el catálogo aprobado y validados con 17 pruebas unitarias, incluida la puntuación con simulador (T041, `t041-corpus-d705.md`). **Controles obligatorios en CI** (T038): `.github/workflows/asistente-ia.yml` y `verificar-ci-007.mjs`, con los 4 controles al 100 % en la validación local. **CI en GitHub aprobada** ([ejecución 48875060811](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/48875060811)): los 4 controles al 100 %. **Segunda CI** ([49050106584](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/49050106584), commit `2cfedd2`): los 4 controles al 100 %. **Ejecuciones reales con Gemini (T052–T053, 2026-12-12):** 20/20 y 9/10, y 19/20 y 9/10, **aceptada**, con 60/60 envíos. Evidencia: `t038-ci-simulada.md` y `specs/007-asistente-ia/evidencia/evaluacion-d705.md`. |
| HU06 · FR-704 · T066 | Criterio aplicable · ADR-008 | Una categoría principal sugerida con `especialidad` se aplica como `categoria`; una subcategoría conserva el filtro (decisión del PO del 2026-12-11). `filtroAplicable007` en `resolver-clasificaciones-asistidas.ts`. **Unidad** `interpretacion` 51/51, **contrato** `interpretacion` 7/7, **integración** `catalogo-y-confirmacion` 16/16, con simulador y sin Gemini. |
| HU06 · T054 · D4 | Retención de datos de la asistencia · DA10 | Plazos aprobados por el PO el 2026-12-11: huella y resultado 24 h, intento con cuenta 48 h, contadores hasta `eliminar_en` y métricas 90 días. Migración `RetencionAsistencia1797000000003` y proceso `RetencionAsistencia007`. **Unidad** `retencion` 6/6 e **integración** `retencion` 9/9 con PostgreSQL desechable. **T054 sigue abierta:** D3 pendiente e I-5 abierto (`privacidad-uso-real.md`). |
| HU06 · D-705 · T051 limitada, T052–T053 | Preparación de la evaluación académica · ADR-008 | Composición aislada `evaluacion-aislada-007.ts`, no conectada a la aplicación. Herramienta `evaluar-d705-007.ts`: 60 envíos como máximo, ≤ 10/min, autorización obligatoria y criterio de aceptación T053. **Unidad** `evaluacion-d705-aislada` 18/18 con simulador y 4/4 mutaciones detectadas. **Ejecuciones reales autorizadas por el PO:** 20/20 y 9/10, y 19/20 y 9/10; T053 **aceptada**; 60/60 envíos; coste real US$0; recálculo independiente sin discrepancias. Evidencia: `evaluacion-d705.md` y `dictamen-evaluacion-academica.md` (aprobado por el PO el 2026-12-12). |
| HU06 · T054 · D2 · T067 | Audiencia mayor de edad | Diseño en `control-mayoria-edad.md`: declaración frente a verificación, opción A en vigor y opción C para un eventual piloto. **Trabajo futuro (D-706), no implementado**; uso público bloqueado. |
| HU06 · D-706 | Cierre académico | Terminado: simuladores, Gemini en un entorno aislado y SC-707. Diferido para uso real: T049, T051 pública, T054, T067 y T068. CA-IA-15 por EXC-007-01: las seis observaciones humanas **no se realizaron** y son un requisito previo del uso real. Evidencia: `specs/007-asistente-ia/evidencia/cierre-academico.md`. |

## 5. Diagramas y su evidencia

| Diagrama | Documento | Evidencia que aporta |
|---|---|---|
| Contexto (C4-1) | [Nivel 1](04-modelo-c4/01-nivel1-contexto.md) | Actores y sistemas externos |
| Contenedores (C4-2) | [Nivel 2](04-modelo-c4/02-nivel2-contenedores.md) | Tecnologías y comunicación |
| Componentes (C4-3) | [Nivel 3](04-modelo-c4/03-nivel3-componentes.md) | Módulos y relaciones numeradas |
| Clases y secuencia (C4-4) | [Nivel 4](04-modelo-c4/04-nivel4-codigo.md) | Diseño de AceptarPropuesta |
| Despliegue | [Despliegue](04-modelo-c4/05-despliegue.md) | Nodos y entrega continua |
| Estados | [Requisitos funcionales](01-analisis-de-sistema/03-requisitos-funcionales.md) | Ciclo de vida de solicitud, cotización y contratación |
| Modelo de datos | [Modelo de datos](03-diseno-de-software/modelo-de-datos.md) | Tablas e índice único parcial |

---

[Índice del proyecto](../README.md)
