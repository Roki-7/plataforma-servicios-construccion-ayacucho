# Tasks: 004 — Contratación

**Entrada** [Especificación](spec.md), [plan](plan.md), [investigación](research.md), [modelo de datos](data-model.md), [OpenAPI](contracts/openapi.json), [contratos](contracts/README.md), [validación](quickstart.md) y [constitución](../../.specify/memory/constitution.md).

## Formato y convenciones

- Cada tarea usa `- [ ] TNNN [P] [USn] (ETIQUETA) Acción en rutas exactas. **Cierre.** Resultado comprobable. **Dep.** TNNN.`. Las rutas parten de la raíz del repositorio; `BE` = `tecnologia/backend`, `FE` = `tecnologia/frontend`.
- **`[P]`**: archivos distintos, puede avanzar en paralelo cuando se cumplen sus dependencias. Un ID en **Dep.** exige que su cierre esté cumplido.
- **Etiquetas:** `(004)` capacidad nueva; `(EXT)` cambio aditivo en 003, Notificaciones, composición, contratos o CI, con su prueba de protección; `(DOC)` documentación; `(OPS)` operación.
- **Las pruebas de cada historia se escriben antes de su implementación.** Un cierre de «pruebas» significa que fallan por la razón correcta antes de implementar y pasan después.
- Todo se ejecuta en el **entorno integrado existente** (`ayacucho-003-validacion`). No se crea ningún entorno Docker. Los comandos se comprueban con `--listTests` antes de ejecutarse y las suites usan bases efímeras `ayacucho_003_test_*`; no se borran bases, volúmenes ni buckets existentes.
- La evidencia de ejecución se deposita en `tecnologia/.local/evidencia/004/` y se referencia en `specs/004-contratacion/implementation-status.md`. **Lo no ejecutado no se declara probado.** PR15 y la aceptación directa permanecen diferidas (D-01, D-02).
- Esta lista no implementa nada. Ninguna tarea incluye `git add`, `commit`, `push` ni `merge`: los hace el Product Owner.

## Fase 1 — Preparación

**Objetivo.** Línea base, soporte de pruebas y atajos, sin código de producción.

- [x] T001 [P] (DOC) Registrar la línea base (SHA de `main`, 58 operaciones, 20 migraciones, suites de 001–003) en `specs/004-contratacion/implementation-status.md`. **Cierre.** Constan SHA, inventarios y el entorno integrado usado.
- [x] T002 [P] (DOC) Crear `specs/004-contratacion/excepciones.md` con D-01 a D-05 del spec, su razón y su destino. **Cierre.** Cada diferimiento indica «criterio no satisfecho» donde aplica y quién lo cierra (006, 009, 010, 011).
- [x] T003 [P] (004) Crear el soporte de pruebas `BE/test/soporte/contratacion/escenarios.ts`: reloj controlable y constructor de escenarios (cliente, prestadores, solicitud `ABIERTA`, cotizaciones definitivas, estimadas, vencidas) con las APIs existentes y la infraestructura de `BE/test/soporte/solicitudes-cotizaciones/`. **Cierre.** Un escenario se crea en una base efímera y se limpia solo lo propio.
- [x] T004 [P] (EXT) Añadir a `.github/workflows/solicitudes-cotizaciones.yml` el filtro de rutas `**/contratacion/**` y `specs/004-contratacion/**` y las suites de la 004 en los trabajos de calidad y de integración (sin k6 ni Playwright, como la 003). **Cierre.** El flujo es válido y no ejecuta nada pesado.
- [x] T005 [P] (EXT) Habilitar la carpeta `FE/test/e2e/contratacion/` en `FE/playwright.003.config.ts` (tres navegadores, 360, 768 y 1366 px, evidencia en `.local/evidencia/004/`). **Cierre.** `--list` muestra la carpeta y las demás suites no cambian.
- [x] T006 (EXT) Añadir en `BE/package.json` el script `test:integration:004` (`--testPathPatterns contratacion`, como `test:integration:003`). **Cierre.** `--listTests` lista solo la carpeta de la 004. **Dep.** T003.
- [x] T007 [P] (DOC) Actualizar el ejemplo US-001 de `docs/05-gestion/03-sdd-spec-kit.md` para eliminar sus contradicciones (aceptación directa y 403) conservando su trazabilidad. **Cierre.** Hecho el 2026-12-02; el ejemplo remite a este spec y declara la aceptación directa diferida y no satisfecha.
- [x] T008 (OPS) Comprobar que la semilla ficticia de la 003 (`BE/test/soporte/solicitudes-cotizaciones/` y `npm run test:seed:003`) ofrece solicitudes `ABIERTA` con cotizaciones definitivas de varios prestadores; si faltan, añadir datos ficticios propios de la 004 sin modificar ni borrar los existentes. **Cierre.** Un escenario de `quickstart.md` es reproducible en el entorno integrado. **Dep.** T003.

