# Especificación de funcionalidad 005 — Finalización y conformidad

**Rama:** `005-finalizacion-conformidad` · **Estado:** Borrador para aprobación del Product Owner · **Fecha:** diciembre de 2026
**Historias:** HU18 (finalizar el trabajo y conformidad) y HU19 (observaciones sobre la finalización) · **Requisitos:** RF26 (estado y cierre), RF30, RF31, RF32 · **Pruebas de plan:** PR04, PR09, PR10, PR11 (parte 005)
**Depende de:** 001 (identidad), 003 (solicitudes y cotizaciones), 004 (contratación confirmada). **Prepara:** 006 (entrega de avisos), 009 (acuerdo), 010 (avances y pagos), 011 (cancelación y soporte), 012 (disputas).

## Resumen funcional

Cuando una contratación está **confirmada**, el prestador puede declarar que terminó el trabajo (**solicitar el cierre**). El cliente revisa y puede registrar **observaciones** (cosas que faltan o están mal); el prestador las **atiende** con una respuesta escrita y el cliente las da por **resueltas**. Cuando el cliente está conforme, registra su **conformidad**: la contratación pasa a `FINALIZADA` y la solicitud a `COMPLETADA`, en una sola operación atómica. A partir de ahí todo queda de solo lectura y conserva su historial.

La conformidad la da **solo el cliente**. No hay cierre automático por silencio ni plazos de conformidad: si el cliente no responde o hay un desacuerdo prolongado, la contratación queda en `CIERRE_SOLICITADO` y es **identificable** (con la fecha de la solicitud de cierre y las observaciones sin resolver) para que 011 y 012 la traten. Esta funcionalidad **no** hace avances, pagos, acuerdo descargable, entrega de avisos, calificaciones, cancelación de confirmadas ni disputas.

## Clarificaciones y decisiones del Product Owner

Aprobadas al revisar el análisis de la 005. Cada una queda incorporada en los requisitos que se indican.

- **D1 — Nombre y alcance.** La funcionalidad se llama «005 — Finalización y conformidad». Los avances y los pagos (010) quedan fuera. El estado `EN_EJECUCION` pertenece a 010 y **no** se crea aquí: el camino de la 005 es `CONFIRMADA → CIERRE_SOLICITADO → FINALIZADA` (FR-501, FR-512).
- **D2 — Conformidad con observaciones atendidas.** El cliente puede dar su conformidad si **no hay observaciones `ABIERTA`**. Las que estén `ATENDIDA` se resuelven en esa misma operación con resolución `CONFORMIDAD`, sin borrar nada de su historial (FR-509, FR-510).
- **D3 — Sin cierre por silencio ni plazos.** No existe cierre automático ni fecha límite de conformidad. El desacuerdo prolongado es identificable para 011 y 012 sin resolverlo aquí (FR-511).
- **D4 — Modificación de pruebas.** Se autoriza modificar las pruebas de la 004 y anteriores que dependan de que `CONFIRMADA` sea terminal o de que haya 65 operaciones, siempre conservando o reforzando sus comprobaciones (FR-520).
- **Condiciones.** Términos aceptados inmutables (FR-513); `FINALIZADA` y `COMPLETADA` atómicas (FR-510); sin nuevas contrataciones sobre una solicitud `COMPLETADA` (FR-514); el estado es de Contrataciones y las observaciones, de Seguimiento, mediante APIs públicas (FR-516); permisos, privacidad, idempotencia, concurrencia y trazabilidad (FR-517 a FR-519); límites de observaciones justificados (FR-505); sin infraestructura nueva (FR-521); ejecución de pruebas en su propio flujo (FR-522); nada de 006, 009, 010, 011 ni 012 (FR-523); ningún pendiente histórico de la 004 se modifica ni se da por resuelto (FR-524).

## Escenarios de usuario y pruebas

### Historia 1 — El prestador solicita el cierre (prioridad P1)

El prestador autor de una contratación `CONFIRMADA` declara el trabajo terminado. El cliente recibe un aviso registrado y puede revisar.

**Pruebas de aceptación**

