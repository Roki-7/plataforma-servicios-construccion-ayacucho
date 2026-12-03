# Plan de implementación — 005 Finalización y conformidad

**Rama:** `005-finalizacion-conformidad` · **Especificación:** [spec.md](spec.md) · **Fecha:** diciembre de 2026

## Resumen

El prestador solicita el cierre de una contratación confirmada, el cliente registra observaciones que el prestador atiende, y el cliente da su conformidad: la contratación pasa a `FINALIZADA` y la solicitud a `COMPLETADA` en una sola transacción. Un módulo nuevo, **Seguimiento**, coordina el flujo mediante las APIs públicas de Contrataciones (dueña del estado), Solicitudes y Notificaciones. Seis operaciones REST, una tabla nueva, cuatro migraciones aditivas y una sección nueva en el detalle de la contratación. No hay procesos periódicos, servicios, colas ni almacenamiento nuevos.

## Decisiones del Product Owner incorporadas

D1 (nombre, sin avances ni pagos, sin `EN_EJECUCION`), D2 (conformidad resuelve `ATENDIDA`, auditable), D3 (sin cierre automático ni plazos, desacuerdo identificable), D4 (pruebas anteriores modificables sin debilitarlas) y las diez condiciones. La trazabilidad de cada una está en `spec.md` y en la tabla de verificación siguiente.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| Lenguaje y plataforma | TypeScript en Node 24; NestJS, TypeORM, PostgreSQL 18, Redis, Garage S3 (sin usos nuevos de Redis ni de Garage) |
| Frontend | React y Vite; Vitest y Playwright (matriz de 9 proyectos de la 004) |
| API | OpenAPI 3.1 bajo `/api/v1`, JSON en español y camelCase, errores `{ codigo, mensaje, detalles }`, `Origin` e `Idempotency-Key` en cada mutación. 6 operaciones nuevas, 71 en total |
| Persistencia | Una tabla nueva (`seguimiento_observaciones`) y ampliaciones de restricciones en tres tablas existentes; ver `data-model.md` |
| Entorno de pruebas | Entorno integrado `ayacucho-003-validacion` y bases descartables `ayacucho_003_test_*`; sin contenedores nuevos |
| Rendimiento | p95 de lecturas < 2 s con 120 contrataciones × 20 observaciones (SC-506); sin trabajo en segundo plano |
| Restricciones | Sin infraestructura permanente nueva; PostgreSQL con pool de 6 (todas las lecturas de una transacción usan su contexto); límite de cuerpo 64 KiB |

## Verificación de la constitución

| Principio | Cumplimiento |
|---|---|
| I Monolito modular, un dueño por dato | Seguimiento es el décimo módulo de la constitución. El estado de la contratación sigue en Contrataciones y el de la solicitud en Solicitudes; Seguimiento solo los cambia mediante sus APIs públicas. Dependencias en un solo sentido, vigiladas por dependency-cruiser |
| II Arquitectura limpia | Dominio sin dependencias; casos de uso con puertos; infraestructura con TypeORM; controlador delgado |
| III Integridad de contratos | CHECK, disparadores y llaves en PostgreSQL; transiciones por tabla; conformidad atómica; términos inmutables; historial de solo inserción |
| IV Seguridad por identidad, rol y participación | Matriz de permisos de 6 operaciones; ajeno = inexistente; origen y sesión en cada mutación |
| V Avisos mediante bandeja de salida | Cuatro tipos registrados en la misma transacción; entrega en la 006 |
| VI Archivos y datos personales | No hay archivos ni datos de contacto; texto plano sin marcado HTML (400) y escapado en la interfaz |
| VII REST y OpenAPI | `contracts/openapi.json` con espejo e igualdad probada |
| VIII Idempotencia y concurrencia | `Idempotency-Key`, versión y orden global de bloqueos; reintento acotado |
| IX Pruebas por escenario | PR04, PR09, PR10, PR11 con PostgreSQL real; unitarias, contrato, integración, permisos, concurrencia, arquitectura, regresión, frontend y Playwright |
| X Calidad de frontend | Sin pantallas provisionales; 360, 768 y 1366 px; teclado y lectores de pantalla |
| XI Trazabilidad | `evidencia/trazabilidad.md` con FR → código → pruebas; tareas con cierre verificable |
| XII Simplicidad | Una tabla; sin eventos aparte; sin reabrir observaciones; sin procesos periódicos; sin infraestructura nueva |

## Estructura prevista

