# Guía de ejecución de la integración continua de 003

Flujo: `.github/workflows/solicitudes-cotizaciones.yml` («003 Solicitudes y cotizaciones»). Tarea T094.

## 1. Qué hace y qué no hace

| Trabajo | Qué ejecuta | Infraestructura propia | Evidencia |
|---|---|---|---|
| `calidad` | `npm ci`, lint, typecheck y build del backend y del frontend; pruebas unitarias del frontend | Ninguna | `…/003/ci/frontend/*.xml` |
| `validar-003` | Configuración, migraciones, bucket y semilla de 003; después unitarias, contratos, arquitectura e integración de 003 (`--testPathPatterns solicitudes-cotizaciones`); y comprobación de que no quedan bases temporales | Proyecto `ayacucho-003-validacion` (PostgreSQL 54331, Redis 63801, correo 1027, Garage 3911) | `…/003/ci/{unitarias,contratos,arquitectura,integracion}/*.xml`, `bases-residuales-003.txt`, `contenedores.txt` |
| `regresion-001` | Unitarias, contratos e integración (`--runInBand`) de 001 (`usuarios-acceso\|fundacion`) | Compose de 001 efímero | `…/003/ci/regresion-001/**` |
| `regresion-002` | Unitarias y arquitectura (todo menos 003), contratos de 002, integración ordinaria de 002 e integración de 002 que altera infraestructura (RF39, Redis aislado, restauración coordinada, fotografías de cuenta); comparación de la semilla y huella de 002 antes y después; bases residuales | Proyectos `ayacucho-002-validacion` y `ayacucho-ensayo-restauracion` y dos contenedores aislados (Redis 63850, PostgreSQL 54340) | `…/003/ci/regresion-002/**` |
| `regresion-001-002` | Resumen: falla si `regresion-001` o `regresion-002` no terminan con éxito | Ninguna | — |

Los cinco trabajos corren en ejecutores distintos de GitHub (`ubuntu-24.04`): no comparten Docker, puertos ni archivos. Tras `calidad` se ejecutan `validar-003`, `regresion-001` y `regresion-002` en paralelo.

**No ejecuta** k6 (PR01), Playwright de 003 (PR06 y PR07), cobertura Jest, ni el ensayo de respaldo y restauración de 003 (Fase 8: T096 a T100). Esa evidencia es local y se registra aparte; la CI **no** la respalda.

Por qué `regresion-002` está aquí: el flujo de 002 (`prestadores-catalogo.yml`) solo se activa con empujes a `main` y a la rama de 002 (y con solicitudes de integración), así que un empuje a la rama de 003 no ejecutaría la regresión de 002. Los pasos son los de su trabajo `validar-002`, con la evidencia bajo 003.

Se activa con `push` a `main` y a `003-solicitudes-y-cotizaciones`, con `pull_request` y con ejecución manual (`workflow_dispatch`), siempre que cambien `tecnologia/**`, `specs/003-solicitudes-y-cotizaciones/**` o el propio flujo.

## 2. Compatibilidad de los nombres de contenedores

Las pruebas y el flujo nombran contenedores de Compose v2 (`<proyecto>-<servicio>-1`). Los ejecutores de GitHub traen Compose v2, y el flujo fija el proyecto con `-p`:

| Contenedor | Quién lo usa | Origen del nombre |
|---|---|---|
| `ayacucho-003-validacion-objetos-1` | `aislamiento-almacenamiento.spec.ts` (`docker exec … /garage bucket info`) | `-p ayacucho-003-validacion` + servicio `objetos` |
| `ayacucho-003-validacion-postgres-1` | Paso «bases temporales de 003» y las pruebas de respaldo y restauración (T096: `docker exec … pg_dump/psql`, usuario `ayacucho_validacion_003`) | ídem + servicio `postgres`; usuario y base fijados en `compose.003.yaml` |
| `ayacucho-002-validacion-postgres-1` y `-redis-1` | `regresion-002` y las suites de 002 | `-p ayacucho-002-validacion` |
| `ayacucho-ensayo-restauracion-*` | Ensayo de restauración de 002 | `-p ayacucho-ensayo-restauracion` |

Ningún código de prueba ni de producción de 003 usa nombres de contenedores fuera de esa lista. Si se cambia `-p` en el flujo, hay que cambiar también estos nombres.

## 3. Equivalentes locales en PowerShell (Windows)

Prerrequisito: Node 24.15.0 del proyecto y Docker Desktop con el entorno de 003 activo.

```powershell
cd C:\Users\anderson\Downloads\Plataforma-Servicios-Construccion-Ayacucho\tecnologia\backend
$env:PATH = "$((Resolve-Path ..\.local\toolchain\node_modules\node\bin).Path);" + $env:PATH
```

**Precaución con `--`.** En PowerShell, `npm run <script> -- <argumentos>` ejecuta `npm.ps1`, que **pierde el `--`**: npm toma el filtro como opción propia y Jest ejecuta **todas** las suites del proyecto (56 de integración). Ejecute siempre mediante `cmd /c` y compruebe antes con `--listTests`:

