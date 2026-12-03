# Tareas — 005 Finalización y conformidad

**Rama:** `005-finalizacion-conformidad` · **Especificación:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Modelo:** [data-model.md](data-model.md) · **Contrato:** [contracts/openapi.json](contracts/openapi.json)

Formato: `- [ ] TNNN [P] [USn] (ETIQUETA) Acción. **Cierre.** criterio verificable. **Dep.** tareas previas.` `[P]` = puede ir en paralelo con otras `[P]` de la misma fase. Etiquetas: `(005)` trabajo nuevo; `(EXT)` cambio autorizado en 001–004 (D4); `(DOC)` documentación; `(OPS)` flujos y verificación operativa. Una tarea solo se marca `[x]` con evidencia real (resultado de pruebas, archivo o registro). No se declara resuelto ningún pendiente histórico de la 004 (FR-524). Las rutas son relativas a `tecnologia/` salvo `specs/` y `docs/`.

**Estado (2026-12-03):** 54 de 56 tareas verificadas con evidencia real (ver `implementation-status.md` y `evidencia/trazabilidad.md`). Pendientes del Product Owner: **T053** (firma de la revisión de seguridad y accesibilidad) y **T055** (recorrido del quickstart o aprobación escrita de la evidencia automática). Reservas declaradas: T045 (flujo de GitHub Actions escrito, no ejecutado en GitHub), T048 (001 y 002 solo en su alcance de migraciones y arranque; sus suites completas no se ejecutaron), T040 a T042 (matriz de 126 de 126 en local; Playwright no corre en CI).

**Puerta previa (no es una tarea de código):** la implementación no empieza hasta que el Product Owner apruebe `spec.md`, `plan.md` y este archivo.

## Fase 1 — Estados, migraciones y reglas de datos (bloquea todo lo demás)

- [x] T001 [US1] (EXT) Ampliar `backend/src/modulos/contrataciones/dominio/estados.ts` con `CIERRE_SOLICITADO` y `FINALIZADA` (activo y terminal respectivamente), las dos transiciones y su actor; mantener `EN_EJECUCION` fuera. **Cierre.** pruebas unitarias de dominio con la matriz estado × estado de 7 estados (PR11) pasan, y las anteriores siguen comprobando lo mismo o más. **Dep.** puerta previa.
- [x] T002 [US1] (EXT) Añadir en `contratacion.ts` las operaciones de dominio `solicitarCierre` y `finalizar` mediante `transicionar` con actor y control de versión; términos intactos. **Cierre.** pruebas unitarias: solo `CONFIRMADA → CIERRE_SOLICITADO` (prestador) y `CIERRE_SOLICITADO → FINALIZADA` (cliente); cualquier otro par o actor se rechaza. **Dep.** T001.
- [x] T003 [US1] (EXT) Migración `1796000000008` de Contrataciones (`contrataciones-cierre.ts`): estados, transiciones y actores, disparador `contrataciones_proteger_cambios` reemplazado, índices `contrataciones_cierre_pendiente` y `contrataciones_transiciones_por_hacia`. **Cierre.** aplica y revierte sin filas nuevas; `ux_contratacion_activa` intacto. **Dep.** T001.
- [x] T004 [US3] (EXT) Migración `1796000000009` de Solicitudes (`solicitudes-completada.ts`): estado y bitácora `COMPLETADA`, disparador con `CONTRATADA → COMPLETADA` y solo lectura. **Cierre.** aplica y revierte sin filas nuevas. **Dep.** puerta previa.
- [x] T005 [US1] (EXT) Migración `1796000000010` de Notificaciones (`avisos-seguimiento.ts`): cuatro tipos, `observacion_id`, clave lógica y restricciones por tipo. **Cierre.** aplica y revierte; los tipos de 003 y 004 conservan sus reglas. **Dep.** puerta previa.
- [x] T006 [US2] (005) Migración `1796000000011` de Seguimiento (`seguimiento.ts`): tabla `seguimiento_observaciones`, restricciones, índices y disparadores. **Cierre.** aplica y revierte con la tabla vacía. **Dep.** T003.
- [x] T007 [US1] (005) Registrar las cuatro migraciones en `composicion/migraciones-003.ts` (o su agrupador) y la persistencia de `oferta005`. **Cierre.** `aplicarMigraciones003` sobre una base vacía y sobre una con datos de 004 las aplica en orden. **Dep.** T003–T006.
- [x] T008 [P] [US2] (005) Pruebas de migración con PostgreSQL real: CHECK de estados y transiciones, disparadores (sin borrado, texto y respuesta inmutables, transiciones de observación, `version` +1, solo inserción con `CIERRE_SOLICITADO`), clave lógica de avisos, términos de contratación inmutables en los estados nuevos. **Cierre.** todas pasan y rechazan lo prohibido. **Dep.** T007.
- [x] T009 [P] [US3] (005) Prueba de migración sobre una base con contrataciones y avisos existentes de la 003 y 004 y de reversión: ningún dato cambia; `down` falla con mensaje claro si hay filas nuevas. **Cierre.** pasa y deja la base como estaba. **Dep.** T007.
- [x] T010 [P] [US4] (005) Consulta indexada de «contrataciones en `CIERRE_SOLICITADO` con fecha de solicitud y conteo de observaciones» y su prueba. **Cierre.** devuelve el conjunto esperado con 120 contrataciones y el plan de ejecución usa el índice parcial (SC-509). **Dep.** T007.