## Fase 2 — Fundamentos

**Objetivo.** Contrato, migraciones y cambios aditivos en 003 y Notificaciones, con regresión.

### 2A · Contrato y migraciones

- [x] T009 [P] (EXT) Escribir primero `BE/test/contract/contratacion/composicion-contratos.spec.ts`. **Cierre.** Exige: espejo `BE/contracts/contratacion.openapi.json` idéntico a la fuente; contrato 003 con solo los cambios aditivos de `contracts/README.md`; 65 operaciones sin colisiones; rutas literales antes de parametrizadas; cabeceras y `Cache-Control`.
- [x] T010 (EXT) Aplicar los cambios aditivos a `specs/003-solicitudes-y-cotizaciones/contracts/openapi.json` y crear/actualizar los espejos en `BE/contracts/`. **Cierre.** T009 pasa y `solicitudes-cotizaciones.openapi.json` sigue idéntico a su fuente. **Dep.** T009.
- [x] T011 [P] (EXT) Escribir primero `BE/test/integration/contratacion/migraciones.spec.ts`. **Cierre.** Cubre restricciones, índice único parcial, disparadores (terminales, transiciones permitidas, inmutabilidad de términos y transiciones, `DELETE` prohibido), `CONTRATADA`, estados y bandera de cotización, y la clave lógica de avisos de los tipos nuevos y de los anteriores.
- [x] T012 (004) Crear la migración `1796000000004` en `BE/src/modulos/contrataciones/infraestructura/migraciones/contrataciones.ts` con las tres tablas, índices y disparadores de `data-model.md` §1–§3. **Cierre.** Sus casos de T011 pasan. **Dep.** T011.
- [x] T013 (EXT) Crear la migración `1796000000005` de Solicitudes (`CONTRATADA`, bitácora, disparador) y ampliar `BE/src/modulos/solicitudes/dominio/tipos.ts`. **Cierre.** Sus casos de T011 pasan y las pruebas de disparadores de la 003 siguen pasando salvo las actualizadas en T024. **Dep.** T011.
- [x] T014 (EXT) Crear la migración `1796000000006` de Cotizaciones (estados, `seleccion_pendiente`, disparadores) y ampliar `BE/src/modulos/cotizaciones/dominio/cotizacion.ts` (prioridad del estado efectivo y motivos nuevos). **Cierre.** Sus casos de T011 y las unitarias de dominio pasan. **Dep.** T011.
- [x] T015 (EXT) Crear la migración `1796000000007` de Notificaciones y ampliar `BE/src/modulos/notificaciones/api-publica.ts` e `infraestructura/avisos-negocio.ts` (seis tipos, `contratacionId`, clave lógica). **Cierre.** `avisos-negocio.spec.ts` ampliada pasa, con atomicidad e idempotencia, y el worker de correo no los toca. **Dep.** T011.
- [x] T016 (EXT) Registrar las cuatro migraciones en `BE/src/composicion/migraciones-003.ts` y `persistencia.ts` y comprobar `migracionesEsperadas003`. **Cierre.** `db:migrate:003` aplica las 24 migraciones sobre una base efímera y sobre una copia de la integrada sin pérdida de datos; la restauración de la 003 sigue verificando el orden. **Dep.** T012–T015.

### 2B · Dominio, arquitectura y APIs públicas

