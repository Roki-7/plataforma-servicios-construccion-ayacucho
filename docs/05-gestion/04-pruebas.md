# Estrategia de pruebas

## 1. Niveles de prueba

| Nivel | Qué comprueba | Herramienta |
|---|---|---|
| Unitarias | Reglas del dominio y casos de uso, sin base de datos | Jest |
| Integración | Repositorios, transacciones e índices con PostgreSQL real | Jest con PostgreSQL en Docker |
| Contrato | Que la API responde como indica su OpenAPI | Jest + Supertest |
| Arquitectura | Que se respeta la regla de dependencia entre capas y módulos | dependency-cruiser |
| Extremo a extremo | Recorridos completos en el navegador y en varios tamaños de pantalla | Playwright |
| Rendimiento | Tiempos de respuesta y carga | k6 |
| Usabilidad | Que un cliente complete una solicitud sin ayuda | Prueba con 5 participantes |

## 2. Catálogo de pruebas (PRnn ↔ EQ-nn)

| Prueba | Descripción | Escenario | Funcionalidad | Estado |
|---|---|---|---|---|
| PR01 | El 95 % de las búsquedas responde en 2 s o menos con menos del 1 % de errores | EQ-01 | 002 | Medida en validación local con k6 (T082): p95 de 57 a 83 ms, 0 % de errores. **La CI no ejecuta k6**, por lo que no hay evidencia de CI para esta medición · **003: APROBADA en local** (T106): 50 usuarios virtuales, 15 min, p95 de 48 a 144 ms por operación y 0 % de errores técnicos con 20 000 solicitudes y 40 000 cotizaciones ficticias; **la CI no ejecuta k6** |
| PR02 | Comprobación de salud cada minuto durante el periodo de servicio | EQ-02 | 001 | Planificada |
| PR03 | Con dos réplicas de la API, la carga aumenta sin cambiar las reglas del negocio | EQ-03 | 002 | Medida en validación local con k6 (T083): p95 equivalente con una y dos réplicas. **La CI no ejecuta k6**, por lo que no hay evidencia de CI para esta medición |
| PR04 | Matriz de accesos no autorizados: 100 % rechazados sin exponer ni modificar datos | EQ-04 | 001–006 | 002: **aprobada**; la prueba de integración `seguridad-end-to-end.spec.ts` se ejecuta y aprueba en GitHub Actions (n.º 20) y la matriz E2E de T079 se ejecutó en local. El estado de 001 consta en su evidencia · **003: APROBADA** (T090): 320 celdas (8 identidades × 18 operaciones) con PostgreSQL y Garage reales; la suite corre en GitHub Actions |
| PR05 | Sustituir el adaptador de IA sin modificar los casos de uso | EQ-05 | 007 | Planificada |
| PR06 | Cuatro de cinco participantes completan una solicitud en 5 minutos o menos | EQ-06 | 003 | Planificada · **003: PENDIENTE** (T107): protocolo redactado, sin sesión con participantes; SC-302 sin cumplir |
| PR07 | Recorridos principales en celular, tableta y computadora sin errores visuales | EQ-07 | 001–006 | 002: **EJECUTADA parcial**; SC-04 no demostrado. Automatizada aprobada en local con Playwright (54 de 54 en 9 proyectos **antes de los últimos ajustes visuales**; 30 de 30 pruebas de accesibilidad seleccionadas sobre el diseño final de WasiMaki; no se repitió la matriz completa; **la CI no ejecuta Playwright**); manual en celular físico sin ejecutar. T080 cerrada por excepción y T093 completada por excepción, con riesgo residual aceptado por el Product Owner el 2026-11-25 · **003: PARCIAL**: automatizada APROBADA en local (T102: 126 pruebas en Chromium, Firefox y WebKit a 360, 768 y 1366 px, con accesibilidad); **manual en celular real PENDIENTE** (T103), SC-304 sin cumplir; la CI no ejecuta Playwright de 003 |
| PR08 | Si la IA o los mapas no responden, se ofrece la alternativa en 8 s o menos | EQ-08 | 007 | Planificada |
| PR09 | 100 repeticiones con 10 aceptaciones simultáneas: exactamente una contratación activa | EQ-09 | 004 | **004 y 005: APROBADA en local** (`concurrencia.spec.ts`: 100 × 10; `carreras.spec.ts`: 28 parejas de operaciones × 3 rondas; 005: `seguimiento/concurrencia.spec.ts`, 100 rondas × 10 de conformidad y observación más 20 × 10 de cierre y de conformidad) |
| PR10 | Repetir una aceptación con la misma clave no crea otra contratación | EQ-09 | 004 | **004 y 005: APROBADA en local** (`idempotencia-atomicidad.spec.ts`: elegir, confirmar, rechazar y retirar; 005: `seguimiento/idempotencia-atomicidad.spec.ts`, con falla inyectada tras cada paso) |
| PR11 | Transiciones de estado válidas e inválidas de la contratación | EQ-09 | 004, 005 | **004: APROBADA en local** para las transiciones de la 004 (`dominio.spec.ts` y disparadores en `migraciones.spec.ts`); **005: APROBADA en local** para las de la 005 (matriz de 7 estados en `unit/contratacion/dominio.spec.ts` y disparadores en `seguimiento/migraciones.spec.ts`) |
| PR12 | Regla de dependencia: el dominio no importa frameworks ni otros módulos | EQ-05 | 001 | Precedente de arquitectura aplicado también en 002 (ver nota) · **003: APROBADA** (T092): `solicitudes-cotizaciones.spec.ts` sobre el grafo real de los dos módulos, con prueba de sensibilidad |
| PR13 | Bloqueo de 15 minutos tras 5 intentos fallidos | EQ-04 | 001 | Planificada |
| PR14 | Enlace de recuperación de un solo uso que vence en 30 minutos | EQ-04 | 001 | Planificada |
| PR15 | Una falla del proveedor de avisos no deshace la operación y se reintenta | EQ-08 | 004, 006 | **006: VERIFICADA en local** (3 de diciembre de 2026) · integración (`integration/notificaciones/pr15.spec.ts`, 3 pruebas con PostgreSQL y Mailpit reales), recuperación EQ-08 (`recuperacion-eq08.spec.ts`, 7) y **E2E de navegador con el SMTP detenido** (`e2e/notificaciones/smtp-caido.spec.ts`, T054: contratación completada por la interfaz, avisos visibles y un único correo al volver el proveedor; ejecutado en Chromium a 1366 px, prueba opt-in que no corre en la CI) · 004: verificable con la 006 |
| PR16 | Un cambio de condiciones solo se incorpora con la aceptación de ambas partes | EQ-09 | 009 | Planificada |

