# Estado de implementación · 004 Contratación

**Actualización del 5 de diciembre de 2026.** La 004 está fusionada en el PR #7 (`03985d4`). T055 de la 006 registra CI de 004 n.º 11 sobre `6995ca1`. PR15 tiene evidencia local con la 006. T071 (recorrido manual) permanece abierto con avance parcial y D-01 (aceptación directa) sigue diferido. Las secciones de implementación conservan el corte local del 2–3 de diciembre. [PR15 en el catálogo de pruebas](../../docs/05-gestion/04-pruebas.md).

## 1. Línea base (T001)

| Dato | Valor |
|---|---|
| SHA de `main` | `30a4f6c` («chore: agregar inicio integrado de WasiMaki»), con 001, 002 y 003 fusionadas |
| Operaciones antes de la 004 | 58 (17 + 23 + 18) |
| Migraciones antes de la 004 | 20 (1796000000001–3 de la 003 incluidas) |
| Entorno integrado | Proyecto Compose `ayacucho-003-validacion`: PostgreSQL 54331, Redis 63801, Garage 3911, correo 1027, proxy HTTPS 8447; backend en 3004 y Vite en 5177. Node 24.15.0 (toolchain local) |

## 2. Resultado de la implementación

| Medida | Resultado |
|---|---|
| Operaciones REST | **65** (17 + 23 + 18 + 7); arranque completo comprobado contra la unión de los cuatro contratos (`arranque-completo-004.spec.ts`) |
| Migraciones en el entorno integrado | **24** (`select count(*) from migrations`); aplicadas con `npm run db:migrate:003` sobre `ayacucho_003_validacion`, sin pérdida de datos; las 48 bases `ayacucho_003_test_*` residuales anteriores **no se tocaron** (`.local/evidencia/004/migraciones-t057.txt`) |
| Arranque integrado (T056) | Backend con 65 operaciones y `/api/v1/salud` = 200 (`arranque-t056.txt`) |

## 3. Pruebas ejecutadas (resultados reales)

Comandos desde `tecnologia/backend` con Node 24.15.0 y `NODE_OPTIONS=--experimental-vm-modules`; evidencia en `tecnologia/.local/evidencia/004/`.

| Grupo | Resultado |
|---|---|
| Lint y `tsc` (backend y frontend) | Limpios |
| Unitarias backend | 42 suites, **683 pruebas, todas pasan** (`final-unit.txt`) |
| Arquitectura | 4 suites, **22 pasan** (`final-arch.txt`), con las reglas nuevas de `dependency-cruiser` |
| Contrato 003 y 004 | 003: 6 suites, 95 pasan; 004: 1 suite, 14 pasan (`final-contract-003.txt`, `final-contract-004.txt`) |
| Integración 004 (PostgreSQL real) | 14 suites. En la pasada con `--maxWorkers=2`: 13 suites y 120 pruebas pasan y `elegir.spec.ts` falló por *timeout* de un hook bajo carga; **repetida aislada, pasa** (`final-integ-004.txt`, `final-reintento-aisladas.txt`) |
| Integración 003 (regresión) | 26 suites. Con `--maxWorkers=2`: 25 suites y 485 pruebas pasan y `seguridad-end-to-end.spec.ts` falló por *timeout* de hook; **repetida aislada, pasa (357 pruebas con la anterior)** (`final-integ-003.txt`) |
| Frontend unitarias (Vitest) | 26 archivos, 268 pruebas; 27 son nuevas de la 004. En una pasada completa fallaron 2 (una de la 003 que fijaba el filtro de rutas del ejecutor, ya actualizada, y una de navegación que expiró bajo carga y pasa sola) |
| Playwright 004 (Chromium, Firefox y WebKit × 360, 768 y 1366 px) | **72 de 72 pasan** (8 pruebas × 9 proyectos), segunda pasada tras corregir hallazgos (`e2e-matriz-completa.txt`; la primera pasada, con 5 fallos, queda en `e2e-matriz-primera-pasada.txt`) |
| Playwright 003 (regresión de UI, SC-409) | Matriz completa: **123 de 126 pasan** (`e2e-regresion-003.txt`). Fallaron 3: `firefox-360` us2:92 y us3:7 (con un fallo gráfico nativo de Firefox) y `webkit-768` accesibilidad:35. **Repetidas aisladas, las 3 pasan** (`e2e-regresion-003-reintento.txt`); causas y correcciones en §8 |
| SC-401 (100 × 10) | Cumplido (`concurrencia.spec.ts`) |
| SC-407 | Latencia real por HTTP con 120 contrataciones: p95 máximo **83 ms** (límite 2000 ms) (`sc407-latencia.json`) |

