# feat(006): notificaciones — bandeja de avisos con campana y entrega por correo

> Borrador para la persona responsable del repositorio. **El asistente no ejecutó `git add`, commit, push, merge ni rebase.**

## Qué entrega

- Módulo `notificaciones` ampliado (monolito modular, Clean Architecture) con **tres operaciones REST** (74 con 001–005): `GET /avisos`, `GET /avisos/resumen` y `PATCH /avisos/{avisoId}`. Solo cada persona ve sus avisos; uno ajeno es indistinguible de uno inexistente (404).
- **Campana con contador** en la barra superior y pantalla `/avisos`: lista paginada por cursor, filtro «Todos / Sin leer», marcado de lectura, bloque «Requieren tu respuesta» con el plazo real, y estados de carga, vacío y error con «Reintentar». Responsiva (360, 768 y 1366 px) y accesible.
- **Entrega por correo** con un proceso independiente (outbox transaccional sobre `avisos_negocio`, sin colas externas ni servicios nuevos): correo de texto plano, genérico y sin datos privados, con 8 intentos, `Message-ID` estable y sin conexión de PostgreSQL abierta durante el envío. Los correos de seguridad de la 001 no se tocan.
- **Recuperación automática y acotada (H1, EQ-08):** tras una caída del proveedor, el primer envío ocurre en ≤ 300 s sin intervención; una sola sonda cada 240 s, liberación de hasta 100 avisos cada 10 s, solo los fallos transitorios de las últimas 24 h y como máximo 3 liberaciones por aviso. `avisos:reencolar` y `avisos:estado` quedan como respaldo operativo y solo imprimen cantidades.
- Una migración aditiva (`1796000000012`; 29 en total) con restricciones y un disparador: sin `DELETE`, identidad inmutable, lectura fijada una sola vez y transiciones de entrega acotadas. Los avisos históricos son visibles y **no se envían**.
- Flujo propio `.github/workflows/notificaciones.yml` y selección de suites por nombre de ruta.
- Sin cambios en los productores de avisos de la 003, 004 y 005.

## No incluido

Preferencias o canales de notificación, retención de 18 meses, avisos nuevos o cambio de destinatarios, comunicaciones promocionales, WebSocket o colas externas. Los pendientes históricos de la 005 (T053, T055) y de la 004 (T071, D-01) **no se tocaron**.

## Verificación (local, 2026-12-03, PostgreSQL 18 real, Node 24.15)

| Grupo | Resultado |
|---|---|
| `tsc`, ESLint y build (backend y frontend) | Limpios |
| Integración 006 | 8 suites, **100 pruebas, todas pasan** |
| Unitarias del backend / arquitectura / contrato 003–006 | 775 / 37 / 141, todas pasan |
| Frontend (Vitest) | 316 pruebas; 2 de la 002 agotaron el tiempo bajo carga y pasan 9 de 9 solas |
| Playwright 006 | **63 de 63** (Chromium, Firefox y WebKit × 3 anchos) |
| Playwright regresión 003–005 (Chromium, 3 anchos) | 108 de 108 (2 repetidas por carga) |
| Integración 005 / 004 / 003 | 81 de 81 / 15 suites / 26 suites; los fallos puntuales fueron 503 por conexiones bajo carga y las pruebas pasan solas |
| SC-601 | p95 de 423 ms en la lista con 50 000 avisos (límite 500 ms) |

## Lo que debe revisarse

- **PR15 no está declarada cumplida:** hay evidencia de integración y de EQ-08, pero falta el E2E de navegador con SMTP caído (T054).
- **Pendientes (7 de 74 tareas):** T032, T050, T053, T054, T055 (la 001 y la 002 no son ejecutables sin sus bases), T057 y T067. Detalle en `implementation-status.md`.
- **Desviaciones que requieren aprobación:** la sonda no consume el cupo de recuperaciones (X-01) y la accesibilidad usa la auditoría propia del proyecto en lugar de axe (X-02). Ver `excepciones.md`.
- Cambios a pruebas y flujos anteriores (aditivos, sin quitar aserciones): `excepciones.md`.
- La CI de GitHub Actions de la 006 está escrita y no se ha ejecutado.
- Quedan 80 bases temporales `ayacucho_003_test_*` en el servidor de validación local; no se borraron.