- [x] T017 [P] (004) Escribir primero `BE/test/unit/contratacion/dominio.spec.ts`. **Cierre.** Cubre cada transición permitida y prohibida, causas, fecha límite (24 h, vigencia menor, vigencia vencida), acciones permitidas por papel y estado, y la regla de elegibilidad (S-1).
- [x] T018 (004) Crear `BE/src/modulos/contrataciones/dominio/{estados,contratacion,errores}.ts` sin dependencias externas. **Cierre.** T017 pasa. **Dep.** T017.
- [x] T019 [P] (EXT) Añadir el módulo `contrataciones` a `tecnologia/dependency-cruiser.cjs` y crear `BE/test/architecture/contratacion.spec.ts`. **Cierre.** Dominio sin otros módulos; Solicitudes no importa Contrataciones ni Cotizaciones; los módulos solo consumen `api-publica`; las suites de arquitectura de 001, 002 y 003 siguen pasando.
- [x] T020 [P] (EXT) Escribir primero `BE/test/integration/contratacion/api-solicitudes.spec.ts`. **Cierre.** Cubre `bloquearExclusivo`, `registrarContratacion` (`ABIERTA → CONTRATADA`, versión, bitácora, rechazo desde otro estado) y la atomicidad.
- [x] T021 (EXT) Añadir `bloquearExclusivo` y `registrarContratacion` a `BE/src/modulos/solicitudes/api-publica.ts`, `aplicacion/api-solicitudes.ts` y su repositorio. **Cierre.** T020 y las pruebas de `validarClienteYDisponibilidad` de la 003 pasan. **Dep.** T013, T020.
- [x] T022 [P] (EXT) Escribir primero `BE/test/integration/contratacion/api-cotizaciones.spec.ts`. **Cierre.** Cubre `bloquearPorSeleccion`, `liberarSeleccion`, `marcarSeleccionada`, `marcarNoSeleccionadas`, `obtenerVigente` ampliado y la guarda 409 `COTIZACION_BLOQUEADA` en actualizar y retirar (con selección pendiente, seleccionada y no seleccionada).
- [x] T023 (EXT) Implementar esas operaciones en `BE/src/modulos/cotizaciones/api-publica.ts`, el repositorio y `aplicacion/cotizaciones.ts` (guarda y estado efectivo ampliado en las vistas). **Cierre.** T022 pasa y `ciclo-cotizaciones`, `concurrencia` y `errores-concurrencia` de la 003 siguen pasando. **Dep.** T014, T022.
- [x] T024 (EXT) Actualizar las pruebas de la 003 que fijaban los dominios cerrados: CA-FRO-01, `frontera-004.spec.ts` (los tres `todo` pasan a pruebas reales de T022 y T021), dominios de `estado` y el contrato. **Cierre.** Cada cambio cita FR-416 y la aprobación del PO; ninguna prueba se debilita sin sustituto. **Dep.** T021, T023.
- [x] T025 (EXT) Ejecutar y registrar la regresión de la 003 tras los cambios de la Fase 2 en `implementation-status.md`. **Cierre.** Unitarias, contrato, arquitectura e integración de la 003 pasan; los abortos nativos conocidos se repiten y se registran. **Dep.** T016, T019, T024.

## Fase 3 — US1 · Elegir una cotización (P1, FR-401 a FR-406)

**Prueba independiente.** Con datos ficticios, elegir una cotización definitiva y vigente de una solicitud abierta; queda `EN_CONFIRMACION` con plazo, la cotización `ACTIVA` y bloqueada, la solicitud `ABIERTA`.