### No ejecutable en este entorno (declarado, no oculto)

- **Contratos e integración de 001 y 002.** Sus suites exigen sus propias instancias (PostgreSQL `54329` y `54330`, Garage `3900` y `3910`), detenidas desde antes de la 004. **Resuelto en el cierre técnico (§8):** se arrancaron los contenedores existentes, sin recrearlos ni tocar sus volúmenes, y las suites pasan. Queda fuera del alcance local el grupo opt-in `test:integration:002:infra` (4 suites con contenedores dedicados), que ejecuta la CI de la 003.
- **GitHub Actions.** El flujo `.github/workflows/contratacion.yml` es sintácticamente válido, pero **no se ha ejecutado**: no se afirma CI verde.
- **Respaldo y restauración (T076).** `respaldo-solicitudes.spec.ts` y `restauracion-solicitudes.spec.ts` de la 003 pasan con las 24 migraciones (regresión de integración 003). **No se amplían a las tablas de la 004** (R-004-03, declarado): quedan cubiertas solo por el respaldo completo de la base. El cierre técnico añadió `respaldo-restauracion-004.spec.ts` (§8): volcado completo de la base con datos de la 004 y restauración en una base nueva, con las tablas idénticas.
- **Recorrido manual de `quickstart.md` (T071).** No hubo una persona recorriéndolo: **PENDIENTE**. Lo cubre en automático el e2e (`contratacion.spec.ts`), que no lo sustituye.
- **Medición en celular real y sesión con participantes** (como PR06 y PR07 de la 003): **PENDIENTES**.

## 4. Defectos hallados y corregidos durante la implementación

1. **503 `DEPENDENCIA_NO_DISPONIBLE` bajo 10 elecciones simultáneas.** `nombresPublicos` tomaba otra conexión del pool (máximo 6) dentro de la transacción. Se pasó el contexto `tx`.
2. **Escrituras de selección silenciosas** en Cotizaciones: no afectaban filas si la cotización no estaba `ACTIVA`. Ahora cuentan filas (`RETURNING`) y fallan.
3. **Contrato 004 sin 409 `SOLICITUD_NO_ABIERTA`** y **contrato 003 sin `seleccionPendiente`** en `C003CotizacionDetalle`: añadidos en fuente y espejo (idénticos).
4. **Pruebas de la 003 que fijaban dominios cerrados** (migraciones, frontera 004, arquitectura, alcance de nombres públicos, tipos de aviso y columnas de `avisos_negocio`, filtro de rutas del ejecutor Playwright): actualizadas con la aprobación del PO para FR-416 / T024, sin debilitarlas (cada una se sustituyó por una comprobación equivalente o mayor).
5. **WebKit no devolvía el foco al cerrar un diálogo** (Safari no enfoca los botones al hacer clic): el disparador se enfoca explícitamente.
6. **Botones de la lista angostos y centrados a 360 px**: ocupan todo el ancho.
7. **Referencias a requisitos mal numeradas en comentarios y pruebas** (vencimiento, avisos, idempotencia, atomicidad): corregidas contra `spec.md`.
8. **Las comprobaciones de `Cache-Control` del contrato no existían**: añadida una prueba que verifica que cada respuesta de las siete operaciones lo declara.
9. **Certificado:** por error se renovó el certificado local de `.local/tls` (de la 001) al buscar el de la 003; se **restauró de inmediato** desde copia. El de la 003 está vigente hasta el 2026-12-26.

## 5. Archivos principales

- Backend: `src/modulos/contrataciones/**`, `src/composicion/{contrataciones-004,oferta-004,aplicacion-004,vencimiento-004,main,app.module,migraciones-003,solicitudes-003}.ts`, migraciones `1796000000004`–`7`, y los cambios aditivos en `modulos/{solicitudes,cotizaciones,notificaciones}`.
- Contratos: `specs/004-contratacion/contracts/openapi.json` y espejo `backend/contracts/contratacion.openapi.json`; cambios aditivos en los de la 003.
- Frontend: `src/features/contrataciones/**`, `src/composicion/{App,contrataciones}.ts(x)` y cambios en `src/features/solicitudes-cotizaciones/**`.
- Pruebas: `backend/test/{unit,contract,integration,architecture}/contratacion/**`, `backend/test/soporte/contratacion/**`, `frontend/test/unit/contrataciones/**`, `frontend/test/e2e/contratacion/**`, `frontend/test/e2e/solicitudes-cotizaciones/auditoria.ts` (helpers de accesibilidad extraídos y compartidos).
- CI y configuración: `.github/workflows/contratacion.yml`, `frontend/playwright.003.config.ts` (carpeta de la 004 y evidencia en `.local/evidencia/004/`), `backend/package.json` (`test:integration:004`), `tecnologia/dependency-cruiser.cjs`.
- Documentación: `docs/**` (api-rest, modelo de datos, seguridad, diseño interno, pruebas, riesgos, backlog, trazabilidad), `README.md`, `excepciones.md`, `evidencia/{matriz-de-seguridad,trazabilidad,descripcion-pull-request}.md`.

