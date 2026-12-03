# Trazabilidad de la 004 · requisitos, código y pruebas (T078)

Revisión de HU12, HU13 y RF20 a RF22 y RF26 contra el código y las pruebas del árbol de trabajo (2026-12-02). Las rutas son relativas a `tecnologia/`. `BE` = `backend/`, `FE` = `frontend/`. **Criterio no satisfecho** se dice donde corresponde; ver `../excepciones.md`.

## Requisitos funcionales

| FR | Código principal | Pruebas que lo verifican |
|---|---|---|
| FR-401 elegir una definitiva vigente (siempre `EN_CONFIRMACION`) | `BE/src/modulos/contrataciones/aplicacion/contratar.ts` | `integration/contratacion/elegir.spec.ts` (caso feliz); FE `pantallas.test.tsx`; e2e `contratacion.spec.ts` |
| FR-402 rechazos de elegibilidad | `contratar.ts`, `dominio/contratacion.ts` (`motivosDeNoElegibilidad`) | `elegir.spec.ts` (estimada 422, vencida/retirada/pendiente de revisión, solicitud no abierta, versión desactualizada); `unit/contratacion/dominio.spec.ts` |
| FR-403 fecha límite = mín(24 h, vigencia), visible a ambos | `dominio/contratacion.ts`, `puertos/entorno.ts` | `dominio.spec.ts` (fecha límite), `elegir.spec.ts` (plazo), `vencimiento.spec.ts` (límites de configuración); FE `aplicacion-api.test.ts`; e2e (plazo en diálogo y lista) |
| FR-404 una sola activa por solicitud | índice único parcial (migración `1796000000004`) | `migraciones.spec.ts` (índice; 10 inserciones simultáneas), `concurrencia.spec.ts` (**100 × 10**), `carreras.spec.ts` |
| FR-405 instantánea inmutable de términos | `infraestructura/persistencia/contrataciones.ts`, disparadores | `elegir.spec.ts` (instantánea exacta e inmutable), `migraciones.spec.ts`, `lecturas.spec.ts` |
| FR-406 cotización `ACTIVA` con selección pendiente, sin modificar ni retirar (409 distinguible) | `cotizaciones/…/cotizaciones.ts` (`COTIZACION_BLOQUEADA`) | `elegir.spec.ts`, `api-publicas-003.spec.ts`, `migraciones.spec.ts` |
| FR-407 confirmar/rechazar solo antes del límite, hora comprobada en la operación | `aplicacion/responder.ts` | `responder.spec.ts` (409 `SELECCION_VENCIDA`), `dominio.spec.ts`, `concurrencia.spec.ts` (vencer × confirmar) |
| FR-408 vencimiento periódico | `aplicacion/vencer.ts`, `composicion/vencimiento-004.ts` | `vencimiento.spec.ts`; `carreras.spec.ts` (parejas con `vencer`) |
| FR-409 elegible de nuevo tras rechazo o vencimiento solo si sigue vigente | `contratacion.ts`, `cotizaciones` (`liberarSeleccion`) | `responder.spec.ts` (rechazo y re-elección; rechazada vencida no elegible), `vencimiento.spec.ts` |
| FR-410 confirmación atómica (contratación, cotizaciones, solicitud `CONTRATADA`) | `responder.ts`, APIs públicas de Cotizaciones y Solicitudes | `responder.spec.ts`, `visibilidad-resultado.spec.ts`, `api-publicas-003.spec.ts`, `idempotencia-atomicidad.spec.ts` |
| FR-411 `SELECCIONADA` y `NO_SELECCIONADA` rechazan modificar y retirar | `cotizaciones/…` | `visibilidad-resultado.spec.ts` (409 `COTIZACION_BLOQUEADA`), `migraciones.spec.ts` |
| FR-412 retiro del cliente | `aplicacion/retirar.ts` | `retiro.spec.ts`; e2e `contratacion.spec.ts` (retirar) |
| FR-413 editar relevante o cerrar cancela la selección en la misma operación | `retirar.ts` + puerto en `solicitudes/aplicacion/solicitudes.ts` | `retiro.spec.ts` (`SOLICITUD_EDITADA`, `SOLICITUD_CERRADA`, edición sin cambio relevante, reversión conjunta); `carreras.spec.ts` |
| FR-414 historial inmutable y solo transiciones permitidas | `dominio/estados.ts`, disparadores | `dominio.spec.ts` (matriz estado × estado, PR11), `migraciones.spec.ts`, `lecturas.spec.ts` |
| FR-415 lista, detalle e historial para los participantes, sin contacto | `aplicacion/consultas.ts` | `lecturas.spec.ts`, `permisos-avisos.spec.ts`, `latencia-sc407.spec.ts`; FE `pantallas.test.tsx` |
| FR-416 resultado visible en las lecturas de la 003 | `cotizaciones`, `solicitudes` (vistas) | `visibilidad-resultado.spec.ts`, `solicitudes-cotizaciones/frontera-004.spec.ts`; e2e (solicitud contratada) |
| FR-417 un aviso registrado por destinatario, solo identificadores, atómico | `aplicacion/avisos.ts`, `notificaciones/infraestructura/avisos-negocio.ts` | `permisos-avisos.spec.ts`, `migraciones.spec.ts`, `avisos-negocio.spec.ts` (003), `idempotencia-atomicidad.spec.ts`. **Solo registro: D-02** |
| FR-418 sesión, origen e idempotencia | `idempotencia.ejecutar002` en cada caso de uso | `idempotencia-atomicidad.spec.ts` (PR10), `permisos-avisos.spec.ts`, `concurrencia.spec.ts` |
| FR-419 participación comprobada, ajeno = inexistente | casos de uso y consultas | `permisos-avisos.spec.ts` (matriz, PR04), `lecturas.spec.ts`, e2e (cuenta ajena) |
| FR-420 atomicidad y seguridad ante concurrencia | orden global de bloqueos (`nucleo.ts`) | `concurrencia.spec.ts`, `carreras.spec.ts` (28 parejas × 3 rondas), `idempotencia-atomicidad.spec.ts` |
| FR-421 sin `EN_EJECUCION`, `CIERRE_SOLICITADO`, `FINALIZADA` ni `COMPLETADA`; sin cancelar confirmadas | `dominio/estados.ts`, CHECK de `estado` | `migraciones.spec.ts` (estados incoherentes rechazados), `dominio.spec.ts`; e2e (confirmada sin acciones) |
| FR-422 interfaz: elegir (comparación y detalle), lista con plazo, detalle con historial y acciones, resultado en 003 | `FE/src/features/contrataciones/**`, `composicion/App.tsx` | FE `pantallas.test.tsx`, `aplicacion-api.test.ts`; e2e `contratacion.spec.ts` y `accesibilidad.spec.ts` (9 proyectos) |