1. **Dado** una contratación `CONFIRMADA`, **cuando** su prestador solicita el cierre con la versión vigente, **entonces** pasa a `CIERRE_SOLICITADO`, con una transición inmutable (actor `PRESTADOR`) y un aviso `CIERRE_SOLICITADO` para el cliente, todo en una sola operación.
2. **Dado** una contratación en cualquier otro estado, **cuando** el prestador solicita el cierre, **entonces** 409 `ESTADO_INCOMPATIBLE` y nada cambia.
3. **Dado** una versión desactualizada, **entonces** 409 `VERSION_DESACTUALIZADA`.
4. **Dado** el mismo envío repetido con la misma clave, **entonces** el mismo resultado sin duplicar transición ni aviso; con otro cuerpo, 409 `CLAVE_IDEMPOTENCIA_REUTILIZADA`.
5. **Dado** el cliente, un prestador ajeno o una cuenta cualquiera, **entonces** el cliente recibe 403 y el ajeno 404 `RECURSO_NO_DISPONIBLE`.
6. **Dado** dos solicitudes simultáneas de cierre, **entonces** exactamente una tiene éxito.

### Historia 2 — El cliente registra observaciones y el prestador las atiende (prioridad P1)

El cliente, con el cierre solicitado, registra observaciones concretas; el prestador responde por escrito; el cliente las marca como resueltas.

**Pruebas de aceptación**

1. **Dado** `CIERRE_SOLICITADO`, **cuando** el cliente registra una observación con texto válido, **entonces** queda `ABIERTA` con número consecutivo dentro de la contratación y el prestador recibe un aviso `OBSERVACION_REGISTRADA`.
2. **Dado** una observación `ABIERTA`, **cuando** el prestador responde con texto válido, **entonces** pasa a `ATENDIDA`, guarda la respuesta, su autor y su fecha, y el cliente recibe `OBSERVACION_ATENDIDA`. No se puede responder dos veces.
3. **Dado** una observación `ATENDIDA`, **cuando** el cliente la resuelve, **entonces** pasa a `RESUELTA` con resolución `CLIENTE`. Si no queda satisfecho, registra una **observación nueva**; la anterior no se reabre ni se edita.
4. **Dado** texto vacío, solo espacios, con caracteres de control o fuera de 10 a 1000 caracteres, **entonces** 400 `DATOS_INVALIDOS`.
5. **Dado** 10 observaciones `ABIERTA` en la contratación, **cuando** el cliente registra otra, **entonces** 422 `LIMITE_DE_OBSERVACIONES`. No hay límite del total: al atenderse o resolverse, el cliente puede seguir observando.
6. **Dado** una contratación que no está en `CIERRE_SOLICITADO` (antes de pedir el cierre o ya `FINALIZADA`), **entonces** registrar, responder o resolver devuelve 409 `ESTADO_INCOMPATIBLE`.
7. **Dado** una versión de observación desactualizada, **entonces** 409 `VERSION_DESACTUALIZADA`.
8. **Dado** el cliente respondiendo o el prestador registrando o resolviendo, **entonces** 403; un tercero, 404 `RECURSO_NO_DISPONIBLE`.
9. **Dado** dos acciones simultáneas sobre la misma observación (responder × resolver, responder × responder), **entonces** una tiene éxito y la otra recibe 409 coherente; nunca queda un estado intermedio.
10. **Dado** un texto de observación o de respuesta con marcado HTML (un `<` seguido de una letra, `/`, `!` o `?`), **entonces** 400 `DATOS_INVALIDOS` con el motivo «No admite marcado HTML.», sin reflejar el valor recibido y sin guardar nada. *(Aprobado por el Product Owner el 2026-12-03, opción A: sigue la regla de texto plano que ya aplican 002 y 003; antes decía «se guarda y se muestra escapado».)* El texto que sí se admite se devuelve como texto plano y la interfaz lo muestra siempre escapado.

### Historia 3 — El cliente da su conformidad y todo queda finalizado (prioridad P1)

El cliente conforme cierra el trabajo. La contratación queda `FINALIZADA` y la solicitud `COMPLETADA` atómicamente.

**Pruebas de aceptación**