## 6. Estado de las tareas

Ver `tasks.md`: solo están marcadas `[x]` las que tienen evidencia real. **Sin cerrar:** solo T071 (recorrido manual; ver `evidencia/lista-comprobacion-manual-t071.md`). T058 y T072 se cerraron en el cierre técnico (§8).

## 7. Decisiones abiertas y riesgos

- D-01 a D-05 y PR15, en `excepciones.md`: **la aceptación directa (D-01) no se satisface**.
- R-004-01: sin entrega de avisos (006), un prestador puede no ver a tiempo una selección; mitigado con lista, plazo destacado y avisos registrados.
- R-004-03: respaldo y restauración selectiva no cubren las tablas de la 004.
- Las 48 bases `ayacucho_003_test_*` residuales siguen sin eliminar por instrucción. El trabajo `validar-004` de la CI sí exige cero residuales (en un ejecutor limpio).
- La CA y el certificado de pruebas de la 003 caducan el 2026-12-26; hay que renovarlos antes de repetir la matriz de navegadores después de esa fecha.
- Una desviación respecto de T035: el vencimiento no usa `SKIP LOCKED`; reprocesa cada candidato con la cadena completa de bloqueos para respetar el orden global (idempotente, probado con dos ejecuciones simultáneas).

## 8. Cierre técnico (2026-12-03)

### T058 y T072 · regresión de 001 y 002
Causa: sus suites usan sus propias instancias (001: PostgreSQL 54329, Garage 3900, Redis 63799, correo 1025; 002: 54330, 3910, 63800, 1026), detenidas tras consolidar la 003 en el entorno integrado. No se pueden redirigir a `ayacucho-003-validacion` sin tocar las pruebas (validan nombres de base `ayacucho_001_*` y `ayacucho_002_*` y la configuración local de cada una), así que **no se modificó ninguna**. Solución temporal y controlada: `docker start` de los contenedores existentes de 001 y después de 002 (nada recreado, ningún volumen ni red tocado) y `docker stop` al terminar; hoy quedan detenidos como estaban.

| Suite | Resultado | Evidencia |
|---|---|---|
| Contrato 001 (`usuarios-acceso` y `fundacion`) | 11 suites, **126 pasan** | `t058-contract-001.txt` |
| Integración 001 (`usuarios-acceso` y `fundacion`) | 12 suites, **129 pasan** | `t058-integ-001.txt` |
| Contrato 002 (`prestadores-catalogo`) | 7 suites, **76 pasan** | `t072-contract-002.txt` |
| Integración 002 (`test:integration:002`) | 17 suites, **165 pasan** | `t072-integ-002.txt` |
| Unitarias y arquitectura 001–004; 003 y 004 de contrato e integración; Vitest | ya registrados en §3 y repetidos abajo donde hubo fallos | — |

Alcance: el grupo `test:integration:002:infra` (`redis-revision`, `procedimiento-rf39-aislado`, `restauracion-portafolio`, `fotos-cuenta-composicion`) exige contenedores dedicados que las propias pruebas detienen o vacían; no se ejecutó en local. Es el mismo alcance con el que se cerró la 003 (T025) y lo ejecuta el trabajo de regresión de 002 de `.github/workflows/solicitudes-cotizaciones.yml`, **no ejecutado** todavía.