El estado cambia a **Ejecutada** cuando la prueba está automatizada y pasa en la integración continua.

### Notas de la 002 (ensayos reales)

- **PR01 / EQ-01.** Con 50 usuarios virtuales durante 15 minutos y pausas de 3 a 8 s, sobre 1 000 prestadores y 5 000 servicios: p95 de 63 ms con Redis disponible y de 57 a 83 ms con Redis detenido durante toda la carga (dos corridas válidas), con 0 % de errores técnicos. Las corridas inválidas, sus causas y el riesgo residual constan en `specs/002-prestadores-y-catalogo/implementation-status.md`.
- **PR03 / EQ-03.** Se compara **una réplica** a 25 y 50 usuarios con **dos réplicas a 50 usuarios con el doble de CPU y memoria totales** (1 CPU y 512 MB por réplica; PostgreSQL y demás recursos fijos iguales). Ambas configuraciones cumplen p95 ≤ 2 s y errores < 1 % durante 15 minutos; el tráfico se repartió 50/50. **Alcance medido:** reparto y estabilidad dentro de esos umbrales; **no** demuestra escalabilidad bajo saturación.
- **PR12 y el escenario EQ-05.** PR12 conserva su identificador y es una **prueba de arquitectura** (dependency-cruiser) que sirve de precedente para comprobar dependencias entre capas y módulos; la 002 la aplica a sus módulos. Se distingue del **ensayo de sustitución del adaptador de IA (PR05)**, que pertenece a la funcionalidad 007 y no se ha ejecutado. Comparten el escenario EQ-05, no la prueba.
- **PR07.** El componente automatizado (54 de 54 en Chromium, Firefox y WebKit a 360, 768 y 1366 px) está aprobado; el componente manual en celular real no se ejecutó y T080 se cerró administrativamente por excepción.
### Notas de la 003 (estado al 2 de diciembre de 2026)