1. **Dado** `CIERRE_SOLICITADO` sin observaciones, **cuando** el cliente da su conformidad con la versión vigente, **entonces** en una sola operación: contratación `FINALIZADA` (transición con actor `CLIENTE`), solicitud `COMPLETADA` (con su bitácora) y aviso `CONTRATACION_FINALIZADA` para el prestador.
2. **Dado** observaciones `ATENDIDA` y ninguna `ABIERTA`, **cuando** da su conformidad, **entonces** además todas las `ATENDIDA` pasan a `RESUELTA` con resolución `CONFORMIDAD` y la misma fecha de la finalización; su texto, su respuesta y su historial siguen intactos (D2).
3. **Dado** al menos una observación `ABIERTA`, **entonces** 409 `OBSERVACIONES_ABIERTAS` y no cambia nada.
4. **Dado** una falla inyectada tras cualquiera de los pasos, **entonces** se revierte todo: ni estado, ni observaciones, ni solicitud, ni aviso a medias.
5. **Dado** una contratación `FINALIZADA`, **cuando** se repite la conformidad con otra clave, **entonces** 409 `ESTADO_INCOMPATIBLE`; con la misma clave y datos, el resultado original.
6. **Dado** una solicitud `COMPLETADA`, **entonces** no admite nuevas elecciones, ediciones, cierre ni cotizaciones (solo lectura), y ninguna contratación nueva puede crearse sobre ella.
7. **Dado** conformidad simultánea con el registro de una observación nueva, **entonces** o gana la conformidad (la observación recibe 409 `ESTADO_INCOMPATIBLE`) o gana la observación (la conformidad recibe 409 `OBSERVACIONES_ABIERTAS`); nunca existe una `FINALIZADA` con una observación `ABIERTA`.
8. **Dado** el prestador, un tercero o un usuario sin sesión, **entonces** 403, 404 y 401 respectivamente.

### Historia 4 — Consulta del seguimiento por ambas partes (prioridad P2)

Cliente y prestador ven el estado del cierre, las observaciones con sus respuestas y las acciones que pueden realizar ahora.

**Pruebas de aceptación**

1. **Dado** un participante, **cuando** consulta el seguimiento, **entonces** ve el resumen (número de observaciones por estado, fecha de solicitud de cierre y de finalización), las acciones permitidas para su papel y estado, y las observaciones paginadas en orden de número.
2. **Dado** una cuenta ajena o una contratación inexistente, **entonces** 404 `RECURSO_NO_DISPONIBLE` idéntico.
3. **Dado** una contratación aún `CONFIRMADA`, **entonces** el seguimiento existe con cero observaciones y la acción `SOLICITAR_CIERRE` solo para el prestador.
4. **Dado** cualquier respuesta, **entonces** no contiene correos, teléfonos ni identificadores de cuenta; solo el rol de quien escribió.

### Historia 5 — Interfaz responsiva y accesible (prioridad P1)

La contratación gana una sección de seguimiento con las acciones de cada papel, sin pantallas provisionales.

**Pruebas de aceptación**

1. **Dado** 360, 768 y 1366 px, **entonces** no hay desplazamiento horizontal, el foco es visible y todo se recorre con teclado; los diálogos se cierran con Esc y devuelven el foco.
2. **Dado** cada acción (solicitar cierre, observar, responder, resolver, dar conformidad), **entonces** hay confirmación cuando es irreversible, estado de carga, mensaje de error legible y anuncio a lectores de pantalla.
3. **Dado** el cliente a punto de dar conformidad con observaciones `ATENDIDA`, **entonces** el diálogo lo dice explícitamente antes de confirmar.
4. **Dado** una contratación `FINALIZADA` o una solicitud `COMPLETADA`, **entonces** no se ofrece ninguna acción y la lista de la 004 y las lecturas de la 003 muestran el resultado.

## Casos límite