### Pruebas intermitentes
| Fallo | Naturaleza | Corrección y verificación |
|---|---|---|
| `elegir.spec.ts` (integración 004): *timeout* de 30 s en `afterAll` | **Recursos.** El cierre (parar la aplicación, Garage y `DROP DATABASE … FORCE`) superó el tiempo por omisión con 2 suites pesadas en paralelo; el producto no interviene | `afterAll` de las 14 suites de integración 004 con 120 s explícitos. Repetido con las suites más pesadas a la vez (`elegir`, `carreras`, `concurrencia`, 3 trabajadores): 3 suites, 44 pruebas pasan (`estabilidad-integ-004.txt`) |
| `seguridad-end-to-end.spec.ts` (integración 003): trabajador de Jest caído | **Recursos.** Sin fallo de aserción; el proceso hijo murió tras 4 reintentos, con `errores-concurrencia` en paralelo y 53300 («demasiadas conexiones») registrado en esa pasada | Sin cambio de código. Repetido con la misma pareja y 2 trabajadores: 2 suites, 458 pruebas pasan (`estabilidad-integ-003.txt`). **Sigue siendo posible bajo carga**; no se afirma que desaparezca |
| Vitest `navegacion-compuesta` (primera prueba del archivo) | **Recursos / carga fría.** Importa toda la aplicación (ahora con el módulo de la 004) y superó los 5 s por omisión; falló en dos pasadas completas | `testTimeout` y `hookTimeout` de 20 s en `vitest.config.ts`. Dos pasadas completas posteriores: 26 archivos, **268 pruebas pasan** (`final-fe-vitest-3-1.txt`, `-3-2.txt`) |
| Playwright `firefox-360` us2:92 y us3:7 | **Navegador.** Fallo gráfico nativo de Firefox (`RenderCompositorSWGL`) y desmontaje del contexto fuera de plazo | Sin cambio. Aisladas, pasan |
| Playwright `webkit-768` accesibilidad:35 | **Navegador bajo carga.** El primer Tab dejó el foco fuera del documento (0 paradas); no era un defecto de la pantalla | `recorrerConTeclado` (`auditoria.ts`) devuelve el foco a la página y reintenta, como máximo 2 veces y **solo si no hubo ninguna parada**; los umbrales no cambian. Repetido ×2 en `webkit-768`, `webkit-360` y `chromium-1366` sobre las dos pruebas de accesibilidad: **42 de 42** (`estabilidad-e2e-accesibilidad.txt`) |

**Limitación declarada:** no se repitieron las matrices completas (Playwright 003 de 126 pruebas, Playwright 004 de 72, integración 003 de 26 suites e integración 004 de 14), por no haber un cambio de producto que lo justifique. Sin una pasada limpia completa posterior, no puede afirmarse que esas matrices queden sin intermitencias bajo carga; sí que cada fallo observado pasa al repetirlo y que las causas son de recursos o del navegador. Efecto lateral: las pasadas con fallo dejaron **7 bases `ayacucho_003_test_*` más** en el PostgreSQL integrado (55 en total frente a las 48 anteriores); no se eliminaron por instrucción.

### Respaldo y restauración de las tablas 004 (R-004-03)
El respaldo de la 003 es un `pg_dump` completo de la base, de modo que **incluye** las tablas de la 004; lo que no tiene es una restauración selectiva ni una comparación fila a fila de ellas. Nueva prueba `respaldo-restauracion-004.spec.ts` (PostgreSQL real): crea contrataciones confirmada, rechazada y pendiente por la API, vuelca la base con `pg_dump`, restaura con `psql` (`ON_ERROR_STOP`) en una base nueva y comprueba tablas idénticas (`contrataciones`, `contrataciones_transiciones`, cotizaciones, versiones, solicitudes y avisos), 3 y 5 filas, mismos índices y disparadores, y que en la base restaurada siguen rechazándose el borrado y la reversión de un estado terminal (`respaldo-restauracion-004.txt`: pasa). **Alcance:** demuestra los datos de la 004; no es el procedimiento operativo con puerta, objetos y Redis, que sigue siendo el de la 003, y la restauración selectiva de la 004 sigue sin existir.

### Certificados locales
`.local/003/tls` (el que usan las pruebas de la 003 y la 004): CA y certificado válidos hasta 2026-12-26 (`openssl verify`: OK). `.local/tls` (el de la 001): la CA y su clave no cambiaron (2026-11-16); `localhost.crt` es el original restaurado y **caducó el 2026-11-30**, antes de la renovación errónea, por lo que ya no valida (hay que regenerarlo antes de volver a usar la pila HTTPS de la 001). `ca.srl` es solo el contador de números de serie que `openssl` actualizó en esa renovación: inocuo, ignorado por Git, sin efecto sobre la CA.

### CI (`contratacion.yml`)
Revisado sin ejecutarlo: YAML sin tabuladores, mismas versiones de acciones que los otros tres flujos, y todos los scripts que invoca existen (`dev:prepare:003`, `start:validation:003 --verificar-config`, `storage:init:003`, `db:migrate:003`, `test:seed:003`, `test:unit`, `test:contract`, `test:architecture`, `test:integration:003`, `test:integration:004`, y `lint`, `typecheck`, `build` y `test:unit` del frontend); instala con `npm ci` sobre los lockfiles existentes. Es una copia fiel de la estructura de la 003. La nueva prueba de respaldo entra en `test:integration:004`. **No se ha ejecutado en GitHub Actions.**

