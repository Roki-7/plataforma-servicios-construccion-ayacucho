# Implementation Plan: 004 — Contratación

**Date**: 2026-12-02 | **Spec**: [spec.md](spec.md) | **Estado**: planificación para revisión. No hay código ni Git en esta fase.

**Entrada**: [investigación](research.md), [modelo de datos](data-model.md), [contrato](contracts/openapi.json) y [su guía](contracts/README.md), [validación](quickstart.md) y [constitución](../../.specify/memory/constitution.md).

## Resumen

El cliente elige una cotización definitiva y vigente; el prestador la confirma o la rechaza en un máximo de 24 horas; al confirmar, la solicitud queda contratada. Un módulo nuevo, **Contrataciones**, es el único dueño del estado de la contratación. Se apoya en la 003 mediante APIs públicas ampliadas y en PostgreSQL para la integridad (índice único parcial, bloqueo en un orden único, versión e idempotencia). Siete operaciones REST, tres tablas nuevas, cuatro migraciones, un proceso periódico de vencimiento y una carpeta de frontend.

## Decisiones del Product Owner incorporadas (2026-12-02)

D1–D11 del análisis con las diez precisiones; S-1 (elegibilidad = lo que ya devuelve la 003, sin consultas nuevas a la 002); S-2 (`CANCELADA` con causa; retirar una selección ≠ cancelar una confirmada, de la 011); autorización para ampliar estados, APIs públicas y reglas de la 003 sin romper su comportamiento; actualización del ejemplo US-001 conservando su trazabilidad.

## Contexto técnico

| Aspecto | Diseño |
|---|---|
| Plataforma | Node.js `>=24.15.0 <25`, TypeScript, NestJS 12 con Express 5, React 19 con Vite. Monolito en Docker. Igual que la 003. |
| Persistencia | PostgreSQL 18 integrado, TypeORM 0.3 con migraciones aditivas y la unidad de trabajo existente. **Sin Redis** (R-17). |
| Archivos | Ninguno nuevo. Garage no interviene. |
| API | OpenAPI 3.1 bajo `/api/v1`, JSON en español y camelCase, errores `{ codigo, mensaje, detalles }`, `Origin` e `Idempotency-Key` en cada mutación. 7 operaciones nuevas, 65 en total. |
| Pruebas | Jest, Vitest, Supertest, dependency-cruiser y Playwright con la infraestructura de la 003 (bases efímeras en la misma instancia, contador de sentencias). Sin k6 (ver más abajo). |
| Escala | La de la 003: cinco distritos y sin máximo de cotizaciones por solicitud. Listas paginadas de hasta 50. |
| Metas | SC-401 a SC-409 del spec. |
| Entorno | `ayacucho-003-validacion` (entorno integrado). Sin entornos Docker nuevos (R-16). |

## Verificación de la constitución

| Principio | Cumplimiento |
|---|---|
| I · Monolito modular | Módulo `contrataciones` con API pública; solo él cambia el estado. Los demás piden transiciones por su API. Cada módulo modifica solo sus tablas: Solicitudes sus estados, Cotizaciones su bandera y estados, Notificaciones sus avisos. |
| II · Clean Architecture | Dominio sin frameworks. Aplicación con puertos (`SolicitudesParaContratar`, `CotizacionesParaContratar`, `Avisos`, `Prestadores`). Adaptadores en infraestructura y composición. Presentación sin reglas. |
| III · Integridad (no negociable) | Índice único parcial más validación en el caso de uso; operación atómica con sus avisos; versión e idempotencia; 409 `CONTRATACION_ACTIVA_EXISTENTE`; solo definitivas y vigentes; instantánea de términos inmutable. |
| IV · Seguridad | Sesión revalidada, participación comprobada en el servidor, 404 para ajenos, sin datos de contacto. |
| V · Avisos sin bloqueo | Registro atómico en `avisos_negocio` con claves lógicas; ninguna entrega en la transacción. La entrega queda en la 006. |
| VI · Servicios externos | Ninguno. |
| VII · API REST | Contrato OpenAPI, errores uniformes, reutilización de componentes. |
| VIII · Pagos directos | Fuera de alcance (010). |
| IX · Pruebas por escenario | PR04, PR09, PR10, PR11 y los escenarios de `spec.md`; PR15 diferida a la 006 con excepción registrada. |
| X · Stack | Sin cambios. |
| XI · Trazabilidad | Tabla de trazabilidad en este plan y cierre de los tres `todo` de la frontera. |
| XII · Simplicidad | Una tabla de estado, una de términos y una de historial; sin motor de estados genérico, sin colas, sin Redis, sin estados intermedios nuevos. |