- El prestador solicita el cierre y el cliente nunca responde: queda `CIERRE_SOLICITADO` indefinidamente; es identificable (FR-511); no hay cierre automático (D3).
- Desacuerdo prolongado con una observación `ABIERTA` que el prestador no atiende: no hay forma de finalizar sin cerrar esa observación; se identifica para 011/012.
- El cliente registra una observación y el prestador intenta solicitar de nuevo el cierre: 409 `ESTADO_INCOMPATIBLE`; no hay «retirar la solicitud de cierre» en esta funcionalidad (diferido, D-502).
- Las observaciones `ATENDIDA` y `RESUELTA` no cuentan para el límite de abiertas; no existe límite del total de observaciones, de modo que la revisión nunca queda bloqueada.
- Dos clientes (cuentas) no existen: la contratación tiene un único cliente y un único prestador.
- La solicitud está `CONTRATADA` y la contratación `CIERRE_SOLICITADO`: la elección de otra cotización sigue imposible (la solicitud no está `ABIERTA`).
- Una contratación `FINALIZADA` jamás cambia de estado; ninguna API de la 004 ni de la 005 puede alterarla.
- Reloj: todas las fechas son las del servidor (UTC), no las del cliente.
- Los diferimientos de la 004 (cancelar una confirmada, acuerdo, avisos entregados) siguen diferidos.

## Requisitos funcionales

**Estados y flujo**

- **FR-501** Una contratación `CONFIRMADA` puede pasar a `CIERRE_SOLICITADO` solo por solicitud de su prestador (D1).
- **FR-502** Una contratación `CIERRE_SOLICITADO` puede pasar a `FINALIZADA` solo por conformidad de su cliente (FR-509). No existe otra transición hacia ni desde estos estados.
- **FR-503** El estado `EN_EJECUCION` no se crea ni se usa en esta funcionalidad (pertenece a 010).

**Observaciones**

- **FR-504** El cliente puede registrar observaciones solo mientras la contratación está `CIERRE_SOLICITADO`. Cada una tiene número consecutivo por contratación, texto plano, estado y versión.
- **FR-505** Límites: texto y respuesta de 10 a 1000 caracteres tras recortar espacios, sin caracteres de control; hasta **10 observaciones `ABIERTA`** a la vez y **sin límite del total** por contratación (decisión del Product Owner: la revisión no debe quedar bloqueada). Su justificación está en `research.md` R-04: acotan el abuso y el tamaño de los datos y mantienen manejable la revisión; son constantes de configuración con esos valores por omisión.
- **FR-506** Solo el prestador de la contratación puede atender una observación `ABIERTA` con una respuesta escrita; pasa a `ATENDIDA`. Una observación admite una única respuesta.
- **FR-507** Solo el cliente puede resolver una observación `ATENDIDA`; pasa a `RESUELTA` con resolución `CLIENTE`. Si no está satisfecho, registra otra observación.
- **FR-508** Las observaciones nunca se eliminan, editan ni reabren; su texto, respuesta, autores y fechas son inmutables una vez escritos.

**Conformidad y finalización**

- **FR-509** El cliente puede dar su conformidad solo si la contratación está `CIERRE_SOLICITADO` y no existe ninguna observación `ABIERTA` (D2).
- **FR-510** Al dar la conformidad, en una sola operación atómica: la contratación pasa a `FINALIZADA` con su transición inmutable, la solicitud pasa a `COMPLETADA` con su bitácora, las observaciones `ATENDIDA` pasan a `RESUELTA` con resolución `CONFORMIDAD`, y se registra el aviso al prestador. Cualquier fallo revierte todo.
- **FR-511** No hay cierre automático ni plazos de conformidad (D3). Una contratación en `CIERRE_SOLICITADO` es identificable por su estado, la fecha de la solicitud de cierre (transición inmutable) y el número de observaciones por estado, mediante una consulta indexada pensada para 011 y 012. Esta funcionalidad no resuelve el desacuerdo.
- **FR-512** El historial de transiciones de la 004 registra las dos transiciones nuevas con su actor y su fecha; es de solo inserción.
- **FR-513** Los términos aceptados de la contratación (la instantánea de la 004) siguen siendo inmutables en todos los estados, incluidos los nuevos.
- **FR-514** Una solicitud `COMPLETADA` es de solo lectura y no admite una contratación nueva; el índice único de contrataciones activas y el estado de la solicitud lo garantizan en PostgreSQL.