### T071
Preparada la lista de comprobación en `evidencia/lista-comprobacion-manual-t071.md`. **Sigue abierta** hasta recibir la evidencia de la comprobación manual.

### T071 · escenarios preparados y pruebas focalizadas (2026-12-03)
Avance parcial recibido de la persona responsable (ruta feliz con una cotización) anotado en `evidencia/lista-comprobacion-manual-t071.md`. **T071 sigue abierta**: faltan los puntos 3, 4, 8, 9, 10, 11, 12, 13 y 14 y los detalles de 1, 2, 5, 6 y 7, a 360 y 1366 px. El Product Owner confirmó el flujo principal y decidió no seguir con más comprobaciones manuales por ahora: lo comprobado se registra como aprobado y **lo demás queda PENDIENTE de verificación manual** (no se declara verificado). Hay una **propuesta de alcance reducido para su aprobación** en `evidencia/propuesta-alcance-t071.md`; no está aprobada y no cambia el criterio de T071.

- **Escenarios para la revisión manual** (seis solicitudes `T071-E1`…`E6` con cuentas ficticias de la semilla 003 sin contrataciones previas: cliente `clienteDos`; prestadoras `ana`, `gema` y `beto`), creados por la API con un guion local no versionado (`tecnologia/.local/t071/`, ignorado por Git). Solo se añadieron datos; no se modificó ni borró ninguno y no se tocaron las cuentas ni la contratación confirmada de la prueba manual. Estado verificado en la base: E1 sin selección; E2 a E6 con una selección pendiente (plazo 24 h y, en E3, 6 h por la vigencia de la cotización). Dos intentos fallidos del guion dejaron cuatro solicitudes de revisión repetidas que se cerraron (son mías); no quedó ninguna contratación huérfana.
- **Guía por escenario** (cuenta, pantalla, acción, resultado y evidencia): `tecnologia/.local/t071/guia-revision.md` (contiene identificadores y rutas del entorno, por eso no se versiona).
- **Pruebas focalizadas** (PostgreSQL real, API real): `elegir`, `responder`, `retiro`, `permisos-avisos`, `visibilidad-resultado` y `lecturas`: **6 suites, 40 pruebas pasan** (`t071-focalizadas-integ.txt`); Vitest `test/unit/contrataciones`: 2 archivos, 27 pasan (`t071-focalizadas-fe.txt`). Cubren estimada no elegible, segunda selección, bloqueo de modificar y retirar, `SELECCIONADA` y `NO_SELECCIONADA`, rechazo, retiro, edición y cierre, ajeno = inexistente, ausencia de datos de contacto, plazo y estado de la solicitud. No sustituyen la comprobación en el navegador.

### Corrección de la CI del PR #7: selección de suites en el flujo de la 001
- **Causa confirmada:** `tecnologia/scripts/validar-001-ci.sh` (lo ejecuta `usuarios-acceso.yml`) excluía por patrón `prestadores-catalogo|solicitudes-cotizaciones` pero no `contratacion`. Las 15 suites de `test/integration/contratacion/` entraron en la integración de la 001; usan el entorno aislado de la 003 y fallaron con `ENOENT` al leer `tecnologia/.local/003/backend.env` (`scripts/entorno-003.ts`). Es un fallo de selección de suites, no del producto.
- **Corrección:** el script añade `contratacion` a las exclusiones de unitarias, integración, contrato y arquitectura, y `test/unit/contrataciones/**` a las del frontend, igual que ya hacía con 002 y 003. No se eliminó ni se debilitó ninguna prueba.
- **Comprobación local** (`jest --listTests` con los patrones nuevos): integración 27 → 12 suites (salen exactamente las 15 de contratación), unitarias 12 → 11, contrato 12 → 11, arquitectura 3 → 2; ninguna ruta de `contratacion` queda y las 12 de 001 (`usuarios-acceso` y `fundacion`) siguen, las mismas que pasaron en local (129 pruebas).
- **Cobertura conservada:** las suites excluidas siguen en `contratacion.yml` (unitarias, contrato, arquitectura, `test:integration:004` y Vitest completo); unitarias y arquitectura de contratación también corren en los flujos de 002 y 003, que no las excluyen y pasaron.
- **Otros flujos revisados:** `prestadores-catalogo.yml` y `solicitudes-cotizaciones.yml` seleccionan la regresión de 001 con una lista positiva (`usuarios-acceso|fundacion`) y la integración de 002 con `prestadores-catalogo`; ningún otro flujo ejecuta la integración de contratación fuera de `contratacion.yml`.