**Resultado: sin violaciones.** No hay complejidad que justificar.

## Estructura prevista

```text
specs/004-contratacion/
├── spec.md · checklists/requirements.md · plan.md · research.md · data-model.md · quickstart.md · tasks.md
└── contracts/{README.md, openapi.json}

tecnologia/
├── backend/
│   ├── contracts/contratacion.openapi.json               # espejo idéntico
│   ├── src/modulos/contrataciones/
│   │   ├── api-publica.ts                                # retirarSeleccionDeSolicitud, ...
│   │   ├── dominio/{contratacion.ts, estados.ts, errores.ts}
│   │   ├── aplicacion/{contratar.ts, responder.ts, retirar.ts, vencer.ts, consultas.ts, puertos/}
│   │   ├── infraestructura/{migraciones/contrataciones.ts, persistencia/contrataciones.ts}
│   │   └── presentacion/contrataciones.controller.ts
│   ├── src/modulos/solicitudes/        # +CONTRATADA, registrarContratacion, bloquearExclusivo, puerto SeleccionPendiente
│   ├── src/modulos/cotizaciones/       # +estados, seleccion_pendiente, marcar..., guarda COTIZACION_BLOQUEADA
│   ├── src/modulos/notificaciones/     # +6 tipos de aviso y contratacion_id
│   ├── src/composicion/                # oferta-004, contrataciones-004, aplicacion-004, migraciones-004, vencimiento
│   └── test/{unit,integration,contract,architecture}/contratacion/
├── frontend/
│   ├── src/features/contrataciones/{modelos,aplicacion,infraestructura,presentacion}
│   ├── src/composicion/contrataciones.ts
│   └── test/{unit,e2e}/contratacion/
└── dependency-cruiser.cjs              # reglas del módulo nuevo
```

## Cambios en módulos existentes

Todos aditivos; ninguno cambia el comportamiento ya aprobado de 001, 002 ni 003 salvo lo que el spec declara. Cada uno nombra su prueba de protección.

| Módulo o archivo | Cambio | Requisitos | Protección |
|---|---|---|---|
| `solicitudes/dominio/tipos.ts`, migración `…005` | Estado `CONTRATADA`; bitácora `CONTRATADA`; el disparador trata `CONTRATADA` como solo lectura | FR-410 | Pruebas de la 003 de estados y disparadores, actualizadas |
| `solicitudes/api-publica.ts` y `aplicacion/api-solicitudes.ts` | `bloquearExclusivo(solicitudId, tx)` y `registrarContratacion(solicitudId, contratacionId, actorCuentaId, tx)` | FR-401, FR-410 | Contrato interno |
| `solicitudes/aplicacion/solicitudes.ts` | `editar` y `cerrar` rechazan una solicitud `CONTRATADA` y, con selección pendiente, la cancelan por el puerto `SeleccionPendiente` en la misma transacción (solo con cambio relevante en la edición) | FR-413 | `errores-concurrencia`, `ciclo-solicitudes` y las nuevas CA-CON-RET |
| `solicitudes/aplicacion/puertos/` | Puerto `SeleccionPendiente`; adaptador en `composicion/` | FR-413 | Arquitectura: Solicitudes no importa Contrataciones |
| `cotizaciones/dominio/cotizacion.ts`, migración `…006` | Estados, bandera `seleccion_pendiente`, prioridad del estado efectivo y motivos nuevos | FR-406, FR-411, FR-416 | `ciclo-cotizaciones`, `frontera-004` |
| `cotizaciones/api-publica.ts` | `CotizacionVigente` añade `seleccionPendiente` y estados; `bloquearPorSeleccion`, `liberarSeleccion`, `marcarSeleccionada`, `marcarNoSeleccionadas` | FR-406, FR-410 | Contrato interno |
| `cotizaciones/aplicacion/cotizaciones.ts` | `actualizar` y `retirar` rechazan 409 `COTIZACION_BLOQUEADA` | FR-406, FR-411 | Pruebas de ciclo y concurrencia |
| `notificaciones/api-publica.ts`, migración `…007` | Seis tipos de aviso y `contratacionId` | FR-417 | `avisos-negocio.spec.ts` ampliada |
| `composicion/{app.module, persistencia, main}.ts` | Tercera extensión (`oferta004`); `crearAplicacionCompleta004` con 65 operaciones; proceso de vencimiento | FR-408 | `arranque-completo` ampliado |
| `specs/003-…/contracts/openapi.json` y espejo | Cambios aditivos de `contracts/README.md` | FR-416 | Prueba de igualdad y de operaciones |
| `tecnologia/dependency-cruiser.cjs` | Reglas del módulo `contrataciones` | PR12 | Suite de arquitectura |
| Frontend de la 003 | Elegir desde la comparación y el detalle; resultado en «mis cotizaciones», solicitudes y la barra lateral | FR-416, FR-422 | Unitarias y Playwright |