**Propiedad y seguridad**

- **FR-515** La solicitud pasa de `CONTRATADA` a `COMPLETADA` solo mediante la operación de conformidad; ninguna otra ruta puede producirlo.
- **FR-516** El estado de la contratación pertenece a Contrataciones y solo se cambia mediante su API pública; las observaciones pertenecen al módulo Seguimiento, que coordina cierre, observaciones y conformidad mediante las APIs públicas de Contrataciones, Solicitudes y Notificaciones, sin acceder a sus tablas.
- **FR-517** Toda operación exige sesión, origen en las mutaciones y comprueba que quien actúa participa en la contratación con el papel exigido; un ajeno o inexistente recibe el mismo 404.
- **FR-518** Todas las mutaciones son idempotentes con `Idempotency-Key` y se protegen con versión: la de la contratación para cierre y conformidad, y la de la observación para responder y resolver.
- **FR-519** Concurrencia: los bloqueos siguen el orden global solicitud → cotización → contratación → observaciones (por número), de modo que ninguna pareja de operaciones se bloquea entre sí ni deja un estado incoherente.
- **FR-520** Las pruebas de la 004 y anteriores que dependan de que `CONFIRMADA` sea terminal o de un número de operaciones se actualizan conservando o reforzando sus comprobaciones (D4); se registra cada cambio.
- **FR-521** Se reutiliza la infraestructura integrada (PostgreSQL, Redis, Garage, correo, HTTPS) sin servicios permanentes nuevos.
- **FR-522** Las pruebas de la 005 tienen su propio flujo de integración continua, y los flujos 001, 002, 003 y 004 las excluyen de su selección sin perder las suyas.
- **FR-523** No se incluyen avances, pagos, acuerdo descargable, entrega de avisos, calificaciones, cancelación de confirmadas, soporte ni disputas.
- **FR-524** Los pendientes históricos de la 004 (T071, PR15 y D-01 y siguientes) no se modifican ni se declaran resueltos.

**Avisos**

- **FR-525** Cuatro avisos registrados con solo identificadores (sin texto libre ni datos personales): `CIERRE_SOLICITADO` y `OBSERVACION_ATENDIDA`, al cliente; `OBSERVACION_REGISTRADA` y `CONTRATACION_FINALIZADA`, al prestador. Se registran en la misma transacción; su entrega es de la 006.

**Interfaz**

- **FR-526** La interfaz ofrece, dentro del detalle de la contratación, la sección de seguimiento con las acciones de cada papel (FR-501 a FR-509), el resumen y las observaciones con sus respuestas, a 360, 768 y 1366 px, accesible por teclado y lectores de pantalla.

## Entidades clave

- **Contratación** (004): gana los estados `CIERRE_SOLICITADO` y `FINALIZADA`; sigue siendo la única dueña de su estado.
- **Observación** (nueva, Seguimiento): `id`, contratación, `numero`, autor, `texto` original, `estado` (`ABIERTA`, `ATENDIDA`, `RESUELTA`), `respuesta` con su autor y fecha, `resolucion` (`CLIENTE`, `CONFORMIDAD`) con su autor y fecha, `version`, fechas.
- **Solicitud** (003): gana el estado `COMPLETADA`.
- **Aviso de negocio** (003): gana cuatro tipos y la referencia opcional a la observación.

## Reglas de negocio

1. Solicitar cierre: prestador, `CONFIRMADA`. Observar y resolver: cliente, `CIERRE_SOLICITADO`. Atender: prestador, `CIERRE_SOLICITADO`. Conformidad: cliente, `CIERRE_SOLICITADO`, sin `ABIERTA`.
2. La conformidad resuelve las `ATENDIDA` con resolución `CONFORMIDAD` (D2) y nunca toca las `ABIERTA`.
3. No hay plazos ni cierre automático (D3).
4. `FINALIZADA` y `COMPLETADA` son terminales y de solo lectura.
5. Un cambio de estado de la contratación siempre deja su transición, su actor y su fecha en el historial.

## Permisos