| Prueba | Estado | Evidencia |
|---|---|---|
| PR01 | **APROBADA en local** | Una corrida de 15 minutos con 50 usuarios virtuales (k6 v2.0.0) en el equipo de desarrollo, con API, PostgreSQL y Garage en la misma máquina: p95 ≤ 144 ms en las nueve operaciones, 0 % de errores técnicos, 100 % de aserciones de corrección. `EXPLAIN` confirma los índices parciales. `implementation-status.md` §25. **La CI no ejecuta k6.** La prueba académica de 2 000 usuarios no se ejecutó. |
| PR04 | **APROBADA** | `seguridad-end-to-end.spec.ts` (320 celdas) más CA-ERR-01 a 03 (`errores-concurrencia.spec.ts`). CI de GitHub Actions n.º 10 aprobó la suite de PR04, según informó el Product Owner. |
| PR06 | **PENDIENTE** | Protocolo en `specs/003-solicitudes-y-cotizaciones/evidencia/protocolo-pr06.md`; no hay sesiones ni tiempos. |
| PR07 | **PARCIAL** | Automatizada: 126 pruebas aprobadas en los nueve proyectos (T102). Manual en celular real: PENDIENTE (`evidencia/registro-manual-pr07.md`). **La CI no ejecuta Playwright de 003.** |
| PR12 | **APROBADA** | `tecnologia/backend/test/architecture/solicitudes-cotizaciones.spec.ts` (11 pruebas, con sensibilidad) en la CI de 003. |
| OP-301 a OP-304 | **APROBADAS en local** | Respaldo, restauración y conciliación con datos ficticios (T096 a T100). OP-307 (uso con datos reales): pendiente de aceptación del Product Owner. |

- **Pendientes, separados de lo ejecutado.** Integración continua de las pruebas de 002; PR07 en celular físico; PR15 ya verificada en local con la 006 (sin CI de GitHub); PR11 para las transiciones de la 005; PR05 y PR08 (007); PR06 (003).

### Notas de la 004 (estado al 2 de diciembre de 2026)

| Prueba | Estado | Evidencia |
|---|---|---|
| PR04 | **APROBADA en local** | `permisos-avisos.spec.ts`; matriz en `specs/004-contratacion/evidencia/matriz-de-seguridad.md`. |
| PR07 | **PARCIAL** | Automatizada: 72 de 72 en los nueve proyectos (Chromium, Firefox y WebKit a 360, 768 y 1366 px) con accesibilidad y teclado. Manual en celular real: PENDIENTE. **La CI no ejecuta Playwright.** |
| PR09 a PR11 | **APROBADAS en local** | Ver arriba. |
| PR12 | **APROBADA** | `test/architecture/contratacion.spec.ts` y las reglas de `dependency-cruiser`. |
| PR15 | **VERIFICADA con la 006** | Ver la fila PR15 del catálogo y la sección de la 006. |
| SC-407 | **CUMPLIDO en local** | p95 máximo 83 ms con 120 contrataciones, medido por HTTP real. |

