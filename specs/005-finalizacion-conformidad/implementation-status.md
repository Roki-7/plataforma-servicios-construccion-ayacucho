# Estado de implementación · 005 Finalización y conformidad

**Actualización del 5 de diciembre de 2026.** La 005 está fusionada en el PR #8 (`a96118a`). T055 de la 006 registra CI de 005 n.º 9 sobre `6995ca1`. Quedan pendientes T053 (lista firmada de seguridad y accesibilidad) y T055 (recorrido o aceptación escrita de su equivalencia). La evidencia de las secciones siguientes corresponde al corte de implementación del 3 de diciembre y está en `tecnologia/.local/evidencia/005/`. [Equivalencia del quickstart](evidencia/equivalencia-quickstart.md).

## 1. Línea base y resultado

| Dato | Valor |
|---|---|
| Base | `main` en `03985d4` (001 a 004 fusionadas) |
| Operaciones REST | **71** (17 + 23 + 18 + 7 + **6**); arranque comprobado en `arranque-completo-005.spec.ts` y `composicion-contratos.spec.ts` |
| Migraciones | **28** (24 + 4: `1796000000008` a `…011`); aplicadas en el entorno integrado `ayacucho-003-validacion` con respaldo previo (`tecnologia/.local/005/respaldo-previo-005-*.sql`) |
| Estados nuevos | Contratación: `CIERRE_SOLICITADO`, `FINALIZADA`; solicitud: `COMPLETADA`; cuatro tipos de aviso |
| Tareas | **54 de 56 verificadas**; T053 y T055 quedan para el Product Owner (ver §4) |

## 2. Pruebas ejecutadas (resultados reales, local con PostgreSQL 18)

| Grupo | Resultado |
|---|---|
| `tsc`, ESLint y build, backend y frontend | Limpios (`exit 0`) tras la corrección de CI del 2026-12-03. **Corrección:** el informe anterior solo había ejecutado ESLint del frontend; el de backend, que usa el job de calidad de la CI, no se había ejecutado y la primera ejecución de GitHub Actions encontró dos errores en pruebas (`nucleo.spec.ts`, variable sin uso; `latencia-sc506.spec.ts`, `let` sin reasignación), ya corregidos sin quitar pruebas ni aserciones |
| Integración de la 005 | 14 suites, 81 pruebas. **Pasada completa: 13 suites y 80 pruebas pasan; falló 1** (`concurrencia.spec.ts`, ronda 84 de 100: un 5xx por no obtener conexión a PostgreSQL con la máquina saturada, 264 s frente a 99 s aislada). **Repetida aislada: 6 de 6 pasan**, y con la configuración de la CI (`--maxWorkers=2`) **14 suites y 81 pruebas pasan** (`integracion-005-como-ci.txt`). Causa documentada abajo |
| Unitarias, contrato y arquitectura de la 005 | 5 suites, **57 pruebas, todas pasan** |
| Unitarias y arquitectura de la 003 y la 004 | 20 suites, **341 pasan** |
| Regresión integración 004 | 15 suites; 14 pasaron y `migraciones.spec.ts` falló por el orden y la reversión de migraciones (cambio esperado, D4). Tras ajustarlo: **21 de 21** |
| Regresión integración 003 | 26 suites, 831 pruebas; 22 suites pasaron y 4 fallaron por cambios aditivos de la 005 (D4): `migraciones-003`, `frontera-004`, `avisos-negocio` y `diferimientos-e1-e2`. Tras ajustarlas: **3, 8, 18 y 9 pruebas pasan** |
| Frontend (Vitest) | 28 archivos, **285 de 285** |
| Playwright 005 | **126 de 126** (14 × 9 proyectos: Chromium, Firefox y WebKit × 360, 768 y 1366 px), `e2e-matriz-final.txt`. En el camino: un problema de navegadores no instalados (se usó `PLAYWRIGHT_BROWSERS_PATH` del proyecto), el mínimo de paradas de teclado de la vista finalizada (Firefox y WebKit no tabulan todos los enlaces) y el tiempo del recorrido largo en WebKit (`test.slow()`); ningún cambio de producto |
| Playwright regresión 003 y 004 (Chromium 360, 768 y 1366) | **57 de 57** |
| SC-501 (100 × 10) | Cumplido en aislamiento (`concurrencia.spec.ts`) |
| SC-506 | p95 = **86 ms** (máximo 149 ms) con 120 × 20; `cierresPendientes` 20 ms (`latencia-sc506.txt`) |