- [x] T026 [P] [US1] Escribir primero `BE/test/integration/contratacion/elegir.spec.ts`. **Cierre.** Cubre el caso feliz, plazo 24 h y vigencia menor, rechazo de estimada, vencida, retirada, pendiente de revisión, solicitud no abierta, ya seleccionada, versión desactualizada, contratación activa existente (409 `CONTRATACION_ACTIVA_EXISTENTE`), cotización propia, no dueño (404), perfil ausente (403), instantánea de términos exacta y bloqueo de modificar y retirar.
- [x] T027 [P] [US1] Escribir primero `BE/test/contract/contratacion/elegir.spec.ts`. **Cierre.** Valida cuerpo, respuesta, errores, `Origin`, `Idempotency-Key` y `Cache-Control` contra el contrato.
- [x] T028 [US1] Crear `BE/src/modulos/contrataciones/infraestructura/persistencia/contrataciones.ts` (insertar, buscar activa, bloquear, listar) y los puertos de aplicación. **Cierre.** Las consultas son parametrizadas y las del caso de uso se ejecutan con el contexto transaccional. **Dep.** T012, T018.
- [x] T029 [US1] Crear `BE/src/modulos/contrataciones/aplicacion/contratar.ts` y los adaptadores de composición en `BE/src/composicion/contrataciones-004.ts` hacia las APIs de Solicitudes, Cotizaciones, Prestadores y Notificaciones. **Cierre.** Orden de bloqueos de `data-model.md` §7, idempotencia con `ejecutar002` y reintento acotado. **Dep.** T021, T023, T028.
- [x] T030 [US1] Crear `BE/src/modulos/contrataciones/presentacion/contrataciones.controller.ts` (`POST /contrataciones/aceptaciones`), `BE/src/composicion/oferta-004.ts` y el registro en `app.module.ts`. **Cierre.** La operación aparece en el router sin romper las 58 anteriores. **Dep.** T029.
- [x] T031 [US1] Ejecutar T026 y T027 y registrar la evidencia. **Cierre.** Pasan en base efímera y se anotan en `implementation-status.md`. **Dep.** T030.

## Fase 4 — US2 · Confirmar, rechazar o vencer (P1, FR-407 a FR-411)

**Prueba independiente.** Con una selección pendiente, confirmar, rechazar y dejar vencer en tres casos y comprobar efectos en contratación, cotizaciones y solicitud.

- [x] T032 [P] [US2] Escribir primero `BE/test/integration/contratacion/responder.spec.ts`. **Cierre.** Cubre confirmar (efectos atómicos: `CONFIRMADA`, `SELECCIONADA`, demás `NO_SELECCIONADA` incluidas vencidas y pendientes de revisión, retiradas excluidas, solicitud `CONTRATADA`, historial, avisos), rechazar (cotización disponible solo si vigente y elegible, y se puede elegir de nuevo), confirmar tras la fecha límite (409 `SELECCION_VENCIDA` sin cambios), repetición con la misma y con otra clave, no autor (404) y versión desactualizada.
- [x] T033 [P] [US2] Escribir primero `BE/test/integration/contratacion/vencimiento.spec.ts`. **Cierre.** Con reloj controlable: vence cada selección pasada la fecha límite, libera la bandera, registra avisos a ambas partes, es idempotente con dos ejecuciones simultáneas y no toca selecciones resueltas.
- [x] T034 [US2] Crear `BE/src/modulos/contrataciones/aplicacion/responder.ts` (confirmar y rechazar). **Cierre.** Atomicidad con avisos; falla inyectada deja el estado anterior. **Dep.** T029, T032.
- [x] T035 [US2] Crear `BE/src/modulos/contrataciones/aplicacion/vencer.ts` y el proceso periódico `BE/src/composicion/vencimiento-004.ts` (intervalo `CONTRATACION_VENCIMIENTO_SEGUNDOS`, por omisión 60; `SKIP LOCKED`), conectado en `app.module.ts` y `main.ts` con su cierre ordenado. **Cierre.** T033 pasa y el proceso se detiene con la aplicación. **Dep.** T029, T033.
- [x] T036 [US2] Añadir `POST /contrataciones/{id}/confirmacion` y `/rechazo` al controlador y a `oferta-004.ts`. **Cierre.** Registradas, con `contracts` válido. **Dep.** T034.
- [x] T037 [US2] Ejecutar T032 y T033 (más sus contratos) y registrar la evidencia. **Cierre.** Pasan. **Dep.** T035, T036.

## Fase 5 — US3 · Retirar una selección pendiente (P2, FR-412 y FR-413)

**Prueba independiente.** Retirar la selección, y repetir con edición relevante y con cierre de la solicitud.