**Lo no verificado:** la CI de GitHub Actions de la 004 (flujo escrito, no ejecutado); el grupo opt-in `test:integration:002:infra` en local (lo ejecuta la CI de la 003); el recorrido manual de `quickstart.md`. Detalle en `specs/004-contratacion/implementation-status.md`.

### Notas de la 005 (estado al 3 de diciembre de 2026)

| Prueba | Estado | Evidencia |
|---|---|---|
| PR04 | **APROBADA en local** | `seguimiento/permisos.spec.ts` (cliente, prestador, ajeno, inexistente, sin sesión y origen) y `lecturas.spec.ts` (privacidad). |
| PR07 | **PARCIAL** | Automatizada: **126 de 126** (14 pruebas × 9 proyectos: Chromium, Firefox y WebKit a 360, 768 y 1366 px) con accesibilidad y teclado; regresión de la 003 y la 004 en Chromium a los tres anchos: 57 de 57. Manual en celular real: PENDIENTE. **La CI no ejecuta Playwright.** |
| PR09 a PR11 | **APROBADAS en local** | Ver arriba. |
| PR12 | **APROBADA** | `test/architecture/seguimiento.spec.ts` (7) y las reglas nuevas de `dependency-cruiser`. |
| PR15 | **VERIFICADA con la 006** | Los avisos de la 005 se entregan desde la 006 (outbox con recuperación EQ-08); ver la sección de la 006. |
| SC-506 | **CUMPLIDO en local** | 120 contrataciones × 20 observaciones: p95 = 86 ms (máximo 149 ms) en la consulta del seguimiento y 20 ms en `cierresPendientes`. |

**Ejecutado (local, PostgreSQL 18 real):** integración de la 005 en 14 suites (81 pruebas); unitarias, de contrato y de arquitectura de la 005, 57 pruebas; regresión de la 004 (15 suites) y de la 003 (26 suites) sobre las 28 migraciones, con **seis suites de integración anteriores actualizadas por D4** (ver `specs/005-finalizacion-conformidad/excepciones.md`); Vitest 285 de 285 y ESLint sin avisos.

**Lo no verificado o con reservas:** la CI de GitHub Actions de la 005 (flujo escrito, no ejecutado); las suites de contrato e integración de la 001 y la 002, que necesitan su propia infraestructura y no se ejecutaron; el recorrido manual de `quickstart.md` y la prueba en celular real. En una pasada completa de las 14 suites de integración, una ronda de `concurrencia.spec.ts` recibió un error 5xx por no obtener conexión a la base de datos mientras la máquina estaba saturada; **repetida aislada, pasa 6 de 6, y con la configuración de la CI (`--maxWorkers=2`) las 14 suites de la 005 (81 pruebas) pasan**. Causa: agotamiento del pool de conexiones por saturación de PostgreSQL (503 reintentable y sin pérdida de integridad, comprobado con 600 peticiones bajo carga artificial). Detalle en `specs/005-finalizacion-conformidad/implementation-status.md`.

### Notas de la 006 (estado al 3 de diciembre de 2026)

