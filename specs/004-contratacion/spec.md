# Feature Specification: 004 — Contratación

**Feature Branch**: sin rama (no se realizan operaciones Git en esta fase); directorio `specs/004-contratacion`
**Created**: 2026-12-02
**Status**: Aprobada por el Product Owner el 2026-12-02 (D1–D11 con diez precisiones, S-1, S-2 y los cambios necesarios en la 003). Planificada: ver [plan](plan.md) y [tareas](tasks.md). Sin implementación.
**Input**: HU12 y HU13 completas en lo que corresponde a la 004, y HU16 solo en su parte de estado. Requisitos: RF20, RF21, RF22 y RF26 (parcial). Las pruebas PR09, PR10 y PR11 (parte de la 004) y PR04 se incluyen; PR15 queda diferida a la 006.

Los identificadores `FR-4xx`, `SC-4xx` y `CA-CON-…` son exclusivos de la 004 y no reutilizan los de la 001, 002 ni 003.

Esta especificación describe comportamiento observable. Tablas, rutas, orden de bloqueos y pantallas concretas corresponden al plan.

## Resumen funcional (lenguaje llano)

**Para qué sirve.** En la 003 el cliente recibe y compara cotizaciones, pero no puede elegir una. Esta funcionalidad cubre ese paso: el cliente elige una cotización definitiva, el prestador la confirma o la rechaza dentro de un plazo, y al confirmarse queda registrada la contratación.

**Qué hace cada persona.**
- **El cliente** elige una cotización definitiva y vigente de su solicitud. Mientras espera, puede retirar su elección. Si el prestador confirma, la solicitud queda contratada y las demás cotizaciones quedan no seleccionadas. Si el prestador rechaza o no responde, puede elegir otra (o la misma, si sigue disponible).
- **El prestador** ve las selecciones que esperan su respuesta con su plazo visible, y las confirma o rechaza. También ve el resultado de sus cotizaciones.
- **Ambos** consultan sus contrataciones, el detalle de cada una y su historial.

**Qué protege.** Nunca hay dos contrataciones activas para la misma solicitud, repetir una petición no duplica nada, nadie ve datos de contacto de la otra parte y cada cambio de estado deja registrado quién lo hizo y cuándo.

**Qué no hace todavía.** No hay aceptación directa sin confirmación del prestador, ni documento o resumen descargable ni cambios de condiciones (009), ni seguimiento, pagos, finalización o conformidad (005, 010), ni cancelación de una contratación confirmada, calificación o historial general (011), ni entrega de avisos (006).

## Clarifications

### Session 2026-12-02

Decisiones expresas del Product Owner.