- [x] T038 [P] [US3] Escribir primero `BE/test/integration/contratacion/retiro.spec.ts`. **Cierre.** Cubre retirar (`CANCELADA` / `SELECCION_RETIRADA`), editar con cambio relevante (`SOLICITUD_EDITADA`) y sin cambio relevante (la selección permanece), cerrar (`SOLICITUD_CERRADA`), editar o cerrar una solicitud `CONTRATADA` (409 `SOLICITUD_NO_ABIERTA`), retiro de una confirmada (409 `SELECCION_NO_PENDIENTE`) y reversión conjunta si falla el retiro.
- [x] T039 [US3] Crear `BE/src/modulos/contrataciones/aplicacion/retirar.ts` y `retirarSeleccionDeSolicitud` en `BE/src/modulos/contrataciones/api-publica.ts`. **Cierre.** Reutiliza la transición del dominio; el actor del retiro automático es el cliente. **Dep.** T034, T038.
- [x] T040 [US3] (EXT) Añadir el puerto `SeleccionPendiente` a `BE/src/modulos/solicitudes/aplicacion/puertos/`, su adaptador en `contrataciones-004.ts` y los cambios de `editar` y `cerrar` en `BE/src/modulos/solicitudes/aplicacion/solicitudes.ts`. **Cierre.** T038 pasa, la arquitectura de T019 sigue pasando y las pruebas de Solicitudes de la 003 no cambian. **Dep.** T021, T039.
- [x] T041 [US3] Añadir `POST /contrataciones/{id}/retiro` al controlador y a `oferta-004.ts`. **Cierre.** Registrada. **Dep.** T039.
- [x] T042 [US3] Ejecutar T038 y la regresión de Solicitudes de la 003 y registrar la evidencia. **Cierre.** Pasan. **Dep.** T040, T041.

## Fase 6 — US5 · Avisos registrados (P3, FR-417)

- [x] T043 [P] [US5] Escribir primero `BE/test/integration/contratacion/avisos.spec.ts`. **Cierre.** Cubre un aviso por destinatario para cada resultado (recibida, confirmada, rechazada, vencida a ambas partes, retirada, no seleccionada a cada autor), solo identificadores, idempotencia y reversión conjunta si falla el registro.
- [x] T044 [US5] Crear `BE/src/modulos/contrataciones/aplicacion/avisos.ts` (mapa resultado → destinatarios) y usarlo en elegir, responder, retirar y vencer. **Cierre.** T043 pasa; ninguna ruta afirma entrega. **Dep.** T034, T043.
- [x] T045 [US5] Ejecutar T043 y registrar la evidencia. **Cierre.** Pasa. **Dep.** T044.

## Fase 7 — US4 · Listas, detalle e historial (P2, FR-414 a FR-416)

**Prueba independiente.** Con contrataciones en distintos estados, cada persona lista solo las suyas con estado, plazo e historial, y ve el resultado en sus cotizaciones.

- [x] T046 [P] [US4] Escribir primero `BE/test/integration/contratacion/lecturas.spec.ts` y `BE/test/contract/contratacion/lecturas.spec.ts`. **Cierre.** Cubren filtro por rol y estado, paginación y orden estable, solo las propias, detalle con términos y acciones por papel, historial con rol y fecha, 404 para no participantes, ausencia de datos de contacto y un número fijo de sentencias independiente del tamaño de la página.
- [x] T047 [US4] Crear `BE/src/modulos/contrataciones/aplicacion/consultas.ts`, las consultas de persistencia y los tres `GET`. **Cierre.** T046 pasa con lectura masiva de nombres públicos y sin consultas por elemento. **Dep.** T028, T046.
- [x] T048 [US4] Verificar y, si falta, completar el resultado visible en las lecturas de la 003 (`seleccionPendiente`, `SELECCIONADA`, `NO_SELECCIONADA`, solicitud `CONTRATADA` y su filtro). **Cierre.** Las pruebas de listados de la 003 y la nueva comprobación de FR-416 pasan. **Dep.** T023, T047.

## Fase 8 — US6 · Integridad (P1, FR-404, FR-418 a FR-420)

