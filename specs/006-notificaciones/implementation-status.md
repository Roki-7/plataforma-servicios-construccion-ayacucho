# Estado de implementación · 006 Notificaciones

Rama `006-notificaciones` (local, sin publicar). **Todo el trabajo está en el árbol de trabajo, sin `add`, sin commit, sin push, sin merge y sin Pull Request**: los hace la persona responsable del repositorio. No se tocó `main` y no se borró ningún recurso existente.

## 1. Línea base y resultado

| Dato | Valor |
|---|---|
| Base | `main` en `a96118a` (001 a 005 fusionadas) |
| Operaciones REST | **74** (71 + **3**: `GET /avisos`, `GET /avisos/resumen`, `PATCH /avisos/{avisoId}`); arranque comprobado en `arranque-completo-006.spec.ts` y `composicion-contratos.spec.ts` |
| Migraciones | **29** (28 + 1: `1796000000012`, módulo Notificaciones); aplicada en el entorno `ayacucho-003-validacion` (1 988 avisos históricos quedan `NO_APLICA`) |
| Tareas | **70 de 74 verificadas**; 4 abiertas: T032, T050, T053, T067 (ver §4). T054 y T057 se cerraron en el ciclo de cierre del MVP (3 de diciembre de 2026) |
| Corrección H1 (EQ-08) | Recuperación automática y acotada, en código y con prueba (`recuperacion-eq08.spec.ts`) |

## 2. Pruebas ejecutadas (resultados reales, local, PostgreSQL 18, Node 24.15)

Registros en `tecnologia/.local/evidencia/006/` (`regresion/`, `e2e/`, `e2e-final/`, `e2e-regresion/`).

| Grupo | Resultado |
|---|---|
| `tsc`, ESLint y build, backend y frontend | Limpios (`exit 0`). La primera pasada halló 3 errores de lint (un helper sin uso, otro sin uso en una prueba y una expresión regular con un carácter de control), ya corregidos |
| Integración de la 006 | **8 suites, 100 pruebas, todas pasan** (`--maxWorkers=2`) |
| Unitarias del backend (todas) | **51 suites, 775 pruebas, todas pasan** |
| Arquitectura (todas) | **6 suites, 37 pruebas, todas pasan** |
| Contrato 003 a 006 | **9 suites, 141 pruebas, todas pasan** |
| Frontend: Vitest | 316 pruebas. En la pasada completa pasaron 314; `navegacion-compuesta.test.tsx` (002) falló 2 por tiempo de espera bajo carga y **pasa 9 de 9 ejecutado solo** |
| Playwright 006 | **63 de 63** (7 pruebas × 9 proyectos: Chromium, Firefox y WebKit × 360, 768 y 1366 px). Tras los últimos cambios del frontend, Chromium a los tres anchos: 21 de 21 (3 pruebas agotaron 60 s por falta de memoria del equipo y pasan repetidas) |
| Playwright regresión 003 a 005 (Chromium, 3 anchos) | **108 de 108**: 106 en la pasada y 2 (`contratacion/accesibilidad`, 360 px, «foco atrapado») que pasan repetidas |
| Regresión de integración 005 | 14 suites, **81 de 81** |
| Regresión de integración 004 | 15 suites. En la primera pasada fallaron 2 (`carreras`, `concurrencia`) por carga; en la segunda, solo la ronda 17 de `concurrencia` (503 por conexiones). Ejecutadas solas: `concurrencia` pasa y `carreras` pasa 28 de 28 |
| Regresión de integración 003 | 26 suites, 831 pruebas. Pasada final: 830 pasan; `avisos-negocio` (atomicidad) falló con un 503 por conexiones y **pasa 27 de 27 junto a `diferimientos-e1-e2`** ejecutadas solas. Las columnas de `avisos_negocio` se ajustaron de forma aditiva (ver `excepciones.md`) |
| SC-601 | p95 de 423 ms (lista), 326 ms (no leídos) y 223 ms (resumen), con 50 000 avisos y 1 000 por cuenta; límite 500 ms |
| `avisos:estado`, `avisos:reencolar` | Ejecutados contra la base de validación (el segundo solo en simulacro): imprimen solo cantidades |

**Ninguna pasada única fue completamente verde en las integraciones 003 y 004.** Cada fallo apareció solo cuando las suites compiten por las conexiones de PostgreSQL (503 `DEPENDENCIA_NO_DISPONIBLE`, la misma clase de fallo documentada en la 005) y la prueba afectada pasa cuando se ejecuta sola. No hay un fallo que se repita en solitario.

## 3. Cambios en pruebas anteriores (D4)

Ver `excepciones.md`: aditivos o más estrictos, sin eliminar ni debilitar ninguna aserción.

## 4. Limitaciones y pendientes reales

- **T054** (cerrada, 3 de diciembre de 2026): E2E con el SMTP detenido en Chromium a 1366 px (`smtp-caido.spec.ts`, opt-in). **PR15 se declara verificada en local** (integración, EQ-08 y navegador), sin ejecución en la CI de GitHub ni en Firefox y WebKit.
- **T057** (cerrada, 3 de diciembre de 2026): `respaldo-restauracion-006.spec.ts`, 1 prueba con PostgreSQL real; ver `tasks.md`.
- **T050** (revisión visual manual) y celular real: sin hacer; solo capturas automáticas.
- **T053** (parcial): faltan los e2e de sesión vencida y de destino ya no accesible.
- **T032** (parcial): un tipo con Mailpit real; los 13 tipos se prueban en unitarias.
- **T055** (**cerrada**, 4 de diciembre de 2026): GitHub Actions sobre `6995ca1` (001, 002, 003, 004, 005 y 006 en verde) más las ejecuciones locales del ciclo; Playwright 002 en Chromium 360/768/1366: 92 pasadas + 1 repetida y pasada tras un 503 de saturación del pool (`DB_POOL_MAX=12`). Playwright de 002–006 no corre en GitHub Actions. Detalle en `tasks.md`.
- **T067** (parcial): quedan **80 bases temporales `ayacucho_003_test_*`** en el servidor de validación, restos de suites interrumpidas o cortadas por tiempo de toda la sesión. No se borraron; las decide el Product Owner.
- **CI** (`notificaciones.yml`, `contratacion.yml`, `finalizacion.yml`): escritos y comprobados por pruebas de aislamiento; **no ejecutados en GitHub Actions**.
- **Revisión de seguridad humana** (T058): la matriz tiene evidencia automática por cada fila; no la revisó una persona distinta de quien implementó.
- **T053 y T055 de la 005 y T071 y D-01 de la 004** no se cerraron.

## 5. Riesgos residuales

- El p95 de la lista en SC-601 (423 ms) deja poco margen sobre 500 ms en este equipo.
- Las integraciones concurrentes pueden agotar las conexiones de PostgreSQL en equipos con poca memoria (el de esta sesión tenía menos de 1 GB libre).
- El correo depende de un único proveedor SMTP; la recuperación automática acota la carga (una sonda cada 240 s) pero un fallo de más de 24 h solo se recupera con `avisos:reencolar`.
- La política de retención de 18 meses no está implementada.
