# feat(005): finalización y conformidad — cierre, observaciones y conformidad del cliente

> Borrador para la persona responsable del repositorio. **El asistente no ejecutó `git add`, commit, push, merge ni rebase.**

## Qué entrega

- Módulo `seguimiento` (monolito modular, Clean Architecture) con **seis operaciones REST** (71 con 001–004): solicitar el cierre, registrar, consultar, atender y resolver observaciones, y dar la conformidad.
- La contratación pasa `CONFIRMADA → CIERRE_SOLICITADO → FINALIZADA`. Las observaciones del cliente mantienen el cierre abierto; el prestador las atiende; solo el cliente da la conformidad y es imposible con observaciones `ABIERTA`. Las `ATENDIDA` quedan resueltas por la conformidad, con trazabilidad.
- `FINALIZADA` y la solicitud `COMPLETADA` ocurren en **una sola transacción**; la solicitud completada es de solo lectura y no admite contrataciones nuevas; los términos aceptados son inmutables.
- Sin cierre automático por silencio ni límite total de observaciones (controles proporcionales: 10 abiertas a la vez, texto de 10 a 1000 caracteres).
- Cuatro migraciones aditivas (`1796000000008`–`11`; 28 en total) con disparadores y restricciones en PostgreSQL, y cuatro avisos registrados con solo identificadores.
- Frontend responsivo y accesible (360, 768 y 1366 px): sección «Seguimiento y cierre» en el detalle de la contratación para ambos papeles, estados nuevos en «Mis contrataciones» y `COMPLETADA` en las solicitudes.
- Cambios aditivos en 003 y 004 (estados en contratos y pruebas, D4) y flujo propio `.github/workflows/finalizacion.yml`.

## No incluido

Entrega de avisos (006), avances y pagos (009/010), cancelación, disputas y reapertura (011/012), `EN_EJECUCION`. Los pendientes históricos de la 004 (T071, PR15, D-01) **no se tocaron**.

## Verificación (local, 2026-12-03, PostgreSQL 18 real)

| Grupo | Resultado |
|---|---|
| `tsc`, ESLint y build (backend y frontend, los mismos comandos del job de calidad) | Limpios; la primera ejecución de CI halló 2 errores de lint en pruebas, corregidos |
| Integración 005 | 14 suites, 81 pruebas, **todas pasan con la configuración de la CI** (`--maxWorkers=2`). En una pasada con *workers* por omisión, una ronda de `concurrencia` (100 × 10) recibió un 503 por agotamiento del pool bajo saturación de la base de datos; el diagnóstico (600 peticiones, con y sin carga artificial) mostró 0 violaciones de integridad (ver `implementation-status.md`) |
| Unitarias, contrato y arquitectura 005 | 57 pasan |
| Regresión 004 / 003 (integración) | 15 / 26 suites; 6 suites actualizadas por D4 (ver `excepciones.md`) y verdes |
| Frontend (Vitest) | 285 de 285 |
| Playwright 005 | 126 de 126 (Chromium, Firefox y WebKit × 3 anchos) |
| Playwright regresión 003 y 004 | 57 de 57 (Chromium, 3 anchos) |
| SC-506 | p95 86 ms con 120 × 20 (límite 2000 ms) |

## Decisiones del Product Owner incorporadas

- Escenario 10 de US2, **opción A** (2026-12-03): el marcado HTML se rechaza con 400, según la regla de texto plano común de la plataforma; la spec, el plan, la investigación, el quickstart y la trazabilidad se corrigieron y el código y las pruebas no cambiaron.
- Diagnóstico de concurrencia: con la configuración de la CI, 81 de 81 pruebas de integración de la 005; bajo saturación artificial de PostgreSQL aparecen respuestas 503 (pool agotado) sin ninguna inconsistencia de datos detectada en 600 peticiones.

## Limitaciones declaradas

- La CI de GitHub Actions de la 005 está escrita pero **no se ha ejecutado**; Playwright y k6 no corren en CI.
- Las suites de contrato e integración de la 001 y la 002 no se ejecutaron (necesitan su propia infraestructura).
- Sin prueba manual en celular físico; el quickstart lo ejecuta el Product Owner o aprueba la evidencia automática (T055).
- T053 (firma humana de la revisión de seguridad y accesibilidad): **pendiente**; no hay firma.
- T055: comparación criterio por criterio en `evidencia/equivalencia-quickstart.md`, a la espera de aprobación o rechazo expreso.
- La base de validación integrada se migró a 28 migraciones (aditivas, con respaldo previo) y contiene datos ficticios de las pruebas de interfaz.

## Riesgos para publicación real

Desacuerdo prolongado sin cierre automático (R17), avisos no entregados (R18) y verificación parcial (R19), además de R12 a R16 heredados. Ver `docs/05-gestion/05-riesgos.md`.

## Archivos preparados para Git (133 rutas entre modificadas y nuevas; `git status --short` agrupa las carpetas nuevas)

Nuevos (sin seguimiento): `.github/workflows/finalizacion.yml`, `specs/005-finalizacion-conformidad/` (spec, plan, research, data-model, quickstart, tasks, excepciones, implementation-status, contratos, checklists, evidencia), `tecnologia/backend/contracts/finalizacion.openapi.json`, `tecnologia/backend/src/modulos/seguimiento/`, migraciones y composición de la 005 (`src/composicion/{seguimiento,oferta,aplicacion}-005.ts` y las migraciones de Contrataciones, Solicitudes y Notificaciones), `tecnologia/backend/test/{unit,contract,integration,soporte}/seguimiento/`, `test/architecture/seguimiento.spec.ts`, `tecnologia/frontend/src/features/seguimiento/` y `src/composicion/seguimiento.ts`, y `tecnologia/frontend/test/{unit,e2e}/seguimiento/`.

Modificados: `README.md`, `docs/` (api-rest, modelo de datos, diseño interno, seguridad, backlog, SDD, riesgos, MVP, trazabilidad), `.github/workflows/contratacion.yml`, contratos 003 y 004 y sus espejos, `tecnologia/backend/{package.json,scripts,src,test}`, `tecnologia/dependency-cruiser.cjs`, `tecnologia/scripts/validar-001-ci.sh` y `tecnologia/frontend/{playwright.003.config.ts,src,test}`. La lista exacta sale de `git status --short`.

No debe subirse `tecnologia/.local/` (evidencia y respaldos; ya ignorado por Git).