- [x] T049 [P] [US6] Escribir `BE/test/integration/contratacion/pr09-concurrencia.spec.ts`: 100 repeticiones con 10 elecciones simultáneas sobre la misma solicitud. **Cierre.** En cada repetición queda exactamente una contratación activa y las demás respuestas son 409 o 422 controladas. **Dep.** T030.
- [x] T050 [P] [US6] Escribir `BE/test/integration/contratacion/pr10-idempotencia.spec.ts`. **Cierre.** Repetir elegir, confirmar, rechazar y retirar con la misma clave no crea registros, transiciones ni avisos; misma clave con otro contenido, 409 `CLAVE_IDEMPOTENCIA_REUTILIZADA`; misma clave simultánea ejecuta una vez. **Dep.** T036, T041.
- [x] T051 [P] [US6] Escribir `BE/test/unit/contratacion/pr11-transiciones.spec.ts` y su comprobación en la base. **Cierre.** Toda combinación estado × operación produce solo transiciones permitidas; las demás se rechazan sin cambiar datos, también por los disparadores. **Dep.** T018, T012.
- [x] T052 [US6] Escribir `BE/test/integration/contratacion/carreras.spec.ts`. **Cierre.** Confirmar × vencer × retirar × rechazar × editar × cerrar × actualizar cotización, en pares y mezclas: exactamente una prevalece, sin bloqueo indefinido y sin estados mezclados. **Dep.** T035, T040, T041.
- [x] T053 [P] [US6] Escribir `BE/test/integration/contratacion/atomicidad.spec.ts`. **Cierre.** Una falla inyectada tras cada paso de elegir, confirmar, rechazar, retirar y vencer deja el estado anterior completo, sin avisos ni transiciones sueltas. **Dep.** T044.
- [x] T054 [P] [US6] Escribir `BE/test/integration/contratacion/permisos.spec.ts` (PR04). **Cierre.** Matriz de permisos del spec con cliente, prestador, cuenta con ambos perfiles, otra persona y sin sesión; ninguna respuesta con datos de contacto ni identificadores de cuenta; 404 indistinguible. **Dep.** T047.

## Fase 9 — Composición y entorno integrado

- [x] T055 (EXT) Crear `crearAplicacionCompleta004` en `BE/src/composicion/aplicacion-004.ts` y ampliar `BE/test/integration/solicitudes-cotizaciones/arranque-completo-003.spec.ts` y `operaciones-003.spec.ts` (o sus equivalentes de la 004) a 65 operaciones. **Cierre.** Arranca con 65, no cambia las 58 y rechaza colisiones. **Dep.** T036, T041, T047.
- [x] T056 (EXT) Usar la composición completa de la 004 en `BE/src/composicion/main.ts` y `BE/scripts/iniciar-validacion-003.ts`, con el proceso de vencimiento. **Cierre.** `wasimaki.ps1 iniciar` levanta todo en el entorno integrado y `/api/v1/salud` responde. **Dep.** T055.
- [x] T057 (OPS) Aplicar las migraciones nuevas al entorno integrado con `npm run db:migrate:003` y comprobar `SELECT count(*) FROM migrations`. **Cierre.** 24 migraciones, sin pérdida de datos y sin tocar las bases `ayacucho_003_test_*` residuales. **Dep.** T016, T056.
- [x] T058 (EXT) Regresión de 001 y 002 y de la 003 completa con la composición nueva. **Cierre.** Se ejecutan las mismas suites de T025 más las de arranque; resultados en `implementation-status.md`. **Dep.** T055.

## Fase 10 — Frontend (FR-422)

Las pruebas de cada pieza se escriben antes. Las pantallas siguen las convenciones de la 003 (sesión, transporte, estilos, responsive) y no se entregan provisionales.

