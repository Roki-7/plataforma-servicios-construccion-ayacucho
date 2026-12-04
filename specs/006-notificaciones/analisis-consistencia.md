# Análisis de consistencia — 006 Notificaciones

Fecha: 2026-12-03 · Alcance: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`, `tasks.md`, `matriz-seguridad.md`, `trazabilidad-y-riesgos.md` y `checklists/requirements.md`, contrastados con la Constitución, los requisitos aprobados (RF35, HU22, AC08, EQ-08, PR15) y el código de `main` (`a96118a`).

## 1. Comprobaciones mecánicas (ejecutadas)

| Comprobación | Resultado |
|---|---|
| FR-601 a FR-629 definidos en `spec.md` con fila en la trazabilidad | 29 de 29 |
| Escenarios de aceptación | 40 en 6 historias (8, 7, 7, 8, 5, 5) |
| Tareas, dependencias existentes y sin ciclos | 72 tareas; 0 dependencias inexistentes; 0 ciclos |
| Tareas citadas en trazabilidad y matriz de seguridad que no existen | 0 |
| `openapi.json`: operaciones y referencias `$ref` | 3 operaciones; 0 referencias rotas |
| Códigos de error del contrato presentes en el código | 8 de 8 verificados con búsqueda en `backend/src` |

## 2. Comprobaciones contra el código real (lectura)

| Hecho | Consecuencia incorporada |
|---|---|
| `avisos_negocio.estado` tiene `CHECK (estado = 'REGISTRADO')` | La 006 no lo toca: la entrega y la lectura van en columnas nuevas (C1) |
| `registrar` es la única puerta de escritura y es una sentencia con `ON CONFLICT DO NOTHING` | El estado de entrega inicial se fija ahí; los productores de 003 a 005 no cambian |
| `SmtpNodemailer` fija `<id@seguridad.invalid>` | Ampliación aditiva con `messageId` opcional (T024) |
| `WorkerCorreo`: 8 intentos, espera `min(300, 2^(n+1))`, suspensión de 30 s tras 3 fallos | Se reutiliza la misma política en un proceso propio (D8) |
| El proceso de la 001 arranca con `opciones.worker !== false` | El nuevo proceso respeta la misma opción (T035) |
| Usuarios y Contrataciones importan Notificaciones | Los puertos se implementan en la composición para evitar ciclos (R8) |
| `ResumenDeContratacion` no trae `fecha_limite`; la API de Usuarios no expone el correo | Dos operaciones públicas estrechas (T019, T020) |
| Tres suites cuentan migraciones por `undoLastMigration` (8, 4 y 11) y una hace `DELETE FROM avisos_negocio` | T006, con las aserciones conservadas |
| Pruebas y flujos que fijan 28 migraciones o 71 operaciones | T036, T061, T063 |
| `validar-001-ci.sh` y los flujos de 004 y 005 seleccionan por nombre de ruta | `notificaciones` se excluye y se verifica con T062 |

## 3. Hallazgos

| # | Hallazgo | Tipo | Resolución |
|---|---|---|---|
| H1 | EQ-08 pide un nuevo intento en ≤ 5 min tras restablecerse el servicio, pero con 8 intentos el aviso queda `FALLIDO` tras ≈ 8,5 min y no se reintentaba solo | Contradicción con D8 | **Resuelta por instrucción del Product Owner:** recuperación automática y acotada (C2, T073, T074); el script manual queda de respaldo |
| H2 | «Validar el acceso al recurso asociado cuando corresponda» podría interpretarse como leer el recurso al listar | Ambigüedad | La bandeja no lee el recurso; el destino ya valida participación (404). Solo el plazo se obtiene por un puerto que filtra por prestador (FR-606, FR-616) |
| H3 | El PO pide estados de lectura y entrega independientes y no relajar nada previo | Compatibilidad | Resuelto con columnas nuevas y sin tocar `estado` |
| H4 | Sin migraciones nuevas, el CI de 004 y 005 fallaría por el recuento (28) | Efecto lateral | T061 y T063; los cambios solo ajustan el número |
| H5 | Un correo con `PUBLIC_URL` mal formado podría producir un enlace inválido | Detalle | El enlace se arma con `new URL('/avisos', PUBLIC_URL)` y se rechaza un origen distinto (T009) |
| H6 | `SELECCION_RECIBIDA` se registra con destinatario prestador y plazo de 24 h en Contrataciones; su fecha no viaja en el aviso | Dependencia | Puerto `PlazosDeRespuesta` (R9); sin cambiar el productor |
| H7 | La política de reintento afecta solo a avisos nuevos; los previos son `NO_APLICA` | Coherencia | Consistente con D7 |
| H8 | Entre `FALLIDO` y `PENDIENTE` el disparador permite una transición sin API | Control | Solo el script operativo la usa; probado en T004 y T034 |

Sin duplicidades, sin requisitos sin tarea, sin tareas sin requisito (las de ajuste EXT y de CI se vinculan a FR-626 y FR-627) y sin términos contradictorios entre documentos tras las correcciones de esta pasada (40 escenarios en el checklist; `worker: false` en T035 y R2).

## 4. Decisiones verdaderamente bloqueantes

Ninguna. La H1 quedó resuelta con la recuperación automática (T073 y T074).

## 5. Veredicto

Los documentos son consistentes entre sí y con el código de `main`. La especificación y la planificación están listas para su aprobación; la implementación no ha comenzado.