| Prueba | Estado | Evidencia |
|---|---|---|
| PR04 | **APROBADA en local** | `notificaciones/bandeja.spec.ts`: sin sesión, otra cuenta (404 idéntico al inexistente), origen y datos centinela; matriz en `specs/006-notificaciones/matriz-seguridad.md`. |
| PR07 | **PARCIAL** | Automatizada: **63 de 63** (7 pruebas × 9 proyectos: Chromium, Firefox y WebKit a 360, 768 y 1366 px) con accesibilidad, teclado, 44 px y zoom al 200 %. En WebKit el indicador de foco de la campana no se comprueba porque ese navegador excluye los enlaces del orden de Tab. Manual en celular real: PENDIENTE. **La CI no ejecuta Playwright.** |
| PR12 | **APROBADA** | `test/architecture/notificaciones.spec.ts` y la regla nueva `modulos-006-exponen-solo-api-publica` (con prueba de sensibilidad en `dependencias.spec.ts`). |
| PR15 | **VERIFICADA en local** | Integración (`pr15.spec.ts`, 3), EQ-08 (`recuperacion-eq08.spec.ts`, 7) y E2E con SMTP detenido (`smtp-caido.spec.ts`, 1; Chromium 1366 px). Alcance: entorno local con Mailpit; sin ejecución en la CI de GitHub ni en Firefox y WebKit. |
| SC-601 | **CUMPLIDO en local** | 50 000 avisos (1 000 por cuenta × 50): p95 de 423 ms en la lista, 326 ms en no leídos y 223 ms en el resumen (límite 500 ms). El margen de la lista es estrecho en este equipo. |
| SC-603 | **CUMPLIDO en local** | Con reloj inyectado, el primer envío tras restablecerse el proveedor ocurre en ≤ 300 s y hay una sola sonda por intervalo. |

**Ejecutado (local, PostgreSQL 18 real, Node 24.15):** integración de la 006 en 8 suites (100 pruebas); unitarias del backend 51 suites (775); arquitectura 6 suites (37); contrato de la 003 a la 006, 9 suites (141); regresión de integración 005 (81), 004 y 003 (ver `specs/006-notificaciones/implementation-status.md`).

**Lo no verificado o con reservas:** la CI de GitHub Actions de la 006 (flujo escrito, no ejecutado); las suites de contrato e integración de la 001 y la 002, que necesitan sus propias bases (puertos 54329 y 54330) y no se pudieron levantar aquí; T054, T057 y la revisión visual manual (T050); el recorrido manual del quickstart.

## 3. Datos y entornos

| Entorno | Uso |
|---|---|
| Local con Docker Compose | Desarrollo y pruebas de integración con PostgreSQL y Redis. |
| Integración continua (GitHub Actions) | Lint, pruebas unitarias, de integración, de contrato y de arquitectura en cada pull request. |
| Entorno de demostración | Pruebas de rendimiento, extremo a extremo y de usabilidad. |

Los datos de prueba son ficticios y se identifican como tales. Nunca se usan datos personales reales.

## 4. Criterio de cierre

Una funcionalidad se cierra cuando todas sus pruebas pasan, cada escenario de su `spec.md` tiene al menos una prueba y las pruebas PR04 (permisos) y, si corresponde, PR09 (concurrencia) están incluidas.

### Evidencia de Usuarios y acceso

La matriz de 001 asigna requisitos por nivel U/I/C/V/E para cada uno de sus 53
escenarios. T110–T114 agregan permisos, bloqueo, recuperación, fallos de
dependencias, seguridad de navegador, fotografías, contrato, arquitectura y una
medición de salud y carga local. T115 cruza los resultados ejecutados con cada
asociación de la matriz. El informe distingue versiones, matrices completas,
selecciones, repeticiones y pendientes de aceptación. Tras T116 y T117, la CI alojada terminó en verde en #5 (`d330a06`), #6 (`e312f2f`), #7 (`a13d0ce`), #8 (`47c888e`) y #9 (`d534a60`, último commit publicado); el recuento exacto del artefacto no pudo leerse (registros y artefacto exigen autenticación). Se ejecutaron además, en local, los permisos de contrato (21) e integración (10), peticiones manipuladas contra el entorno de validación y 36 recorridos de Chromium a 360, 768 y 1366 px. La revisión humana de usabilidad fue parcial y su alcance exacto está en `tecnologia/.local/evidencia/001/validacion.md`, archivo local no versionado. Quedan documentados tres fallos intermitentes sin causa confirmada y que Firefox y WebKit constan solo por la CI. [Matriz de 001](../../specs/001-usuarios-y-acceso/test-matrix.md) · [Resultados](../../specs/001-usuarios-y-acceso/implementation-status.md)

---

[Índice del proyecto](../../README.md)