## Fase 2 — Módulo Seguimiento y APIs públicas

- [x] T011 [US2] (005) Dominio de observaciones (`dominio/observacion.ts`, `reglas.ts`, `errores.ts`): estados, texto plano, normalización y rechazo de control, límite de 10 abiertas configurable, transiciones. **Cierre.** pruebas unitarias de cada regla y límite. **Dep.** puerta previa.
- [x] T012 [US1] (005) Núcleo y puertos del módulo (`aplicacion/nucleo.ts`, `puertos/`): idempotencia, reintento de concurrencia, orden global de bloqueos, traducción de errores 23505/23514. **Cierre.** pruebas unitarias del núcleo con dobles. **Dep.** T011.
- [x] T013 [US2] (005) Persistencia TypeORM de observaciones, siguiente número consecutivo, conteos y bloqueo, usando siempre el contexto de transacción. **Cierre.** pruebas de integración de repositorio. **Dep.** T006, T012.
- [x] T014 [P] [US3] (EXT) APIs públicas: `ContratacionesApi.solicitarCierre`, `finalizar` y `obtenerParaSeguimiento`; `SolicitudesApi.registrarCompletada`. **Cierre.** pruebas de integración de cada API (estados, actor, versión, historial, bitácora). **Dep.** T002, T004.
- [x] T015 [P] [US1] (EXT) Ampliar `AvisosNegocioApi`/`tiposAvisoNegocio` con los cuatro tipos y la clave por observación; avisos de Seguimiento con solo identificadores. **Cierre.** prueba de que un aviso por destinatario se registra una sola vez y sin texto libre. **Dep.** T005.
- [x] T016 [US1] (005) Caso de uso `solicitarCierre`. **Cierre.** escenarios 1 a 6 de US1 en integración. **Dep.** T012, T014, T015.
- [x] T017 [US2] (005) Caso de uso `registrarObservacion`. **Cierre.** escenarios 1, 4, 5, 6 y 10 de US2. **Dep.** T013, T015, T016.
- [x] T018 [US2] (005) Caso de uso `atenderObservacion`. **Cierre.** escenarios 2, 6, 7, 8 y 9 de US2. **Dep.** T013, T015.
- [x] T019 [US2] (005) Caso de uso `resolverObservacion`. **Cierre.** escenarios 3, 6, 7, 8 y 9 de US2. **Dep.** T013.
- [x] T020 [US3] (005) Caso de uso `darConformidad` con la secuencia atómica del plan. **Cierre.** escenarios 1 a 8 de US3. **Dep.** T014, T015, T017–T019.
- [x] T021 [US4] (005) Consultas y vistas de seguimiento (resumen, acciones por rol y estado, página de observaciones). **Cierre.** escenarios de US4. **Dep.** T013, T014.
- [x] T022 [US1] (005) Controlador, DTO validados, inclusión en la composición (`oferta005`, `crearAplicacionCompleta005`, 71 operaciones) y `SeguimientoApi` de solo lectura para 011 y 012. **Cierre.** la aplicación arranca con 71 operaciones y orden de rutas esperado. **Dep.** T016–T021.

## Fase 3 — Pruebas de backend por requisito