**No cambian:** módulos y migraciones de 001 y 002; las lecturas de Prestadores y Catálogo; Redis; Garage.

## Diseño por responsabilidad

### Contrataciones

- **Dominio.** `Contratacion` con `estado`, `fechaLimite`, `version` y las transiciones permitidas (`confirmar`, `rechazar`, `vencer`, `cancelar(causa)`), cada una con su actor. Los estados solo se cambian aquí. La fecha límite se calcula con una función pura (`menor(ahora + plazo, vigenteHasta)`).
- **Elegir.** Revalida sesión y perfil cliente; abre la transacción idempotente; toma la solicitud `FOR UPDATE` (`bloquearExclusivo`); comprueba cliente y apertura (`validarClienteYDisponibilidad`); lee la cotización con `obtenerVigente` bajo bloqueo; exige `tipo = DEFINITIVA`, `versionEsperadaCoincide`, sin motivos de no aceptabilidad y `vigenteHasta > ahora`; rechaza si existe una contratación activa (consulta y, como respaldo, el índice único); inserta contratación, términos y transición; enciende la bandera; registra el aviso `SELECCION_RECIBIDA`.
- **Confirmar.** Bajo bloqueos en orden: comprueba autor, `EN_CONFIRMACION`, versión y `ahora <= fechaLimite`. Marca `CONFIRMADA`, `marcarSeleccionada`, `marcarNoSeleccionadas` (todas las no retiradas distintas de la elegida), `registrarContratacion`, transición y avisos (`CONTRATACION_CONFIRMADA` al cliente y `COTIZACION_NO_SELECCIONADA` a cada autor restante). Pasada la fecha límite devuelve 409 `SELECCION_VENCIDA` sin cambiar nada; el barrido la marcará.
- **Rechazar y retirar.** Mismas comprobaciones; liberan la bandera y registran su transición y aviso (`SELECCION_RECHAZADA` o `SELECCION_RETIRADA`).
- **Vencer.** Proceso de la composición, cada 60 s (configurable): elige hasta N contrataciones con `fecha_limite <= ahora`, y por cada una abre una transacción con el orden de bloqueos y `SKIP LOCKED` en la contratación; si sigue pendiente, la pasa a `VENCIDA`, libera la bandera y registra `SELECCION_VENCIDA` para ambas partes. Es idempotente y varias réplicas no duplican efectos.
- **Cancelar por solicitud.** `retirarSeleccionDeSolicitud(solicitudId, causa, actorCuentaId, tx)` en la API pública. La invoca el adaptador del puerto `SeleccionPendiente` dentro de la transacción de editar o cerrar, con la solicitud ya bloqueada.
- **Lecturas.** Listado por rol y estado con una sola consulta paginada y lectura masiva de nombres públicos; detalle con términos y acciones calculadas por el dominio; historial paginado.

### Seguridad y errores

Autenticación y revalidación como en la 003; participación comprobada en cada operación (el cliente es el dueño de la solicitud y el prestador es el autor de la cotización, por las copias guardadas); 404 para lo ajeno; un perfil ausente responde 403. `Origin` e `Idempotency-Key` en las mutaciones. Errores y códigos de `contracts/README.md`. Una falla inesperada no deja estado parcial y no expone detalles.

