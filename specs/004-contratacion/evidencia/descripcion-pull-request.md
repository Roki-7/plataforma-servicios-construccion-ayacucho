# feat(004): contratación — elegir, confirmar, rechazar, retirar y vencer una selección

> Borrador. **No** se ha hecho commit, push ni Pull Request; los hace la persona responsable del repositorio.

## Qué entrega

- Módulo `contrataciones` (monolito modular, Clean Architecture) con **siete operaciones REST** (65 con 001–003): elegir una cotización definitiva (crea una selección `EN_CONFIRMACION` con plazo = mín(24 h, vigencia)), confirmar, rechazar, retirar, listar, detalle e historial.
- Confirmar es atómico: contratación `CONFIRMADA`, cotización `SELECCIONADA`, demás `NO_SELECCIONADA`, solicitud `CONTRATADA`, historial y avisos. Vencimiento periódico dentro del monolito. Una sola contratación activa por solicitud (índice único parcial). Idempotencia, anti-carreras y permisos con 404 indistinguible.
- Cuatro migraciones aditivas (`1796000000004`–`7`; 24 en total).
- Frontend responsivo y accesible (360, 768 y 1366 px): elegir desde la comparación y el detalle, «Mis contrataciones», detalle con términos e historial, diálogos accesibles; el resultado se ve en las pantallas de la 003.
- Cambios aditivos en la 003 (estados, bandera, `COTIZACION_BLOQUEADA`, contratos) con las pruebas de dominios cerrados actualizadas (FR-416).
- Flujo de GitHub Actions propio `.github/workflows/contratacion.yml`.

## No incluido (ver `specs/004-contratacion/excepciones.md`)

- **D-01: no hay aceptación directa; su criterio de aceptación NO se satisface.**
- D-02: los avisos solo se **registran** (entrega y lectura: 006); PR15 pendiente.
- D-03 a D-05: seguimiento, documentos/cambios de condiciones y cancelación de una contratación confirmada, de otras funcionalidades.

## Verificación (local, 2026-12-02)

| Grupo | Resultado |
|---|---|
| Lint y typecheck, backend y frontend | Limpios |
| Unitarias backend | 683 pasan (42 suites) |
| Arquitectura | 22 pasan |
| Contrato 003 / 004 | 95 / 14 pasan |
| Integración 004 | 14 suites pasan (una repetida aislada tras un timeout de hook bajo carga) |
| Integración 003 (regresión) | 26 suites pasan (una repetida aislada por el mismo motivo) |
| Frontend unitarias | 268 pasan (dos pasadas completas tras subir el tiempo límite de Vitest a 20 s; antes, una prueba de navegación expiraba bajo carga) |
| Focalizadas de T071 | 6 suites y 40 pruebas de integración y 27 de Vitest pasan |
| Respaldo y restauración de las tablas 004 | `respaldo-restauracion-004.spec.ts` pasa (volcado completo y restauración idéntica) |
| Playwright 004, 9 proyectos | 72 de 72 |
| SC-401 (100 × 10) / SC-407 (p95) | Cumplidos / 83 ms máx. |

## Lo que NO está verificado

- **CI de GitHub Actions: no ejecutada.** No se afirma CI verde.
- **Contratos e integración de 001 y 002**: pasan (001: 11 + 12 suites, 126 + 129 pruebas; 002: 7 + 17 suites, 76 + 165 pruebas) arrancando sus contenedores existentes. Sin repetir en local el grupo opt-in `test:integration:002:infra`, que ejecuta la CI de la 003.
- **T071 (recorrido manual) abierta.** El Product Owner comprobó a mano el flujo principal; los demás puntos del quickstart, a 360 y 1366 px y con teclado, quedan **pendientes de verificación manual** (respaldados solo por pruebas automáticas). Hay una propuesta de alcance reducido sin aprobar en `specs/004-contratacion/evidencia/propuesta-alcance-t071.md`. Celular real y sesión con participantes: pendientes.
- Respaldo/restauración: sin restauración selectiva de las tablas de la 004 (R-004-03); el volcado completo las incluye y `respaldo-restauracion-004.spec.ts` demuestra que se restauran idénticas. La restauración de la 003 sigue pasando.

## Para quien revisa

- Revisar los cambios en pruebas de la 003 (lista en `implementation-status.md` §4).
- Las bases `ayacucho_003_test_*` residuales locales (55: 48 anteriores y 7 de teardowns que expiraron) no se eliminaron.
- Cambios de estabilidad sin cambio de producto: `afterAll` de 120 s en las suites de integración 004, `testTimeout` de Vitest y reintento de foco en el auxiliar de accesibilidad e2e (`auditoria.ts`); sin relajar umbrales.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