```
tecnologia/backend/src/
  modulos/seguimiento/
    api-publica.ts                     # SeguimientoApi (lectura de resúmenes para 011/012, sin escritura)
    dominio/{observacion,reglas,errores}.ts
    aplicacion/{nucleo,solicitar-cierre,observar,atender,resolver,conformidad,consultas,avisos,vistas}.ts
    aplicacion/puertos/…
    infraestructura/{migraciones/seguimiento.ts, persistencia/observaciones.ts}
    presentacion/seguimiento.controller.ts
  modulos/contrataciones/{api-publica.ts, dominio/estados.ts, …/migraciones/contrataciones-cierre.ts}
  modulos/solicitudes/{api-publica.ts (o api-solicitudes.ts), …/migraciones/solicitudes-completada.ts}
  modulos/notificaciones/{api-publica.ts, …/migraciones/avisos-seguimiento.ts}
  composicion/{app.module, persistencia, migraciones, main}.ts          # oferta005
tecnologia/backend/test/{unit,integration,architecture}/seguimiento/
tecnologia/frontend/src/features/seguimiento/                           # sección dentro del detalle de la contratación
tecnologia/frontend/test/{unit/seguimiento,e2e/seguimiento}/
.github/workflows/finalizacion.yml
specs/005-finalizacion-conformidad/{spec,plan,research,data-model,quickstart,tasks,excepciones}.md, contracts/, checklists/, evidencia/
```

## Cambios en módulos existentes (D4)

| Archivo o área | Cambio | Requisito | Protección |
|---|---|---|---|
| `contrataciones/dominio/estados.ts` | Estados `CIERRE_SOLICITADO` y `FINALIZADA`; `estadosActivos` conserva `CIERRE_SOLICITADO`; `FINALIZADA` terminal; transiciones y actores nuevos | FR-501, FR-502, FR-512 | Pruebas de dominio de la 004 con la matriz ampliada |
| `contrataciones/api-publica.ts` | `solicitarCierre(contratacionId, actorCuentaId, versionEsperada, tx)` y `finalizar(contratacionId, actorCuentaId, versionEsperada, tx)`; `obtenerParaSeguimiento(contratacionId, tx, bloqueo)` | FR-516 | Sin acceso a tablas; escribe historial |
| `contrataciones` migración `…008` | Estados, transiciones, disparador, índices | FR-512, FR-513, FR-511 | Pruebas de migración reforzadas |
| `contrataciones` vistas de la 004 | `acciones` no cambia para los estados nuevos (ninguna) y las listas admiten los estados | FR-526 | Pruebas de lecturas |
| `solicitudes` API y migración `…009` | `registrarCompletada(solicitudId, actor, tx)`; estado y disparador | FR-510, FR-514, FR-515 | La solicitud `COMPLETADA` rechaza cualquier edición |
| `notificaciones` API y migración `…010` | Cuatro tipos, `observacionId`, clave lógica | FR-525 | Pruebas de migración sobre datos de 003 y 004 |
| `composicion/*` | Oferta 005, 71 operaciones, controlador nuevo | FR-516 | `arranque-completo` ampliado |
| `.dependency-cruiser` y `architecture/` | Reglas de Seguimiento (solo APIs públicas, sin ciclos) | FR-516 | Prueba de arquitectura nueva |
| Frontend `features/contrataciones` | Estados y etiquetas nuevos; enlace a la sección de seguimiento | FR-526 | Pruebas de pantallas de la 004 |
| Contratos 003 y 004 y espejos | Enumeraciones aditivas | FR-520 | Prueba de igualdad |
| `tecnologia/scripts/validar-001-ci.sh` y workflows 001–004 | Patrón `seguimiento` excluido de la selección | FR-522 | Verificación local de que cada flujo sigue ejecutando las suyas |
| Pruebas de la 004 y anteriores | Estados, 71 operaciones y disparadores | FR-520 | Se conservan o refuerzan; cada cambio se registra en `excepciones.md` |

## Diseño por responsabilidad

- **Seguimiento (módulo nuevo).** Casos de uso: `solicitarCierre`, `registrarObservacion`, `atenderObservacion`, `resolverObservacion`, `darConformidad` y consulta. Cada mutación: `idempotencia.ejecutar002` → `conReintentoDeConcurrencia` → transacción con el orden global de bloqueos → regla de dominio → escrituras → avisos → respuesta. Núcleo común copiado del patrón de la 004 en el propio módulo (R-12).
- **Contrataciones.** Sigue siendo la única que escribe `contrataciones` y su historial. `solicitarCierre` y `finalizar` validan estado, actor y versión y escriben la transición.
- **Solicitudes.** `registrarCompletada` exige `CONTRATADA`, escribe `COMPLETADA` y su bitácora.
- **Conformidad (orden de pasos dentro de una transacción):** bloquear solicitud → bloquear contratación → verificar `CIERRE_SOLICITADO` y versión → bloquear observaciones → contar `ABIERTA` (si hay, 409) → resolver `ATENDIDA` por `CONFORMIDAD` → `finalizar` → `registrarCompletada` → aviso al prestador. Una falla en cualquier paso revierte todo.
- **Observar:** bloquear contratación → verificar `CIERRE_SOLICITADO` → contar abiertas (límite de 10) → insertar con el siguiente número → aviso. El bloqueo exclusivo de la contratación serializa con la conformidad.
- **Atender / resolver:** bloquear contratación y observación → verificar estado y versión → actualizar → aviso (solo al atender).
- **Lectura:** estado y rol de la contratación, acciones calculadas por dominio, resumen por conteos, fecha de cierre solicitado desde el historial y observaciones paginadas.
- **Frontend.** Sección «Seguimiento» dentro del detalle de la contratación con acciones por papel, diálogos de confirmación accesibles, formulario con contador de caracteres, lista de observaciones con su respuesta y estado, y `aria-live` para resultados.