- [x] T023 [P] [US1] (005) Integración de cierre: éxito, estados incompatibles, versión, idempotencia, concurrencia simple. **Cierre.** `integration/seguimiento/cierre.spec.ts` pasa. **Dep.** T022.
- [x] T024 [P] [US2] (005) Integración de observaciones: ciclo completo, límite de 10 abiertas, texto inválido y HTML, estados incompatibles, no reapertura. **Cierre.** `observaciones.spec.ts` pasa. **Dep.** T022.
- [x] T025 [P] [US3] (005) Integración de conformidad: sin observaciones, con `ATENDIDA` (D2), con `ABIERTA` (409), repetición, términos intactos, historial. **Cierre.** `conformidad.spec.ts` pasa. **Dep.** T022.
- [x] T026 [P] [US1] (005) Matriz de permisos de las seis operaciones (cliente, prestador, ajeno, inexistente, sin sesión, origen) (PR04). **Cierre.** `permisos.spec.ts` cubre las 6 × 5 combinaciones. **Dep.** T022.
- [x] T027 [P] [US3] (005) Idempotencia y atomicidad con falla inyectada tras cada paso de cierre y de conformidad (PR10). **Cierre.** `idempotencia-atomicidad.spec.ts` pasa y no deja efectos parciales. **Dep.** T022.
- [x] T028 [US3] (005) Concurrencia: 100 rondas × 10 de conformidad, cierre y observación sobre una contratación, y parejas de carrera (observar × conformidad, responder × resolver, cierre × cierre) (PR09). **Cierre.** nunca existe `FINALIZADA` con `ABIERTA`; cada ronda ofrece un resultado admitido. **Dep.** T022.
- [x] T029 [P] [US3] (005) Solicitud `COMPLETADA` de solo lectura y sin nuevas contrataciones (FR-514, FR-515), incluida la unicidad bajo carrera. **Cierre.** `solicitud-completada.spec.ts` pasa. **Dep.** T022.
- [x] T030 [P] [US4] (005) Lecturas, privacidad (sin contacto ni cuentas), escape del texto y latencia con 120 × 20 (SC-506). **Cierre.** `lecturas.spec.ts` y `latencia-sc506.spec.ts` pasan con p95 < 2 s. **Dep.** T022.
- [x] T031 [P] [US1] (005) Avisos: cuatro tipos, un aviso por destinatario, solo identificadores, atómicos con la operación. **Cierre.** `avisos.spec.ts` pasa. **Dep.** T022.
- [x] T032 [P] [US1] (005) Arquitectura: reglas de dependency-cruiser y prueba de que Seguimiento solo usa APIs públicas y no genera ciclos. **Cierre.** `architecture/seguimiento.spec.ts` pasa. **Dep.** T022.
- [x] T033 [P] [US1] (EXT) Contrato: espejo `contracts/finalizacion.openapi.json` igual al de `specs/`, 71 operaciones, ejemplos válidos. **Cierre.** pruebas de contrato y de composición pasan. **Dep.** T022.
- [x] T034 [P] [US3] (005) Respaldo y restauración de las tablas de la 005 en una base descartable (hermana de la de la 004). **Cierre.** huellas, índices y disparadores idénticos y garantías activas. **Dep.** T022.

## Fase 4 — Interfaz (HU18 y HU19, US5)

- [x] T035 [US5] (005) Capa de aplicación del frontend: tipos, cliente de las seis operaciones, claves de idempotencia, manejo de errores y consulta. **Cierre.** pruebas unitarias de la capa. **Dep.** T022.
- [x] T036 [US5] (005) Sección «Seguimiento» dentro del detalle de la contratación: resumen, lista de observaciones y acciones del prestador (solicitar cierre, atender). **Cierre.** pantalla completa con estados de carga, vacío y error, a 360, 768 y 1366 px. **Dep.** T035.
- [x] T037 [US5] (005) Acciones del cliente: registrar observación (contador de caracteres), resolver y dar conformidad con diálogo que advierte de las `ATENDIDA` (D2). **Cierre.** diálogos accesibles, confirmación solo cuando es irreversible. **Dep.** T036.
- [x] T038 [US5] (EXT) Estados nuevos en `features/contrataciones` (lista, filtros, etiquetas, detalle) y `COMPLETADA` en las lecturas de la 003. **Cierre.** pruebas de pantallas de la 004 y de la 003 actualizadas pasan. **Dep.** T035.
- [x] T039 [P] [US5] (005) Pruebas unitarias de pantallas con Vitest para ambos papeles y todos los estados. **Cierre.** pasan. **Dep.** T037, T038.
- [x] T040 [US5] (005) Playwright del flujo completo (cierre → observación → respuesta → resolución → conformidad) a 360, 768 y 1366 px en la matriz de 9 proyectos. **Cierre.** pasa; SC-507 (2 interacciones por papel) medida. **Dep.** T037.
- [x] T041 [P] [US5] (005) Accesibilidad y teclado con el ayudante `auditoria.ts`: foco visible, Esc, devolución del foco, sin desplazamiento horizontal. **Cierre.** pasa en los 9 proyectos. **Dep.** T040.
- [x] T042 [P] [US5] (005) E2E de errores y permisos: cuenta ajena, estado incompatible, límites, conformidad con `ABIERTA`. **Cierre.** pasa con mensajes legibles. **Dep.** T040.

## Fase 5 — Pruebas anteriores, contratos y flujos (D4, FR-520, FR-522)

