# Trazabilidad de la 005 · requisitos, código y pruebas (T052)

Revisión de FR-501 a FR-526 y SC-501 a SC-509 contra el código y las pruebas del árbol de trabajo (2026-12-02). Las rutas son relativas a `tecnologia/`. `BE` = `backend/`, `FE` = `frontend/`. Las suites de integración están en `BE/test/integration/seguimiento/` (`int/`), las unitarias en `BE/test/unit/seguimiento/` (`unit/`) y las de interfaz en `FE/test/e2e/seguimiento/` (`e2e/`). Ningún criterio queda sin cubrir; las limitaciones se declaran en `implementation-status.md`.

## Requisitos funcionales

| FR | Código principal | Pruebas que lo verifican |
|---|---|---|
| FR-501 solicitar el cierre (`CONFIRMADA` → `CIERRE_SOLICITADO`, solo el prestador) | `BE/src/modulos/seguimiento/aplicacion/cierre.ts`; `contrataciones/dominio/contratacion.ts` (`solicitarCierre`) | `int/cierre.spec.ts`; `unit/contratacion/dominio.spec.ts` (matriz de transiciones); e2e `seguimiento.spec.ts` |
| FR-502 conformidad (`CIERRE_SOLICITADO` → `FINALIZADA`, solo el cliente) | `aplicacion/cierre.ts` (`darConformidad`); `contratacion.ts` (`finalizar`) | `int/conformidad.spec.ts`; e2e `seguimiento.spec.ts` |
| FR-503 sin `EN_EJECUCION` | CHECK `contrataciones_estado_dominio` (migración `…008`) | `int/migraciones.spec.ts`; `int/solicitud-completada.spec.ts`; `solicitudes-cotizaciones/frontera-004.spec.ts` |
| FR-504 observar solo en `CIERRE_SOLICITADO` | `aplicacion/observaciones.ts`; disparador `seguimiento_observaciones_insertar` | `int/observaciones.spec.ts`; `int/migraciones.spec.ts` |
| FR-505 límites de texto y de 10 abiertas; marcado HTML rechazado con 400 (escenario 10 de US2, opción A del Product Owner, 2026-12-03) | `dominio/observacion.ts` (reutiliza `compartido/dominio/texto-plano.ts`); CHECK de texto y respuesta | `unit/dominio.spec.ts`; `int/observaciones.spec.ts` (HTML, control, 10 abiertas); e2e `errores-permisos.spec.ts` |
| FR-506 atender (solo el prestador) | `observaciones.ts` (`atender`) | `int/observaciones.spec.ts`; `int/permisos.spec.ts`; e2e `seguimiento.spec.ts` |
| FR-507 resolver (solo el cliente, `RESUELTA`/`CLIENTE`) | `observaciones.ts` (`resolver`) | `int/observaciones.spec.ts`; e2e `seguimiento.spec.ts` |
| FR-508 observaciones inmutables, sin borrado ni reapertura | disparadores de `seguimiento_observaciones` | `int/migraciones.spec.ts`; `int/migraciones-reversion.spec.ts`; `int/observaciones.spec.ts` |
| FR-509 conformidad solo sin `ABIERTA`; las `ATENDIDA` pasan a `RESUELTA`/`CONFORMIDAD` | `cierre.ts`; `puertos/repositorio.ts` | `int/conformidad.spec.ts` (con `ABIERTA` 409, con `ATENDIDA`); `int/concurrencia.spec.ts`; e2e |
| FR-510 `FINALIZADA` + solicitud `COMPLETADA` atómicas | `cierre.ts` con `registrarCompletada` en la misma transacción | `int/conformidad.spec.ts`; `int/idempotencia-atomicidad.spec.ts` (falla inyectada tras cada paso) |
| FR-511 sin cierre automático; desacuerdo consultable | `consultas.ts`; `cierresSolicitados`; índices `contrataciones_cierre_pendiente` | `int/lecturas.spec.ts` (consulta y plan); `int/latencia-sc506.spec.ts`; `int/migraciones.spec.ts` |
| FR-512 historial con las dos transiciones y su actor | `contrataciones/infraestructura/persistencia/contrataciones.ts` | `int/conformidad.spec.ts` (historial); `int/cierre.spec.ts` |
| FR-513 términos inmutables | disparador `contrataciones_proteger_cambios` (`…008`) | `int/conformidad.spec.ts`; `int/migraciones.spec.ts` |
| FR-514 `COMPLETADA` de solo lectura | disparador de solicitudes (`…009`) | `int/solicitud-completada.spec.ts`; `int/conformidad.spec.ts` |
| FR-515 sin contrataciones nuevas sobre una completada | `ux_contratacion_activa` + estado de la solicitud | `int/solicitud-completada.spec.ts` (carrera de elegir × conformidad: una contratación) |
| FR-516 Contrataciones dueña de sus estados | `contrataciones/api-publica.ts` (`ContratacionesParaSeguimiento`) | `architecture/seguimiento.spec.ts`; reglas de `dependency-cruiser` |
| FR-517 sesión, origen, participación (404 / 403) | `aplicacion/nucleo.ts`; `presentacion/seguimiento.controller.ts` | `int/permisos.spec.ts`; `unit/nucleo.spec.ts`; `int/lecturas.spec.ts` (privacidad); e2e `errores-permisos.spec.ts` |
| FR-518 idempotencia y versión | `nucleo.ts` (`escribir`, `ejecutar002`) | `int/idempotencia-atomicidad.spec.ts`; `unit/nucleo.spec.ts` |
| FR-519 orden de bloqueos y concurrencia | `cierre.ts`, `observaciones.ts`, `repositorio` | `int/concurrencia.spec.ts` (100 rondas × 10; 20 × 10; parejas) |
| FR-520 pruebas anteriores actualizadas (D4) | — | `excepciones.md` e `implementation-status.md` (regresión) |
| FR-521 sin infraestructura nueva | `composicion/oferta-005.ts` en el mismo monolito | `int/arranque-completo-005.spec.ts` |
| FR-522 CI propia y flujos anteriores intactos | `.github/workflows/finalizacion.yml`; `scripts/validar-001-ci.sh` | `unit/aislamiento-ci.spec.ts` |
| FR-523 sin 006, 009, 010, 011 ni 012 | revisión de alcance | `implementation-status.md` (verificación de no-alcance) |
| FR-524 pendientes históricos de la 004 intactos | — | `excepciones.md`; `git diff` sin cambios en `specs/004-contratacion/{tasks,implementation-status}.md` |
| FR-525 cuatro avisos con solo identificadores | `notificaciones/infraestructura/avisos-negocio.ts`; `seguimiento/aplicacion/avisos.ts` | `int/avisos.spec.ts`; `solicitudes-cotizaciones/avisos-negocio.spec.ts` |
| FR-526 interfaz (sección de seguimiento, ambos papeles) | `FE/src/features/seguimiento/`; `features/contrataciones/presentacion/DetalleContratacion.tsx` | FE `test/unit/seguimiento/*`; e2e `seguimiento.spec.ts`, `accesibilidad.spec.ts`, `errores-permisos.spec.ts` |

## Criterios de éxito

| SC | Evidencia |
|---|---|
| SC-501 (PR09) | `int/concurrencia.spec.ts`: 100 rondas × 10 mezcladas de conformidad y observación (nunca `FINALIZADA` con una `ABIERTA`) y 20 × 10 de cierre (exactamente un éxito) |
| SC-502 (PR10) | `int/idempotencia-atomicidad.spec.ts` |
| SC-503 (PR11) | `unit/contratacion/dominio.spec.ts` (matriz de 7 estados); disparadores en `int/migraciones.spec.ts` |
| SC-504 (PR04) | `int/permisos.spec.ts` |
| SC-505 | `int/conformidad.spec.ts` (historial, resolución por conformidad auditable) |
| SC-506 | `int/latencia-sc506.spec.ts`: 120 contrataciones × 20 observaciones, p95 = 86 ms, máximo 149 ms; `cierresPendientes` 20 ms |
| SC-507 | e2e `seguimiento.spec.ts` (2 interacciones por acción) y `accesibilidad.spec.ts` a 360, 768 y 1366 px |
| SC-508 | regresión de la 003 y la 004 (ver `implementation-status.md`) y `excepciones.md` |
| SC-509 | `int/lecturas.spec.ts` (consulta única y plan con índices) |