**Causa del 5xx de SC-501 (revisión final, 2026-12-03).** No es un defecto de la lógica de concurrencia. Evidencia: (1) los logs del fallo muestran `db.conexion` (no se obtuvo conexión del pool: `max 6`, `connectionTimeoutMillis 1500`, configuración compartida desde la 001) y respuestas 503 `DEPENDENCIA_NO_DISPONIBLE`, en ráfaga y con la ejecución tardando 264 s frente a 99 s aislada, porque aquella pasada corrió las 14 suites en paralelo con los *workers* por omisión de Jest; (2) diagnóstico focalizado de 60 rondas × 10 peticiones mezcladas: **sin carga ajena, 0 errores y 0 violaciones del invariante** (ronda máxima 789 ms); **con 8 consultas pesadas ajenas sobre PostgreSQL, 18 de 600 respuestas fueron 503 (`db.conexion`) y 8 409 `CONFLICTO_CONCURRENTE`, con 0 violaciones** (nunca `FINALIZADA` con una `ABIERTA` ni sin solicitud `COMPLETADA`; ronda máxima 19 s); (3) ninguna escritura necesita una segunda conexión mientras mantiene la transacción (la sesión se revalida antes de abrirla), así que no hay bloqueo mutuo del pool; (4) con la configuración exacta de la CI (`npm run test:integration:005`, `--maxWorkers=2`): **14 suites y 81 pruebas pasan**, `concurrencia.spec.ts` incluida. Conclusión: bajo saturación de la base de datos el sistema degrada de forma controlada (503 reintentable, sin efectos parciales); es una limitación de recursos del equipo, no una pérdida de integridad. No se aumentaron tiempos ni se relajó ninguna aserción. Evidencia: `tecnologia/.local/evidencia/005/{diagnostico-pool,integracion-005-como-ci}.txt` y `evidencia/diagnostico-pool.spec.ts.txt`.

## 3. Cambios en pruebas anteriores (D4)

Seis suites de integración y varias unitarias y de contrato se actualizaron de forma aditiva; ninguna aserción se debilitó. Lista completa en `excepciones.md`.

## 4. Limitaciones y pendientes reales

- **T053 (revisión de seguridad y accesibilidad firmada)**: hay evidencia automática (matriz de permisos, privacidad de avisos, contraste, teclado, foco, sin desplazamiento horizontal), pero no una lista firmada por una persona: la firma es del Product Owner.
- **T055 (quickstart)**: no se ejecutó a mano. Se propone al Product Owner aprobar por escrito la evidencia automática equivalente (recorrido completo en Playwright y en HTTP real) o ejecutarlo él.
- **CI de GitHub Actions** (`finalizacion.yml`, y `contratacion.yml` con 28 migraciones): escritos y comprobados localmente por `aislamiento-ci.spec.ts`, **no ejecutados en GitHub**. Playwright y k6 no corren en CI.
- **001 y 002**: sus suites de contrato e integración necesitan su propia infraestructura (puertos 54329, 54330 y 3910), que no estaba levantada; **no se ejecutaron**. Lo comprobado: migraciones sobre una base con 001 y 002 y arranque de las 71 operaciones (suites de la 003 y la 004).
- **Prueba manual en celular físico** y sesión con participantes: no realizadas.
- **Entorno integrado**: `ayacucho-003-validacion` quedó migrado a 28 migraciones (aditivas) y contiene datos ficticios de las pruebas de interfaz. No se eliminó ninguna base, volumen ni dato.
- **Producto (decisiones del PO, no defectos)**: sin cierre por silencio (R17); avisos solo registrados (R18, 006); sin cancelación, disputas ni reapertura (011/012); sin avances, pagos ni `EN_EJECUCION` (009/010).
- **Riesgos para publicación real**: ver R15 a R19 en `docs/05-gestion/05-riesgos.md`.

## 4 bis. Escenario 10 de US2 (resuelto)

El Product Owner aprobó el 2026-12-03 la opción A: el marcado HTML se rechaza con 400 (regla de texto plano de la plataforma). La spec, el plan, la investigación, el quickstart y la trazabilidad se corrigieron para reflejarlo; el código y las pruebas no cambian. Detalle en `excepciones.md`.

## 5. Verificación de no-alcance (T054)

`git status` y `git diff` revisados el 2026-12-03: no hay archivos de 006, 009, 010, 011 ni 012; de `specs/004-contratacion/` solo cambió `contracts/openapi.json` (enumeraciones aditivas, D4); `tasks.md`, `implementation-status.md`, `excepciones.md` y `evidencia/` de la 004 (donde viven T071, PR15 y D-01) no se tocaron.