```powershell
cmd /c "npm run test:integration:003 -- --listTests"                        # debe listar 23 suites de 003
cmd /c "npm run test:contract -- --testPathPatterns solicitudes-cotizaciones"
cmd /c "npm run test:architecture -- --testPathPatterns solicitudes-cotizaciones"
cmd /c "npm run test:unit -- --testPathPatterns solicitudes-cotizaciones"
cmd /c "npm run test:integration:003"
```

Selecciones verificadas con `--listTests` el 2 de diciembre de 2026 (sin ejecutar pruebas):

| Grupo | Suites |
|---|---|
| 003: unitarias / contratos / arquitectura / integración | 17 / 6 / 1 / 23 |
| 001: unitarias / contratos / integración | 9 / 11 / 12 |
| 002: unitarias (todo menos 003: incluye 13 de 002, 9 de 001 y 2 comunes) / arquitectura (todo menos 003) / contratos / integración ordinaria / infraestructura | 24 / 2 / 7 / 17 / 4 |

Las suites de 003 no se cruzan con las de 001 ni 002, y los filtros de 002 no seleccionan las de 003.

Recursos: el equipo de desarrollo tiene unos 8 GB de RAM. Ejecute **un grupo a la vez** y no deje la API, Vite ni otras ventanas pesadas abiertas. Los ejecutores de GitHub usan `--maxWorkers=2` para 003 (igual que `npm run test:integration:003`); sin `--maxWorkers`, Jest usaría casi todos los núcleos.

## 4. Cómo publicar y verificar la ejecución (a cargo del propietario del repositorio)

1. En la rama `003-solicitudes-y-cotizaciones`, revise `git status` y `git diff` del flujo y de esta guía. Haga el `commit` y el `push` usted mismo.
2. En GitHub, abra **Actions → «003 Solicitudes y cotizaciones»** y busque la ejecución cuyo **SHA** sea el del commit publicado. No tome una ejecución anterior.
3. Compruebe los cinco trabajos: `Calidad`, `Validación 003`, `Regresión de compatibilidad con 001`, `…con 002` y `…con 001 y 002`. Un resultado verde exige que los cinco sean verdes; «Éxito» general con un trabajo amarillo o cancelado no vale.
4. Descargue los artefactos (`solicitudes-cotizaciones-003-*-<sha>-<intento>`) y confirme que contienen los XML de Jest y los `.txt` (`bases-residuales-003.txt` debe estar vacío).
5. Si un trabajo falla, abra su registro, identifique el primer paso rojo y use **Re-run failed jobs** solo si el fallo es de infraestructura (red, imagen, tiempo de espera). Registre cada intento: una repetición verde **no** equivale a una primera ejecución limpia.
6. Anote el resultado en `implementation-status.md` (apartado de T094) con el número de la ejecución y el SHA exacto.

Resultado registrado: commit `5d512fb` · cinco trabajos aprobados (comunicado por el Product Owner; número de ejecución sin anotar).

Plantilla para anotar:

```
CI de T094 · ejecución n.º ___ · commit ___________ · fecha ____-__-__
Calidad: ___ | Validación 003: ___ | Regresión 001: ___ | Regresión 002: ___ | Resumen 001 y 002: ___
Intentos: ___ (re-ejecuciones: ___) | Observaciones: ______________________
```

## 5. Límites y riesgos conocidos

- **El flujo no se ha ejecutado en GitHub con estos cambios.** Se comprobó su sintaxis YAML, la estructura de trabajos y dependencias, las selecciones de pruebas con `--listTests` y las constantes de contenedores contra los archivos de Compose. No se pudo validar el arranque de los contenedores del flujo en esta sesión (Docker Desktop estaba detenido).
- `regresion-002` es la parte más larga y de mayor riesgo: levanta el ensayo de restauración y los contenedores aislados de Redis y PostgreSQL, y ejecuta las 4 suites de infraestructura de 002 (35 pruebas) que en T093 se ejecutaron en local (35/35). Su límite es de 60 minutos.
- La comprobación de bases temporales de 003 es **nueva** y puede fallar si una suite deja una base `ayacucho_003_test_*` (localmente hay bases residuales de ejecuciones abortadas en Windows; en un ejecutor limpio debería haber cero). Si falla, el contenido de `bases-residuales-003.txt` identifica la base.
- Aborto nativo intermitente de Node `0xC0000409` y avisos `worker failed to exit gracefully`: se han visto en Windows, sin causa identificada; no hay registro de que ocurran en los ejecutores Linux de GitHub, pero tampoco hay garantía.
- Los trabajos de respaldo y restauración de 003 (T096 a T100) y la limpieza periódica (`solicitudes:limpiar:003`, `solicitudes:verificar:003`) se añadirán con esas tareas.
