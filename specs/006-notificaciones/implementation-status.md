# Estado de implementación · 006 Notificaciones

**Estado integrado al 5 de diciembre de 2026.** La 006 se fusionó mediante el PR #9 (`6995ca1`). El PR #10 (`e71832e`) incorporó el ciclo de cierre del MVP. T032, T053, Swagger y el acta de T067 forman parte del trabajo local sobre `rescate/local-swagger-20261205`.

## 1. Línea base y resultado

| Dato | Valor |
|---|---|
| Base | `main` en `a96118a` (001 a 005 fusionadas) |
| Operaciones REST | **74** (71 + **3**: `GET /avisos`, `GET /avisos/resumen`, `PATCH /avisos/{avisoId}`); arranque comprobado en `arranque-completo-006.spec.ts` y `composicion-contratos.spec.ts` |
| Migraciones | **29** (28 + 1: `1796000000012`, módulo Notificaciones); aplicada en el entorno `ayacucho-003-validacion` (1 988 avisos históricos quedan `NO_APLICA`) |
| Tareas | **74 de 74 registradas como cerradas.** T067 por D-609 y D-610; T050 con reservas de alcance. T032, T053, T054 y T057 tienen evidencia ejecutada. La firma de T058 sigue pendiente (ver §4). |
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
| Playwright 006 | 5 de diciembre: `notificaciones.spec.ts` **54/54** en nueve proyectos. `accesibilidad.spec.ts`: **26/27** en la primera pasada por una caída nativa en Firefox a 360 px y **9/9** en tres repeticiones de ese proyecto. La cobertura consolidada es **81/81** (Chromium, Firefox y WebKit × 360, 768 y 1366 px). La pasada histórica anterior cubría 63/63 y la de Chromium a tres anchos, 21/21 tras repetir tres casos con tiempo agotado. |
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

- **T054** (cerrada, 3 de diciembre de 2026): E2E con SMTP detenido en Chromium a 1366 px (`smtp-caido.spec.ts`, opt-in). **PR15 está verificada localmente** mediante integración, recuperación EQ-08 y navegador. El recorrido de navegador queda fuera de GitHub Actions y se ejecutó en un solo proyecto.
- **T057** (cerrada, 3 de diciembre de 2026): `respaldo-restauracion-006.spec.ts`, 1 prueba con PostgreSQL real; ver `tasks.md`.
- **T050** (revisión visual manual): **cerrada el 5 de diciembre de 2026 con reservas.** El Product Owner declaró haber revisado WasiMaki a 390, 768 y 1366 px y que las vistas muestran adaptación correcta, navegación, búsqueda de servicios, resultados, perfiles y distribución de componentes. Reservas: (1) es una declaración del PO; sus capturas no están en el repositorio ni las vi; (2) el ancho revisado fue 390, no 360: el 360 solo lo cubren las capturas automáticas (`evidencia/006/e2e` y `t053-9proyectos`, 9 proyectos, sin desbordes comprobados por pruebas de accesibilidad y zoom); (3) lo que nombra el PO es la aplicación en general; la bandeja y la campana de la 006 las cubren las capturas automáticas; (4) **no existe prueba en celular físico** y no se declara. No se repitieron pruebas responsive.
- **T053** (**cerrada**, 5 de diciembre de 2026): sesión vencida (401 real) y destino no disponible (404 real `RECURSO_NO_DISPONIBLE`) añadidos a `notificaciones.spec.ts`; 54/54 en los 9 proyectos. Ver `tasks.md`.
- **T032** (**cerrada**, 5 de diciembre de 2026): `correo-por-tipo.spec.ts`, 17 pruebas con PostgreSQL y Mailpit reales para los 11 tipos con correo y los 2 sin correo, con control negativo. Ver `tasks.md`.
- **T055** (**cerrada**, 4 de diciembre de 2026): GitHub Actions sobre `6995ca1` (001, 002, 003, 004, 005 y 006 en verde) más las ejecuciones locales del ciclo; Playwright 002 en Chromium 360/768/1366: 92 pasadas + 1 repetida y pasada tras un 503 de saturación del pool (`DB_POOL_MAX=12`). Playwright de 002–006 no corre en GitHub Actions. Detalle en `tasks.md`.
- **T067** (cerrada por excepción, 5 de diciembre de 2026). El inventario histórico pasó de 82 a 37 bases temporales tras eliminar 45 previamente autorizadas (471,1 MiB, cero fallos). Los CSV muestran que las 37 del grupo A conservan sus OID y tienen cero conexiones en el registro posterior. D-609 aprueba conservarlas. D-610 acepta R1 con las reservas de comparabilidad: coincidencia de contrato e integración para 001 y 002, totales de integración con reservas para 003–005 y ausencia de comparación completa por módulo. R2 carece de una línea base histórica de filas. [Acta de cierre](evidencia/cierre-t067.md) · [Inventario](../../docs/05-gestion/12-inventario-bases-temporales-t067.md) · [Matriz R1](../../docs/05-gestion/13-matriz-recuento-r1-t067.md).
- **CI.** T055 registra seis flujos verdes en `6995ca1`, incluido Notificaciones n.º 5. En este corte, el historial local acredita la integración del PR #10 en `e71832e`; quedan por confirmar sus ejecuciones y ejecutar la CI sobre el futuro commit candidato con Swagger, T032 y T053. El flujo de 006 selecciona las suites de integración de PR15 y EQ-08 desde el PR #9. El E2E de T054, incorporado por el PR #10, es local y opt-in.
- **T058.** La matriz de seguridad tiene evidencia automatizada. Sigue pendiente la revisión por otra persona y la firma del Product Owner.
- **T053 y T055 de la 005 y T071 y D-01 de la 004** no se cerraron.

## 5. Riesgos residuales

- El p95 de la lista en SC-601 (423 ms) deja poco margen sobre 500 ms en este equipo.
- Las integraciones concurrentes pueden agotar las conexiones de PostgreSQL en equipos con poca memoria (el de esta sesión tenía menos de 1 GB libre).
- El correo depende de un único proveedor SMTP; la recuperación automática acota la carga (una sonda cada 240 s) pero un fallo de más de 24 h solo se recupera con `avisos:reencolar`.
- La política de retención de 18 meses no está implementada.
