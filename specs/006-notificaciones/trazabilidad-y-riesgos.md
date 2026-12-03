# Trazabilidad y riesgos — 006 Notificaciones

## 1. Requisito de la plataforma → funcionalidad

| Origen | Cubre la 006 |
|---|---|
| RF35 (avisos generados, mostrados y enviables por canales externos; una falla de envío no anula la operación) | FR-601 a FR-629 |
| HU22 (recibir avisos para responder a los cambios) | US1 a US6 |
| AC08 / EQ-08 (reintento ≤ 5 min; duplicados posibles) | FR-611, FR-612, FR-613; C2 |
| PR15 (falla del proveedor no deshace la operación y se reintenta) | T030, T054, T070 |
| ADR-007 / ADR-009, Constitución V y VI | FR-609, FR-610, FR-614 |

## 2. Requisito → tareas → pruebas

| Requisito | Tareas | Pruebas principales |
|---|---|---|
| FR-601 lista propia con cursor y filtro | T011, T015, T016, T021 | US1 · 1–6; T022 |
| FR-602 contenido sin datos privados | T007, T008, T038 | US1 · 7; T008 |
| FR-603 resumen | T017, T021 | US5 · 4 |
| FR-604 marcar leído | T018, T021 | US2 · 1–5, 7; T023 |
| FR-605 lectura y entrega independientes | T001, T004, T018, T023 | US2 · 6; T004 |
| FR-606 enlace por tipo, destino valida | T007, T046, T053 | US6 · 2; T053 |
| FR-607 11 tipos con correo | T007, T013, T032 | US3 · 1, 3; T032 |
| FR-608 plantillas genéricas | T009, T032 | US3 · 5; T009 |
| FR-609 estado inicial en la misma transacción | T013, T014 | US3 · 1; T014 |
| FR-610 envío fuera de transacción | T025, T028 | US4 · 7; T028 |
| FR-611 reintentos y recuperación automática | T010, T025, T026, T073, T074 | US4 · 2–4, 9–12; T010, T074 |
| FR-612 Message-ID estable, duplicados aceptados | T024, T026, T027 | US4 · 5; T024 |
| FR-613 el fallo SMTP no revierte | T026, T030, T054 | US4 · 1; T030 |
| FR-614 independencia de la 001 | T024, T033 | T033 |
| FR-615 avisos previos solo en bandeja | T001, T033 | US3 · 4 |
| FR-616 prioridad y plazo | T013, T020, T025, T031, T045 | US5 · 1–5 |
| FR-617 sin correo ⇒ omitido | T019, T026 | US3 · 6 |
| FR-618 enlaces y SMTP configurables | T009, T065 | US6 · 4 |
| FR-619 la interfaz no afirma envíos | T038, T048 | T048 |
| FR-620 frontend de producción | T041–T050, T051–T053 | T049, T050, E2E |
| FR-621 contrato y 74 operaciones | T035–T038 | T037 |
| FR-622 cabeceras de la mutación | T021 | T022 |
| FR-623 migración única, 29 en total | T001–T003, T006 | T002, T004 |
| FR-624 sin borrado, retención futura | T001, T004, T065 | T004 |
| FR-625 respaldo manual y estado operativos | T034, T065 | US4 · 8 |
| FR-626 pruebas anteriores intactas | T006, T036, T055, T063 | T055 |
| FR-627 CI propia | T059–T062 | T062 |
| FR-628 PR15 e históricos con evidencia | T070 | T070 |
| FR-629 sin tipos ni destinatarios nuevos | T007, T055 | T007 |

## 3. Riesgos y limitaciones

| # | Riesgo o limitación | Prob. | Impacto | Mitigación |
|---|---|---|---|---|
| R1 | Pruebas de 003 a 005 que dependen del número de migraciones (3 suites), de 71 operaciones, de 28 migraciones en CI o que hacen `DELETE` sobre `avisos_negocio` (`contratacion/migraciones.spec.ts:229`) | Alta | Medio | T006, T036, T061, T063; solo se ajustan recuentos y se suspenden disparadores de usuario como ya hacen esas pruebas con otras tablas; ninguna aserción se elimina |
| R2 | `SELECT *` sobre `avisos_negocio` en pruebas existentes (`seguimiento/avisos.spec.ts`, `avisos-negocio.spec.ts`, que compara antes y después) al aparecer columnas nuevas y un proceso que las cambie | Media | Bajo | El proceso de envío respeta `worker: false` (T035), como el de la 001, y esas pruebas lo usan; se revisan en T055 y solo se actualizan si una aserción de forma exacta lo exige |
| R3 | Duplicados por confirmación SMTP perdida | Media | Bajo | `Message-ID` estable; aceptado (D9); documentado |
| R4 | Caída de SMTP > ≈ 8,5 min deja avisos `FALLIDO` (C2) | Media | Medio | Recuperación automática acotada (T073) con evidencia de EQ-08 (T074); respaldo manual (T034); visibles en la bandeja de todos modos. Residual: avisos con más de 24 h o con 3 recuperaciones agotadas requieren el procedimiento manual |
| R5 | Agotamiento del pool de conexiones por el proceso de envío | Baja | Alto | Una conexión por sentencia, lote secuencial, prueba con SMTP lento (T028) |
| R6 | Entregabilidad en producción (SPF, DKIM, DMARC, reputación) | Media | Alto en producción | Fuera del código; criterio documentado (T065); decisión al preparar el despliegue |
| R7 | Disparador de protección demasiado estricto bloquea una corrección operativa | Baja | Medio | Solo el reencolado se permite; cualquier otra corrección exige una migración propia; documentado |
| R8 | Bandeja desactualizada hasta 60 s | Media | Bajo | Aceptado: sin WebSocket (D10); se actualiza al recuperar el foco |
| R9 | Crecimiento de `avisos_negocio` sin retención | Baja a corto plazo | Medio | Paginación e índices; política futura documentada (D6) |
| R10 | Correo enviado para un aviso con plazo vencido | Media | Bajo | Omisión por `PLAZO_VENCIDO` (T026, T031) |
| R11 | Cuentas sin correo utilizable | Baja | Bajo | `OMITIDO(SIN_CORREO)` |
| R12 | Operaciones públicas nuevas en Usuarios y Contrataciones amplían su superficie | Baja | Medio | Estrechas, de solo lectura, solo desde la composición, con prueba de arquitectura (T039) |
| R13 | Aviso `SELECCION_RECIBIDA` enviado a un prestador distinto del destinatario registrado | Muy baja | Alto | El destinatario sale del propio aviso; `PlazosDeRespuesta` también filtra por cuenta |
| R14 | Correos de prueba (CI) llegando a un buzón real | Muy baja | Alto | CI y desarrollo usan solo Mailpit; el SMTP real se configura únicamente en despliegue |

Limitaciones declaradas: sin garantía de entrega única; recuperación automática limitada a 24 h y 3 veces por aviso; sin preferencias ni baja de correos (D5); sin tiempo real (D10); sin canal alternativo si falla el correo (la bandeja es el respaldo); sin retención automática (D6); entrega de producción dependiente del proveedor que se elija.

## 4. Pendientes históricos que la 006 no cierra sin evidencia

| Pendiente | Origen | Tratamiento |
|---|---|---|
| PR15 | 004 y 006 | Solo T070, con evidencia de T030, T054 y T074 |
| T053 y T055 | 005 | Siguen pendientes del Product Owner; la 006 no los toca |
| T071 y D-01 | 004 | Siguen pendientes; la 006 no los toca |