- **Confirmación obligatoria.** Toda contratación requiere la confirmación del prestador. La **aceptación directa** (RF20, caso «con condiciones y disponibilidad confirmadas») queda **diferida** y no se declara satisfecha (ver [Diferimientos](#diferimientos)).
- **Cotización durante la espera.** Permanece `ACTIVA` mientras la selección está pendiente, pero **no puede modificarse ni retirarse** durante ese tiempo.
- **Tras un rechazo o vencimiento.** La cotización vuelve a estar disponible solo si sigue vigente y cumple las reglas de elegibilidad.
- **Retirar ≠ cancelar.** Retirar una selección **pendiente** es de la 004. Cancelar una contratación **confirmada** es de la 011.
- **Solicitud.** Permanece `ABIERTA` durante la selección pendiente y pasa a `CONTRATADA` únicamente al confirmarse.
- **Lecturas.** Listados sencillos de contrataciones para cliente y prestador, detalle e historial.
- **Avisos.** Se registran; su entrega pertenece a la 006.
- **Instantánea.** Se guarda una instantánea inmutable mínima de los términos aceptados, sin adelantar la 009.
- **Plazo.** Máximo 24 horas, limitado por la vigencia de la cotización.
- **Controles.** Se conservan concurrencia, idempotencia, integridad, permisos y trazabilidad.
- **S-1 (aprobada).** La elegibilidad es la que ya entrega la 003 (tipo definitivo, no retirada, vigente, sin pendiente de revisión, solicitud abierta), sin consultas nuevas a la 002. Se mantienen los controles de permisos, vigencia y seguridad existentes.
- **S-2 (aprobada).** Una selección retirada queda `CANCELADA` con su causa registrada. Retirar una selección pendiente (004) se distingue de cancelar una contratación confirmada (011).
- **Cambios en la 003 (autorizados).** Ampliar estados, APIs públicas y reglas relacionadas con la selección y la contratación, sin romper el comportamiento existente de 001, 002 y 003.
- **Ejemplo US-001** de `docs/05-gestion/03-sdd-spec-kit.md` actualizado el 2026-12-02 para eliminar sus contradicciones, conservando su trazabilidad.
- **Resto de D1–D11 del análisis (aprobadas):** la selección se hace sobre la lectura real de la 003 (`cotización vigente` y `validación de cliente y disponibilidad`); nueva versión y retiro de una cotización con selección pendiente se rechazan; retirar la selección al editar o cerrar la solicitud es de la 004 (E1 de la 003); el error para quien no es el cliente es 404 y no 403; el estado de la solicitud y de la cotización es visible en las listas existentes.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Elegir una cotización (HU12, Priority: P1)

El cliente revisa las cotizaciones de su solicitud abierta y elige una definitiva y vigente. Se le muestra un resumen de lo que elige y el plazo de 24 horas del prestador, y confirma su decisión.

**Why this priority**: Es el inicio de la contratación y el paso que la 003 dejó pendiente.

**Independent Test**: Con datos ficticios, elegir una cotización definitiva y vigente de una solicitud abierta y comprobar que queda una selección pendiente con plazo, que la solicitud sigue abierta y que repetir la petición no crea otra.

**Acceptance Scenarios**:

1. **Given** una solicitud `ABIERTA` del cliente y una cotización `DEFINITIVA`, vigente y sin motivos de no aceptabilidad, **When** el cliente la elige, **Then** se crea una contratación `EN_CONFIRMACION` con fecha límite igual al menor entre 24 horas y la vigencia de la cotización, la cotización sigue `ACTIVA` y la solicitud sigue `ABIERTA`.
2. **Given** una cotización `ESTIMADA`, vencida, retirada, pendiente de revisión o de una solicitud no abierta, **When** el cliente intenta elegirla, **Then** se rechaza sin cambiar nada y se indica el motivo.
3. **Given** una contratación activa en la solicitud, **When** se intenta elegir otra cotización, **Then** se rechaza con conflicto.
4. **Given** quien no es el cliente dueño de la solicitud, **When** intenta elegir, **Then** responde como recurso inexistente.
5. **Given** que la cotización cambió desde que el cliente la vio, **When** confirma su elección, **Then** se rechaza por versión desactualizada y el cliente debe revisarla de nuevo.

---

### User Story 2 - Confirmar, rechazar o dejar vencer la selección (HU12, RF21, Priority: P1)

El prestador ve la selección pendiente con su plazo y la confirma o la rechaza. Si no responde, vence.

**Why this priority**: Sin la respuesta del prestador no hay contratación.

**Independent Test**: Con una selección pendiente, confirmar, rechazar y dejar vencer en tres casos distintos y comprobar los efectos en contratación, cotizaciones y solicitud.

**Acceptance Scenarios**:

1. **Given** una selección pendiente dentro de su plazo, **When** el prestador autor la confirma, **Then** la contratación pasa a `CONFIRMADA`, su cotización a `SELECCIONADA`, las demás cotizaciones no retiradas de la solicitud a `NO_SELECCIONADA` y la solicitud a `CONTRATADA`, todo en una sola operación atómica.
2. **Given** una selección pendiente, **When** el prestador la rechaza, **Then** pasa a `RECHAZADA`, la cotización queda disponible solo si sigue vigente y elegible y la solicitud sigue `ABIERTA`.
3. **Given** una selección pendiente cuya fecha límite pasó, **When** se procesa el vencimiento o el prestador intenta confirmar, **Then** queda `VENCIDA` y no puede confirmarse, aunque el proceso periódico no haya corrido todavía.
4. **Given** una selección ya resuelta, **When** se repite la misma respuesta con la misma clave, **Then** se devuelve el mismo resultado sin efectos nuevos; con otra clave, se rechaza por estado.
5. **Given** quien no es el prestador autor de la cotización, **When** intenta responder, **Then** responde como recurso inexistente.

---

### User Story 3 - Retirar una selección pendiente (RF13/E1, Priority: P2)

El cliente puede retirar su selección mientras espera. También se retira sola cuando el cliente edita de forma relevante o cierra la solicitud.

**Why this priority**: Completa el diferimiento E1 de la 003 y evita selecciones colgadas.

**Independent Test**: Con una selección pendiente, retirarla, y repetir con edición relevante y con cierre de la solicitud.

**Acceptance Scenarios**:

1. **Given** una selección pendiente, **When** el cliente la retira, **Then** la contratación queda `CANCELADA` con causa `SELECCION_RETIRADA` y la cotización vuelve a estar disponible si sigue vigente y elegible.
2. **Given** una selección pendiente, **When** el cliente edita la solicitud con un cambio relevante (la 003 marca las cotizaciones «pendientes de revisión») o la cierra, **Then** en la misma operación la selección queda `CANCELADA` con la causa correspondiente, y la edición o el cierre no se completan sin ese efecto.
3. **Given** una contratación `CONFIRMADA`, **When** se intenta retirarla, editar o cerrar la solicitud, **Then** se rechaza; cancelar una contratación confirmada no existe en esta funcionalidad.

---

### User Story 4 - Consultar contrataciones y resultados (HU13, HU16 estado, Priority: P2)

Cliente y prestador consultan una lista sencilla de sus contrataciones, el detalle de cada una y su historial. El prestador ve además el resultado de sus cotizaciones.

**Why this priority**: Sin avisos entregados (006), esta es la única forma en que el prestador sabe que debe responder dentro de 24 horas.

**Independent Test**: Con contrataciones en distintos estados, comprobar que cada persona lista solo las suyas, con el estado, el plazo y el historial, y que el prestador ve «selección pendiente», «seleccionada» o «no seleccionada» en sus cotizaciones.

**Acceptance Scenarios**:

1. **Given** contrataciones de varias personas, **When** una persona lista las suyas, **Then** ve solo aquellas en las que participa, paginadas, en orden estable y filtrables por estado.
2. **Given** una contratación, **When** un participante abre el detalle, **Then** ve estado, partes sin datos de contacto, términos aceptados (instantánea), fecha límite y su historial de transiciones con responsable y fecha.
3. **Given** quien no participa, **When** consulta un detalle o historial, **Then** responde como recurso inexistente.
4. **Given** una cotización con selección pendiente, confirmada o no seleccionada, **When** su autor o el cliente la consulta, **Then** se muestra ese resultado.

---

### User Story 5 - Registrar avisos sin entregarlos (RF22, Priority: P3)

Cada resultado deja registrado el aviso que corresponde a cada destinatario, sin entregarlo.

**Why this priority**: Prepara la 006 sin adelantarla; no condiciona el resto.

**Independent Test**: Para cada resultado, comprobar que se registra exactamente un aviso por destinatario y que repetir la operación no lo duplica.

**Acceptance Scenarios**:

1. **Given** cualquier resultado (selección recibida, confirmada, rechazada, vencida, retirada, cotización no seleccionada), **When** la operación se confirma, **Then** existe un aviso registrado por destinatario, con solo identificadores, en la misma transacción.
2. **Given** que el registro del aviso falla, **When** se ejecuta la operación, **Then** la operación completa se revierte (no hay aviso sin hecho ni hecho sin aviso).
3. **Given** cualquier aviso registrado, **Then** no se afirma que se envió, se mostró ni se leyó.

---

### User Story 6 - Integridad bajo concurrencia y repetición (EQ-09, Priority: P1)

La contratación se mantiene correcta aunque varias personas actúen a la vez o repitan peticiones.

**Why this priority**: Es el riesgo R01 y la razón de que esta funcionalidad sea del MVP.

**Independent Test**: PR09 (100 repeticiones con 10 intentos simultáneos) y PR10 (misma clave), más carreras entre confirmar, vencer, retirar, editar y cerrar.

**Acceptance Scenarios**:

1. **Given** 10 intentos simultáneos de elegir cotizaciones de una misma solicitud, **When** terminan, **Then** exactamente una contratación queda activa y los demás reciben una respuesta controlada; se cumple en 100 repeticiones.
2. **Given** una selección pendiente, **When** confirmar, rechazar, vencer, retirar, editar la solicitud y cerrarla ocurren a la vez, **Then** exactamente una gana y las demás reciben una respuesta controlada, sin estados mezclados.
3. **Given** una falla durante el guardado, **When** se ejecuta cualquier operación, **Then** no queda ningún efecto parcial.

### Edge Cases

- La vigencia de la cotización termina en menos de 24 horas: el plazo es la vigencia. Si ya terminó, no se puede elegir.
- La cotización de una selección pendiente vence antes de la fecha límite: la fecha límite nunca la supera, así que la selección vence primero o a la vez.
- El prestador tiene una selección pendiente y quiere retirar su cotización: debe rechazar la selección primero.
- Rechazo y nueva elección de la misma cotización: se permite mientras siga vigente y elegible; cada intento es otra contratación con su historial.
- Cuentas con ambos perfiles: se evalúa el papel de la persona en cada contratación; nadie puede elegir su propia cotización (regla existente de la 003).
- La solicitud se cierra o se edita con relevancia justo cuando el prestador confirma: gana una sola operación.
- Cotizaciones ya vencidas o pendientes de revisión de otros prestadores: al confirmarse una contratación, también quedan `NO_SELECCIONADA` (se excluyen solo las retiradas).
- Selecciones pendientes de una solicitud cerrada por otra vía: no deben quedar abiertas; el cierre las cancela.

## Requirements *(mandatory)*

### Functional Requirements

**Elegir (RF20)**
- **FR-401**: El cliente dueño de una solicitud `ABIERTA` MUST poder elegir una cotización `DEFINITIVA`, vigente y sin motivos de no aceptabilidad. Toda elección crea una contratación `EN_CONFIRMACION`.
- **FR-402**: El sistema MUST rechazar la elección de una cotización estimada, vencida, retirada, pendiente de revisión, de una solicitud no abierta, ya seleccionada o no seleccionada, o cuya versión no coincida con la que el cliente revisó.
- **FR-403**: La fecha límite MUST ser el menor entre 24 horas desde la elección y la vigencia de la cotización, y MUST ser visible para ambas partes. El plazo de 24 horas es un parámetro de configuración que nunca puede superar las 24 horas.
- **FR-404**: Una solicitud MUST tener como máximo una contratación activa (`EN_CONFIRMACION` o `CONFIRMADA` en esta funcionalidad), garantizado aun si la validación previa falla por concurrencia.
- **FR-405**: La elección MUST guardar una instantánea inmutable de los términos aceptados (identificador y versión de la cotización, alcance, exclusiones, materiales, mano de obra, precio y su forma de cálculo, plazo, condiciones de pago, vigencia y versión de trabajo de la solicitud) y las partes. No se puede modificar ni borrar. No habrá descarga ni versiones posteriores (009).
- **FR-406**: Mientras haya una selección pendiente, la cotización elegida MUST seguir `ACTIVA` y el sistema MUST rechazar su modificación y su retiro, con un error de conflicto distinguible.

**Responder (RF21)**
- **FR-407**: El prestador autor MUST poder confirmar o rechazar una selección pendiente solo antes de la fecha límite. La comprobación de la hora se hace en la propia operación y no depende del proceso periódico.
- **FR-408**: Una selección sin respuesta antes de su fecha límite MUST pasar a `VENCIDA` mediante un proceso periódico que no deja selecciones vencidas pendientes.
- **FR-409**: Tras `RECHAZADA` o `VENCIDA`, la cotización MUST quedar disponible de nuevo únicamente si sigue vigente, no está retirada ni pendiente de revisión, y la solicitud sigue `ABIERTA`.

**Resultado (RF22)**
- **FR-410**: Al confirmarse, en una sola operación atómica, el sistema MUST: pasar la contratación a `CONFIRMADA`, la cotización a `SELECCIONADA`, las demás cotizaciones no retiradas de la solicitud a `NO_SELECCIONADA` (sin afectar la calificación del prestador) y la solicitud a `CONTRATADA`, que deja de recibir cotizaciones y de poder editarse o cerrarse.
- **FR-411**: Las cotizaciones `SELECCIONADA` y `NO_SELECCIONADA` MUST rechazar modificación y retiro.

**Retiro de una selección pendiente (E1)**
- **FR-412**: El cliente MUST poder retirar una selección pendiente, que queda `CANCELADA` con causa `SELECCION_RETIRADA`.
- **FR-413**: Editar de forma relevante o cerrar una solicitud con selección pendiente MUST cancelar esa selección (causas `SOLICITUD_EDITADA` y `SOLICITUD_CERRADA`) dentro de la misma operación. La cancelación de una contratación confirmada no existe en esta funcionalidad.

**Estado, historial y lecturas (RF26, HU13, HU16 estado)**
- **FR-414**: Cada transición MUST registrar contratación, estado anterior y nuevo, causa, responsable (o «sistema» para el vencimiento) y fecha, de forma inmutable. Solo se permiten las transiciones de la 004: creación `EN_CONFIRMACION`; `CONFIRMADA`, `RECHAZADA`, `VENCIDA` y `CANCELADA` desde `EN_CONFIRMACION`.
- **FR-415**: Cliente y prestador MUST poder listar las contrataciones en las que participan (paginado, orden estable, filtro por estado), ver el detalle y ver el historial. Las respuestas no incluyen datos de contacto.
- **FR-416**: El resultado (selección pendiente, seleccionada, no seleccionada) MUST ser visible en las vistas de cotizaciones de la 003 para el autor y para el cliente, y el estado `CONTRATADA` en las de solicitudes.

**Avisos (RF22 parcial)**
- **FR-417**: Cada resultado MUST registrar, en la misma transacción, un aviso por destinatario con solo identificadores: selección recibida (prestador), confirmada, rechazada, vencida (cliente; la vencida también al prestador), retirada (prestador) y no seleccionada (autores de las demás cotizaciones). El registro es idempotente y nunca se presenta como enviado, mostrado ni leído.

**Seguridad, idempotencia y concurrencia**
- **FR-418**: Elegir, confirmar, rechazar y retirar MUST exigir sesión, protección contra falsificación de origen y clave de idempotencia. Repetir con la misma clave devuelve el mismo resultado sin efectos nuevos; reutilizarla con otro contenido se rechaza.
- **FR-419**: La participación MUST comprobarse en cada operación: el cliente es el dueño de la solicitud y el prestador es el autor de la cotización. Un recurso ajeno responde como inexistente.
- **FR-420**: Las operaciones que cambian el estado MUST ser atómicas y seguras ante concurrencia. Ante carreras entre elegir, confirmar, rechazar, vencer, retirar, editar y cerrar, exactamente una prevalece y las demás reciben una respuesta controlada.
- **FR-421**: La 004 MUST NOT producir los estados `EN_EJECUCION`, `CIERRE_SOLICITADO`, `FINALIZADA` ni `COMPLETADA`, ni cancelar una contratación confirmada, ni simularlos.

**Interfaz web**
- **FR-422**: La aplicación web MUST ofrecer: elegir desde la comparación y el detalle de una cotización, con resumen, plazo de 24 horas y confirmación explícita; la lista de contrataciones por papel con el plazo destacado para el prestador; el detalle con historial y las acciones permitidas (confirmar, rechazar o retirar); y los estados de cotización y solicitud. Debe ser utilizable a 360, 768 y 1366 px, con estados de carga, vacío y error, teclado y lector de pantalla, y sin pantallas provisionales.

### Key Entities

- **Contratación**: vínculo entre una solicitud, una cotización (con su versión), el cliente y el prestador; con estado, fecha límite, versión de control y causa de su último cambio.
- **Instantánea de términos**: copia inmutable de lo aceptado al elegir; es la versión 1 del acuerdo.
- **Transición**: registro inmutable de cada cambio de estado de una contratación.
- **Aviso de contratación**: registro de un destinatario y un resultado, solo con identificadores.
- **Estado ampliado de cotización y solicitud**: `SELECCIONADA` y `NO_SELECCIONADA` en cotizaciones; `CONTRATADA` en solicitudes.

### Business Rules

- Una contratación activa por solicitud; los estados terminales (`RECHAZADA`, `VENCIDA`, `CANCELADA`) liberan la solicitud.
- La selección pendiente no cambia el estado de la solicitud ni de la cotización; solo bloquea su modificación y retiro.
- La instantánea no cambia nunca. Los términos de una cotización con selección pendiente tampoco.
- Rechazar o dejar vencer no penaliza al prestador.
- «Elegible» significa: cotización definitiva, no retirada, vigente y sin motivos de no aceptabilidad, con la solicitud `ABIERTA` (supuesto S-1).

### Permissions

| Operación | Cliente dueño | Prestador autor | Otra persona | Administrador |
|---|---|---|---|---|
| Elegir una cotización | Sí | No | No (404) | No |
| Retirar selección pendiente | Sí | No | No (404) | No |
| Confirmar o rechazar | No | Sí | No (404) | No |
| Listar, detalle e historial | Los suyos | Los suyos | No (404) | No |

### Respuestas de error observables

Mismo formato `{ codigo, mensaje, detalles }` de la 003. Códigos nuevos mínimos del plan: contratación activa existente, selección no pendiente, selección vencida, cotización con selección pendiente (no modificable ni retirable) y cotización no aceptable. El resto reutiliza los de la 003 (versión desactualizada, clave de idempotencia reutilizada, recurso no disponible, datos inválidos).

## Diferimientos

- **D-01 · RF20 parcialmente diferido: aceptación directa.** Sin confirmación del prestador y con estado `CONFIRMADA` desde el inicio. No se implementa y **su criterio de aceptación no se declara satisfecho**. Requiere definir cómo se comprueba la «disponibilidad confirmada», que hoy no existe como dato (RF06 la define como declarativa y sin reserva).
- **D-02 · RF22 y HU13 parciales:** se registra el aviso; entrega, visualización y lectura son de la 006. **PR15** (falla del proveedor sin deshacer la operación) se verificará con la 006.
- **D-03 · RF26 y HU16 parciales:** solo el estado y las transiciones de la 004; las demás transiciones y el seguimiento son de las 005, 010 y 011.
- **D-04 · RF23–RF25:** resumen descargable, documento y cambios de condiciones, de la 009.
- **D-05 · RF33:** cancelación de una contratación confirmada, de la 011.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-401**: En 100 repeticiones con 10 elecciones simultáneas sobre la misma solicitud, queda exactamente una contratación activa en cada repetición (PR09).
- **SC-402**: Repetir elegir, confirmar, rechazar o retirar con la misma clave no crea ningún registro, transición ni aviso adicional (PR10).
- **SC-403**: Toda combinación estado × operación de la 004 produce solo las transiciones permitidas; las demás se rechazan sin cambiar datos (PR11, parte de la 004).
- **SC-404**: Ninguna respuesta de la 004 contiene datos de contacto ni datos de otras personas; los accesos ajenos son indistinguibles de un recurso inexistente (PR04).
- **SC-405**: Ante una falla simulada en cualquier punto de una operación, no queda ningún efecto parcial (EQ-09).
- **SC-406**: Una selección pendiente nunca permanece más de la fecha límite más el intervalo del proceso periódico sin pasar a `VENCIDA`, y nunca puede confirmarse después de esa fecha.
- **SC-407**: Con los volúmenes de datos de la 003, los listados y detalles de la 004 responden en menos de 2 segundos en el percentil 95.
- **SC-408**: Un cliente completa la elección en 3 interacciones o menos desde la comparación, y un prestador confirma o rechaza desde su lista en 2 o menos; verificado a 360, 768 y 1366 px.
- **SC-409**: Las suites existentes de 001, 002 y 003 siguen pasando salvo los cambios previstos y aprobados en sus dominios cerrados y en la frontera con la 004.

## Assumptions

### Documented Decisions and Working Assumptions

- **S-1 (aprobada).** «Reglas de elegibilidad» al volver a estar disponible una cotización y al elegirla se limita a lo que expone la 003 (tipo definitivo, no retirada, vigente, sin pendiente de revisión, solicitud abierta). No se vuelve a evaluar la elegibilidad del catálogo del prestador.
- **S-2 (aprobada).** `CANCELADA` es el estado final de una selección retirada, con la causa registrada; la cancelación de una confirmada (011) reutilizará el estado con otra causa. No se crea un estado `RETIRADA` nuevo.
- **S-3.** El proceso periódico de vencimiento sigue el patrón de procesos de la 003 y se ejecuta en el mismo monolito.
- **S-4.** Los avisos de la 004 se registran en la misma estructura de avisos de negocio de la 003 (ampliada), no en el envío de la 006.
- **S-5.** Ninguna acción de la 004 requiere administrador, pago ni servicios externos.
- **S-6.** Se reutilizan PostgreSQL, Redis, Garage, idempotencia, autenticación y composición existentes, sin nuevos entornos Docker de uso habitual.

### Dependencies

| Funcionalidad | Dependencia |
|---|---|
| 001 | Identidad, sesión, perfiles habilitados e idempotencia compartida. |
| 002 | Ninguna lectura nueva. |
| 003 | Lecturas de cotización vigente y de cliente y disponibilidad. **Cambios autorizados por el Product Owner el 2026-12-02**, que se harán en la implementación: ampliar los dominios de estado de cotización y solicitud; añadir en las APIs públicas el registro de la contratación, el retiro de la selección, marcar seleccionada y no seleccionadas y la guarda de modificación y retiro; ajustar editar y cerrar solicitud; cerrar los tres `todo` de `frontera-004` y actualizar CA-FRO-01 y los dominios cerrados. |
| 005, 010, 011 | Consumirán las transiciones de la 004 sin cambiar su propietario (Contrataciones). |
| 006 | Entregará los avisos registrados. |
| 009 | Ampliará la instantánea y añadirá acuerdo, documento y cambios. |

### Pending Clarifications

Ninguna. S-1, S-2 y el alcance de las modificaciones de la 003 están aprobados.

### Source References

`docs/01-analisis-de-sistema/02-historias-de-usuario.md` (HU12, HU13, HU16); `03-requisitos-funcionales.md` (RF20–RF22, RF26 y ciclo de vida); `09-glosario.md`; `docs/02-arquitectura-software/api-rest.md`; `docs/03-diseno-de-software/modelo-de-datos.md` y `diseno-interno-de-modulos.md`; `docs/02-arquitectura-software/seguridad-y-privacidad.md`; `docs/05-gestion/02-backlog-y-sprints.md` y `04-pruebas.md` (PR04, PR09–PR11, PR15); `specs/003-solicitudes-y-cotizaciones/spec.md` (E1, E2, FR-341, CA-FRO-01) y `plan.md` («Frontera con 004 y 006»).