- [x] T043 [US1] (EXT) Actualizar las pruebas de la 004 y anteriores que dependan de `CONFIRMADA` terminal, de los cinco estados, de 65 operaciones o del disparador, conservando o reforzando cada comprobación; registrar cada cambio en `excepciones.md`. **Cierre.** diff revisado y suites afectadas pasan. **Dep.** T022.
- [x] T044 [P] [US1] (EXT) Actualizar de forma aditiva `specs/003-…/contracts/openapi.json` y `specs/004-…/contracts/openapi.json` y sus espejos (enumeraciones de estado y descripciones). **Cierre.** prueba de igualdad pasa. **Dep.** T022.
- [x] T045 [US1] (OPS) Crear `.github/workflows/finalizacion.yml` y el script de validación de la 005 con su propia selección de suites y del entorno. **Cierre.** el flujo ejecuta las suites de `seguimiento` y de la 005 y no las de 001–004; verificación local de la selección. **Dep.** T023–T034.
- [x] T046 [US1] (OPS) Añadir el patrón `seguimiento` a las exclusiones de `scripts/validar-001-ci.sh` y revisar los flujos de 002, 003 y 004. **Cierre.** comprobación local de que cada flujo sigue ejecutando exactamente sus suites y ninguna de la 005. **Dep.** T045.
- [x] T047 [US1] (OPS) Regresión backend acotada: contratación (004), frontera 003–004, arranque y composición, y arquitectura. **Cierre.** pasan o cada fallo se explica. **Dep.** T043, T044.
- [x] T048 [P] [US1] (OPS) Regresión de 001 y 002 en su alcance de migraciones y arranque (sin repetir matrices completas). **Cierre.** resultados registrados con el alcance declarado. **Dep.** T043.
- [x] T049 [P] [US5] (OPS) Regresión frontend (Vitest completo) y un recorrido de Playwright de la 004 y de la 003 en los tres anchos. **Cierre.** pasan o cada fallo se explica. **Dep.** T038, T040.

## Fase 6 — Documentación, revisión y entrega

- [x] T050 [P] (DOC) Renombrar «Seguimiento y cierre» a «Finalización y conformidad» y ajustar el alcance en `README.md`, `docs/05-gestion/02-backlog-y-sprints.md`, `06-mvp-y-evolucion.md`, los diagramas C4 y `docs/trazabilidad.md`. **Cierre.** búsqueda del nombre antiguo sin resultados fuera de históricos. **Dep.** puerta previa.
- [x] T051 [P] (DOC) Actualizar `api-rest.md`, `modelo-de-datos.md`, `diseno-interno-de-modulos.md`, `seguridad-y-privacidad.md`, `04-pruebas.md` y `05-riesgos.md`. **Cierre.** coherentes con contrato y datos. **Dep.** T022.
- [x] T052 (DOC) `evidencia/trazabilidad.md` (FR → código → pruebas), `implementation-status.md` y `excepciones.md` con evidencia real. **Cierre.** cada FR y SC con prueba o excepción aprobada. **Dep.** T047–T049.
- [ ] T053 (OPS) Revisión de seguridad y accesibilidad contra la matriz de permisos y los criterios de la constitución. **Cierre.** lista firmada sin hallazgos abiertos o con excepciones declaradas. **Dep.** T041, T042, T052.
- [x] T054 (OPS) Verificar el no-alcance: nada de 006, 009, 010, 011 ni 012 y ningún pendiente histórico de la 004 modificado (FR-523, FR-524). **Cierre.** revisión del diff documentada. **Dep.** T052.
- [ ] T055 (OPS) Recorrido del quickstart: el Product Owner lo ejecuta o aprueba por escrito la evidencia automática equivalente. **Cierre.** resultado registrado; si el Product Owner aprueba un alcance reducido, se documenta como criterio aprobado y no como verificación manual. **Dep.** T052.
- [x] T056 (DOC) Descripción del pull request y lista de archivos para la persona que hace los commits. **Cierre.** documento entregado; ninguna operación de git ejecutada por el asistente. **Dep.** T053–T055.

## Cobertura

| Historia | Tareas |
|---|---|
| US1 Solicitar el cierre | T001–T005, T007, T012, T014–T016, T022, T023, T026, T031–T033, T043–T048 |
| US2 Observaciones | T006, T008, T011, T013, T017–T019, T024 |
| US3 Conformidad | T004, T009, T020, T025, T027–T029, T034 |
| US4 Consulta | T010, T021, T030 |
| US5 Interfaz | T035–T042, T049 |
| Documentación y entrega | T050–T056 |

**Total: 56 tareas.** Orden crítico: T001 → T003 → T006 → T007 → T013 → T017–T020 → T022 → pruebas (T023–T034) → interfaz → flujos y regresión → documentación y entrega.