## Estrategia de pruebas

| Capa | Contenido |
|---|---|
| Unitarias | Dominio de observaciones (estados, límites, texto), matriz estado × estado de 7 estados (PR11), acciones por rol |
| Contrato | Igualdad del espejo, 71 operaciones, ejemplos válidos contra el esquema |
| Integración con PostgreSQL real | Migraciones (restricciones, disparadores, índices, datos de 004 intactos), los cuatro casos de uso, conformidad atómica con falla inyectada tras cada paso (PR10), idempotencia, permisos (PR04), límites, estados incompatibles, solicitud `COMPLETADA` sin nuevas contrataciones, avisos sin texto libre |
| Concurrencia | 100 rondas × 10 de conformidad, cierre y observación (PR09); parejas de carrera (observar × conformidad, responder × resolver, cierre × cierre) |
| Rendimiento | p95 de lecturas con 120 × 20 |
| Arquitectura | Dependencias de Seguimiento, ausencia de ciclos, reglas de capas |
| Respaldo y restauración | Prueba hermana de la de la 004 |
| Regresión | 001–004 completas (con los cambios de D4 registrados) |
| Frontend | Pruebas unitarias de pantallas y de la capa de aplicación; Playwright a 360, 768 y 1366 px con accesibilidad y teclado |
| Flujo propio | `finalizacion.yml` ejecuta las suites de la 005; los demás excluyen `seguimiento` |

No se repiten las matrices completas de 001–004 sin una razón técnica; se corren las suites de contratación y de solicitudes afectadas por D4 y las de arranque y contrato.

## Trazabilidad

| Requisito | Historia | Tareas |
|---|---|---|
| FR-501 a FR-503, FR-512, FR-513 | US1, US3 | T001–T003, T008, T016, T023 |
| FR-504 a FR-508 | US2 | T006, T011, T013, T017–T019, T024 |
| FR-509, FR-510, FR-514, FR-515 | US3 | T004, T014, T020, T025, T027–T029 |
| FR-511, SC-509 | US4 | T003, T010, T021 |
| FR-516 a FR-519 | todas | T012, T014, T016–T022, T026, T028, T032 |
| FR-520, FR-522 | — | T043–T049 |
| FR-521, FR-523, FR-524 | — | T034, T054 |
| FR-525 | US1–US3 | T005, T015, T031 |
| FR-526 | US5 | T035–T042, T049 |
| SC-501 a SC-508 | — | T008–T010, T027–T030, T040, T047–T049 |

## Riesgos

| Riesgo | Efecto | Mitigación |
|---|---|---|
| Interbloqueo conformidad × observación | Error de concurrencia | Orden global y reintento acotado; pruebas de carrera |
| Cambios de D4 rompen suites de 001–004 | Regresión | Cambios mínimos y registrados; regresión de suites afectadas |
| Clave lógica de avisos | Avisos duplicados o perdidos | Migración con restricciones por tipo y prueba sobre datos existentes |
| Texto libre expuesto | Fuga o XSS | Texto plano: el marcado HTML se rechaza con 400 (regla común de la plataforma), la interfaz lo escapa y no entra en avisos ni registros |
| Límite de 10 abiertas discutible | Fricción | Constantes configurables y justificación R-04; aprobado por el PO |
| Desacuerdo indefinido | Contratación sin cerrar | Identificable; tratamiento en 011/012 (D3) |
| Flujos de integración continua mezclados | Fallo como el del PR #7 | Exclusiones por patrón y verificación local de cada flujo |

## Documentación a actualizar

`docs/05-gestion/02-backlog-y-sprints.md`, `06-mvp-y-evolucion.md`, `README.md`, diagramas C4 y `docs/trazabilidad.md` (renombrar «Seguimiento y cierre» a «Finalización y conformidad» y ajustar el alcance), `api-rest.md` (rutas `cierre`, `observaciones`, `conformidad`), `modelo-de-datos.md`, `diseno-interno-de-modulos.md`, `seguridad-y-privacidad.md` (matriz), `04-pruebas.md` (PR04, PR09–PR11), `05-riesgos.md`, y los contratos de 003 y 004. Todo se hace en la fase final de tareas; no se modifica ningún pendiente histórico de la 004.