- [x] T059 [P] [US1] Crear `FE/src/features/contrataciones/modelos/contratacion.ts` con los tipos del contrato. **Cierre.** Compilan sin `any` y reflejan `contracts/openapi.json`.
- [x] T060 [P] [US1] Escribir primero `FE/test/unit/contratacion/aplicacion.test.ts`. **Cierre.** Cubre elegir con clave de idempotencia estable en reintentos, manejo de 409 y 422 con motivos, lista con filtros, detalle y acciones permitidas.
- [x] T061 [US1] Crear `FE/src/features/contrataciones/infraestructura/api-contrataciones.ts` y `aplicacion/*.ts` reutilizando el transporte de la 003. **Cierre.** T060 pasa. **Dep.** T059, T060.
- [x] T062 [P] [US1] Escribir primero `FE/test/unit/contratacion/ElegirCotizacion.test.tsx`. **Cierre.** Diálogo con resumen de términos, plazo de 24 h o vigencia, confirmación explícita, error por motivo y doble clic sin doble envío.
- [x] T063 [US1] Crear `FE/src/features/contrataciones/presentacion/ElegirCotizacion.tsx` y conectarlo a `ComparacionDeCotizaciones.tsx` y `DetalleCotizacionRecibida.tsx`. **Cierre.** T062 pasa; sin cambios visuales en lo demás. **Dep.** T061, T062.
- [x] T064 [P] [US4] Escribir primero `FE/test/unit/contratacion/MisContrataciones.test.tsx`. **Cierre.** Lista por papel, filtro de estado, plazo destacado para el prestador, vacío, carga y error.
- [x] T065 [US4] Crear `MisContrataciones.tsx` y `DetalleContratacion.tsx` (términos, historial y acciones confirmar, rechazar y retirar según `acciones`). **Cierre.** Sus pruebas pasan, con foco y lector de pantalla. **Dep.** T061, T064.
- [x] T066 [US4] Mostrar el resultado (`seleccionPendiente`, seleccionada, no seleccionada, contratada) en `MisCotizaciones.tsx`, `CotizacionesRecibidas.tsx`, `ListaSolicitudes.tsx` y `DetalleSolicitudPrestador.tsx`. **Cierre.** Pruebas de las listas de la 003 y de FR-416 pasan. **Dep.** T061.
- [x] T067 [US4] Crear `FE/src/composicion/contrataciones.ts`, la ruta, la entrada de `BarraLateral.tsx` y la integración en `App.tsx`. **Cierre.** Rutas protegidas por sesión y papel; la navegación existente no cambia. **Dep.** T063, T065.
- [x] T068 [P] [US1] Escribir `FE/test/e2e/contratacion/contratacion.spec.ts` (Playwright, backend real). **Cierre.** Recorridos cliente y prestador: elegir, ver pendiente, confirmar, rechazar, retirar, editar y cerrar con pendiente, y resultados en cotizaciones; en los nueve proyectos (3 navegadores × 360, 768, 1366 px) sin desbordes ni textos cortados. **Dep.** T067.
- [x] T069 [P] [US4] Escribir las comprobaciones de accesibilidad y de teclado en `FE/test/e2e/contratacion/accesibilidad.spec.ts`. **Cierre.** Diálogo con foco atrapado y devuelto, nombres accesibles y estados anunciados. **Dep.** T067.
- [x] T070 (OPS) Ejecutar T068 y T069 en el entorno integrado con datos ficticios y registrar la evidencia. **Cierre.** Pasan o se documentan los abortos nativos repetidos. **Dep.** T056, T068, T069.
- [ ] T071 (OPS) Recorrido manual de `quickstart.md` con cuentas ficticias. **Cierre.** Se anotan resultados observados; lo no verificado queda como PENDIENTE (como PR07 y PR06 de la 003). **Dep.** T070.

## Fase 11 — Cierre y documentación

- [x] T072 (OPS) Regresión final: unitarias, contrato, arquitectura e integración de 001, 002, 003 y 004; frontend unitarias. **Cierre.** Resultados y duración en `implementation-status.md`; lo fallido se corrige o se declara. **Dep.** T058, T070.
- [x] T073 (DOC) Actualizar `docs/02-arquitectura-software/api-rest.md` (siete operaciones, retiro frente a cancelación y composición de 65), `docs/03-diseno-de-software/modelo-de-datos.md`, `docs/02-arquitectura-software/seguridad-y-privacidad.md` y `docs/03-diseno-de-software/diseno-interno/diseno-interno-de-modulos.md` (`cotizacionId`, `contratacion`, estados reales). **Cierre.** Sin contradicciones con el spec. **Dep.** T072.
- [x] T074 (DOC) Actualizar `docs/05-gestion/04-pruebas.md`, `05-riesgos.md`, `02-backlog-y-sprints.md`, `docs/trazabilidad.md`, `README.md` y `specs/003-…` (nota de dominios ampliados). **Cierre.** PR09–PR11 con su estado real y PR15 pendiente; D-01 a D-05 visibles. **Dep.** T072.
- [x] T075 (DOC) Completar `specs/004-contratacion/excepciones.md` con el estado real de cada diferimiento y de PR15. **Cierre.** Ninguna excepción se presenta como cumplida. **Dep.** T072.
- [x] T076 (OPS) Verificar que el respaldo y la restauración de la 003 siguen funcionando con las migraciones nuevas y declarar que las tablas de la 004 no se restauran selectivamente (R-004-03). **Cierre.** `respaldo-solicitudes` y `restauracion-solicitudes` pasan; se anota el alcance. **Dep.** T016, T072.
- [x] T077 (DOC) Escribir `specs/004-contratacion/implementation-status.md` final y el borrador de la descripción de PR en `specs/004-contratacion/evidencia/descripcion-pull-request.md`. **Cierre.** Resultados, comandos, riesgos y decisiones abiertas; sin afirmar CI no ejecutada. **Dep.** T072–T076.
- [x] T078 (DOC) Revisar la trazabilidad HU12, HU13 y RF20 a RF22 y RF26 contra pruebas y código. **Cierre.** Cada FR del spec tiene prueba y cada prueba un FR. **Dep.** T077.