### Frontend

Carpeta `contrataciones` con modelos, casos de uso, adaptador HTTP y componentes, y cuatro piezas de interfaz:
1. **Elegir.** Acción en la comparación y el detalle de una cotización recibida; diálogo de confirmación con resumen de términos y plazo.
2. **Mis contrataciones.** Lista por papel con filtro de estado y el plazo destacado para el prestador; ruta propia en la barra lateral.
3. **Detalle.** Estado, plazo, términos aceptados, historial y las acciones que el servidor declara permitidas (confirmar, rechazar, retirar).
4. **Resultado.** Estado y bandera de selección en las listas y detalles de cotizaciones y solicitudes de la 003.

Estados de carga, vacío y error, teclado, foco, lector de pantalla y los tres anchos. Los textos dicen «aviso registrado» y nunca «notificado».

## Pruebas y evidencia

- **Unitarias:** dominio (transiciones, plazo, acciones), aplicación con dobles de los puertos.
- **Integración con PostgreSQL real:** elegir y rechazos de elegibilidad, confirmar, rechazar, vencer, retirar, editar y cerrar con selección pendiente, bloqueo de modificación y retiro, no seleccionadas, índice único, idempotencia, atomicidad con falla inyectada, permisos, avisos y contador de sentencias.
- **Concurrencia:** PR09 (100 × 10) y carreras confirmar × vencer × retirar × editar × cerrar × actualizar cotización.
- **Contrato y arquitectura:** igualdad del espejo, 65 operaciones, orden de rutas, reglas de dependencias.
- **Frontend:** unitarias y Playwright a 360, 768 y 1366 px con los navegadores de la 003.
- **Regresión:** 003 completa (con los cambios aprobados), 002 y 001.
- **Sin k6:** las lecturas siguen el patrón de la 003 y SC-407 se comprueba con el contador de sentencias y la medición local en las integraciones; no hay carga elevada ni escenario nuevo. Si el PO lo pide, es una tarea aparte.

## Trazabilidad

| Requisito | Escenarios | Tareas |
|---|---|---|
| HU12 / RF20 (FR-401 a FR-406) | US1 | T012, T014, T018, T023, T026–T031 |
| HU12 / RF21 (FR-407 a FR-409) | US2 | T032–T037 |
| HU13 / RF22 (FR-410, FR-411, FR-417) | US2, US5 | T032, T034, T043–T045, T048 |
| RF13 / E1 y RF18 / E2 (FR-412, FR-413) | US3 | T020–T025, T038–T042 |
| RF26 / HU16 estado (FR-414, FR-415, FR-416) | US4 | T046–T048, T065, T066 |
| EQ-09 / PR09–PR11 (FR-404, FR-418–FR-421) | US6 | T049–T054 |
| FR-422 | US1–US4 | T059–T071 |

## Riesgos y excepciones

| ID | Riesgo | Tratamiento |
|---|---|---|
| R-004-01 | Sin entrega de avisos (006): el prestador puede no ver la selección. | Lista y plazo destacados; avisos registrados; aceptado hasta la 006. |
| R-004-02 | Muchos cambios en la 003. | Aditivos, con la regresión completa como puerta y la lista de pruebas actualizadas en T024. |
| R-004-03 | El respaldo de la 003 no cubre las tablas de la 004. | Declarado; T076 verifica que no rompe la restauración. |
| R-004-04 | Aborto nativo intermitente de Node en Windows. | Repetir y registrar. |
| **Diferimientos** | D-01 (aceptación directa), D-02 (entrega de avisos y PR15), D-03, D-04 y D-05 del spec. | Se registran en `excepciones.md` de la 004 al cerrar. |

## Documentación a actualizar

El ejemplo US-001 de `03-sdd-spec-kit.md` (**hecho en esta fase**), `api-rest.md` (siete operaciones y el retiro frente a la cancelación), `modelo-de-datos.md` (tablas y columnas nuevas), `seguridad-y-privacidad.md`, `04-pruebas.md` (estado de PR09–PR11 y PR15), `05-riesgos.md`, `02-backlog-y-sprints.md`, `trazabilidad.md` y `README.md`, además de `specs/003-…/` en lo que cambian sus dominios. Todo se hace dentro de las tareas de la fase final.