| Operación | Cliente de la contratación | Prestador de la contratación | Ajeno / inexistente | Sin sesión |
|---|---|---|---|---|
| Solicitar cierre | 403 | Sí | 404 | 401 |
| Registrar observación | Sí | 403 | 404 | 401 |
| Atender observación | 403 | Sí | 404 | 401 |
| Resolver observación | Sí | 403 | 404 | 401 |
| Dar conformidad | Sí | 403 | 404 | 401 |
| Consultar seguimiento | Sí | Sí | 404 | 401 |

La administración no actúa en esta funcionalidad (la intervención de soporte es 011).

## Respuestas de error

Formato común `{ codigo, mensaje, detalles }`. 400 `DATOS_INVALIDOS`, `CABECERA_REQUERIDA`; 401; 403 `SIN_PERMISO`, `ORIGEN_NO_ADMITIDO`; 404 `RECURSO_NO_DISPONIBLE`; 409 `VERSION_DESACTUALIZADA`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `ESTADO_INCOMPATIBLE`, `OBSERVACIONES_ABIERTAS`, `OBSERVACION_NO_ABIERTA`, `OBSERVACION_NO_ATENDIDA`, `CONFLICTO_CONCURRENTE`; 413; 422 `LIMITE_DE_OBSERVACIONES`; 503.

## Diferimientos

- **D-501** Pagos, avances y `EN_EJECUCION` → 010.
- **D-502** Retirar una solicitud de cierre, reabrir una observación y cancelar una finalizada → 011 (si se aprueba).
- **D-503** Resolución de desacuerdos y disputas → 012; cancelación e intervención de soporte → 011.
- **D-504** Entrega de los avisos (correo, panel) → 006.
- **D-505** Acuerdo descargable con el cierre → 009; calificaciones y reputación → posteriores.
- **D-506** Adjuntar archivos o fotografías a una observación → posterior; hoy solo texto.

## Criterios de éxito

- **SC-501 (PR09)** En 100 rondas de 10 solicitudes simultáneas de conformidad, cierre y observación sobre una misma contratación, el resultado es siempre uno de los admitidos y nunca existe `FINALIZADA` con una observación `ABIERTA`.
- **SC-502 (PR10)** Cada mutación es idempotente y, con una falla inyectada tras cada paso, no queda ningún efecto parcial.
- **SC-503 (PR11, parte 005)** La matriz estado × estado de contrataciones (ahora 7 estados) solo admite las transiciones previstas, también en PostgreSQL.
- **SC-504 (PR04)** La matriz de permisos de la tabla anterior se cumple en las seis operaciones.
- **SC-505** Cada cambio de estado deja transición inmutable; la resolución por conformidad es auditable y no se borra historial.
- **SC-506** Las lecturas del seguimiento responden con p95 menor de 2 s con 120 contrataciones y 20 observaciones cada una (volumen de prueba).
- **SC-507** El prestador solicita el cierre en 2 interacciones y el cliente da su conformidad en 2, a 360, 768 y 1366 px.
- **SC-508** Las suites de 001 a 004 pasan tras los cambios o se declara el cambio autorizado por D4.
- **SC-509** El desacuerdo prolongado es consultable en una sola consulta indexada (FR-511).

## Supuestos

- **S-1** La contratación confirmada de la 004 es el único punto de partida.
- **S-2** El cliente es siempre quien da por bueno el trabajo (HU18).
- **S-3** El texto de las observaciones es privado entre los dos participantes y de solo texto.
- **S-4** El producto sigue en español de Perú, con la zona horaria visible de la 003.

## Dependencias

- Identidad, sesión e idempotencia (001, 002); solicitudes, cotizaciones y avisos (003); contratación y su historial (004).
- Infraestructura integrada existente (`ayacucho-003-validacion`); ningún servicio nuevo.

## Referencias

`docs/01-analisis-de-sistema/` (RF26, RF30–RF32, HU18, HU19, glosario), `docs/02-arquitectura-software/api-rest.md`, `seguridad-y-privacidad.md`, `docs/05-gestion/` y la constitución v1.0.1. Los documentos de gestión llaman hoy «Seguimiento y cierre» a esta funcionalidad; se actualizan a «Finalización y conformidad» en las tareas de documentación del plan.