## Criterios de éxito

| SC | Verificación | Resultado |
|---|---|---|
| SC-401 (PR09) | `concurrencia.spec.ts`: 100 rondas × 10 elecciones | Cumplido (una activa en cada ronda) |
| SC-402 (PR10) | `idempotencia-atomicidad.spec.ts` | Cumplido |
| SC-403 (PR11, parte 004) | `dominio.spec.ts` (matriz) y disparadores en `migraciones.spec.ts` | Cumplido |
| SC-404 (PR04) | `permisos-avisos.spec.ts`, `lecturas.spec.ts` | Cumplido (matriz en `matriz-de-seguridad.md`) |
| SC-405 | `idempotencia-atomicidad.spec.ts`: falla inyectada tras cada paso | Cumplido |
| SC-406 | `vencimiento.spec.ts`, `concurrencia.spec.ts` | Cumplido |
| SC-407 | `latencia-sc407.spec.ts`: latencia real por HTTP, p95 máximo 83 ms con 120 contrataciones (límite 2 s) | Cumplido; evidencia `.local/evidencia/004/sc407-latencia.json` |
| SC-408 | e2e `contratacion.spec.ts`: 2 interacciones del cliente y 2 del prestador, a 360, 768 y 1366 px | Ver `../implementation-status.md` |
| SC-409 | Regresión de 001–003 | Ver `../implementation-status.md` |

## Pruebas sin requisito propio

Ninguna prueba de la 004 queda sin un FR o SC: las de arranque y composición (`arranque-completo-004.spec.ts`, `composicion-contratos.spec.ts`) sostienen FR-418 y la regla de 65 operaciones del plan; las de arquitectura (`architecture/contratacion.spec.ts`) sostienen los 12 principios de la constitución (dependencias entre módulos).