## Dependencias y orden

- Fase 1 → Fase 2 (T016 y T025 cierran la base). Fases 3 y 4 son secuenciales (la 4 usa el caso de uso de la 3). La Fase 5 depende de la 4. Las Fases 6 y 7 pueden avanzar en paralelo tras la 4. La Fase 8 requiere las Fases 3 a 7. La Fase 10 puede empezar con T059 y T060 cuando exista el contrato (T010). Las Fases 9 y 11 cierran.
- Camino mínimo viable: T001–T025, US1, US2, US6 (T049, T050), composición y la pantalla de elegir y de responder.

## Cobertura

| Elemento | Tareas |
|---|---|
| FR-401 a FR-406 | T012, T014, T018, T023, T026–T031, T063 |
| FR-407 a FR-411 | T032–T037, T048 |
| FR-412, FR-413 | T038–T042 |
| FR-414, FR-415, FR-416 | T012, T046–T048, T065, T066 |
| FR-417 | T015, T043–T045 |
| FR-418 a FR-421 | T049–T054, T017 |
| FR-422 | T059–T071 |
| SC-401 a SC-409 | T049–T054, T046, T068–T072 |

## Notas de cierre (2026-12-02)

- **Sin cerrar, con su motivo:** solo T071. El Product Owner comprobó a mano el flujo principal (2026-12-03); los demás puntos quedan PENDIENTES de verificación manual y hay una **propuesta de alcance reducido sin aprobar** en `evidencia/propuesta-alcance-t071.md`. T071 no se marca hasta su aprobación o hasta completar los puntos. T058 y T072 se cerraron en el cierre técnico (2026-12-03): los contenedores detenidos de 001 y 002 (sus volúmenes intactos) se arrancaron tal cual y las suites de contrato e integración de 001 y 002 pasan (11+12 suites de 001, 7+17 de 002). Alcance declarado: las 4 suites de infraestructura aislada de 002 (`test:integration:002:infra`) no se repitieron en local; las ejecuta la CI de la 003. Ver `implementation-status.md`.
- **Suites con otro nombre que el previsto.** El contenido exigido se cubre así: T020 y T022 en `api-publicas-003.spec.ts` y `visibilidad-resultado.spec.ts`; T027 y T046 (contrato) en las pruebas «conforme al contrato» de `elegir.spec.ts` y `lecturas.spec.ts` más `composicion-contratos.spec.ts`; T043 en `permisos-avisos.spec.ts`; T049 en `concurrencia.spec.ts`; T050 y T053 en `idempotencia-atomicidad.spec.ts`; T051 en `dominio.spec.ts` y `migraciones.spec.ts`; T052 en `carreras.spec.ts`; T054 en `permisos-avisos.spec.ts`; T060, T062 y T064 en `frontend/test/unit/contrataciones/{aplicacion-api.test.ts,pantallas.test.tsx}`.
- **Desviaciones:** el vencimiento (T035) no usa `SKIP LOCKED` sino la cadena completa de bloqueos; la CI de la 004 es un flujo propio (`.github/workflows/contratacion.yml`) y no una ampliación del de la 003, y **no se ha ejecutado**.
