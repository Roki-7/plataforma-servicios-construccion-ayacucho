# Incidentes de evidencia durante la validación de la 007

Registro permanente y versionado: la carpeta `tecnologia/.local/` está fuera de Git. Este documento separa en cada caso el **contenido original perdido** del **contenido actual**, que fue generado por la 007. Ningún archivo se ha recuperado: no se encontró ninguna copia verificable.

## INC-007-01 · JUnit de `evidencia/001` sobrescritos por ejecuciones de la 007

- **Periodo:** 2026-12-07 a 2026-12-08, sesiones de implementación de US2 y US3 de la 007.
- **Causa.** `jest.config.mjs` escribe por omisión en `../.local/evidencia/001` cuando falta `EVIDENCIA_JEST`, y `vitest.config.ts` tenía esa misma ruta fija. En las ejecuciones de la 007 se usó `$env:EVIDENCIA_JEST=''`, lo que en PowerShell **borra** la variable. También hubo ejecuciones de Vitest sin `--outputFile.junit`.

| Archivo en `tecnologia/.local/evidencia/001/` | Contenido original | Contenido actual (generado por la 007) |
| --- | --- | --- |
| `backend-unit-junit.xml` | **Perdido.** Fecha, ejecución y resultado desconocidos. | 2026-12-08 08:49: proyecto unitario completo en la rama `007-asistente-ia`, **872/872**. No es evidencia de la 001. |
| `backend-contract-junit.xml` | **Perdido.** Desconocido. | 2026-12-08 00:29: proyecto de contrato completo, 355 pruebas y 264 fallos, sin los entornos de 001–006. No es evidencia de la 001 ni indica regresión. |
| `frontend-junit.xml` | **Perdido.** Desconocido. | 2026-12-08 01:00: Vitest completo con la 007, 346/346. |
| `backend-architecture-junit.xml` | **Perdido.** Desconocido. | 2026-12-08 01:02: arquitectura, 37/37. |
| `backend-integration-junit.xml` | **Perdido.** Desconocido. | 2026-12-08 01:46: integración de la 007 en desarrollo, 21 pruebas y 4 fallos. |
| `backend-todos-junit.xml` | No se puede determinar si existía antes. | 2026-12-08 07:56: pruebas de mutación de `cuotas-y-circuito`, 22 pruebas y 1 fallo esperado de un mutante. |

Los subdirectorios de `evidencia/001` (`us1`–`us6`, `cierre`, `e2e-*`, `playwright-results`, `pr1-*`, etc.) conservan sus propios JUnit. No son copias de los archivos perdidos de primer nivel y no se tocaron.

## INC-007-02 · Matriz PR04 por celda de la 003 sobrescrita

- **Fecha:** 2026-12-08 08:14.
- **Causa.** Se lanzó por error una ejecución de Jest sin filtro de ruta: `--selectProjects` también tomó la ruta del archivo como nombre de proyecto, de modo que se ejecutaron los 103 archivos. Las suites de 002–006 fallaron por tiempo de espera de conexión, porque sus entornos no estaban activos. El `afterAll` de `backend/test/integration/solicitudes-cotizaciones/seguridad-end-to-end.spec.ts` escribe siempre en la ruta fija `evidencia/003/t090/matriz-pr04.json`.

| Archivo | Contenido original | Contenido actual |
| --- | --- | --- |
| `tecnologia/.local/evidencia/003/t090/matriz-pr04.json` | **Perdido.** Evidencia por celda de T090: 320 celdas. El resumen sobrevive en `specs/003-solicitudes-y-cotizaciones/implementation-status.md`, línea 644: 200 ×54, 201 ×10, 401 ×40, 403 ×63, 404 ×147, 409 ×6; 320 planificadas, ejecutadas y aprobadas. | 34 bytes, `{"celdas": [], "noAplica": []}`, de la ejecución fallida. **No es evidencia de la 003.** |

Las matrices `matriz-pr04-002.json` de la 002, en subcarpetas de `evidencia/003` y `evidencia/004`, son otro archivo y siguen intactas. Para regenerar la evidencia por celda hay que volver a ejecutar T090 en el entorno de la 003, que requiere autorización.

## INC-007-03 · Informes Playwright de la 001 sobrescritos al verificar la protección

- **Fecha:** 2026-12-08.
- **Causa.** Al verificar que la configuración Playwright de la 001 ya no recoge pruebas de la 007, se ejecutó `playwright test --list` con esa configuración. Sus reporteros json, html y junit escriben aunque solo se listen pruebas.

| Archivo en `evidencia/001/` | Contenido original (huella SHA-256 tomada antes) | Contenido actual |
| --- | --- | --- |
| `playwright.json` | **Perdido.** 2026-11-25 21:29, 51 051 bytes, `D1086889431A9565DDF71306457901AFD6F41000BFA94C82219956C02DEB35A6` | Listado de pruebas del 2026-12-08, sin ejecución |
| `playwright-junit.xml` | **Perdido.** 2026-11-25 21:29, 14 855 bytes, `664701DA257D931136B1961D90174B2BEB680AB1AACDA61C4B3AC8A64FAEF71B` | Listado del 2026-12-08 |
| `playwright/index.html` | **Perdido.** 2026-11-25 21:29, `E6071A863AEE8998A60F11A9C3C7281B13BB8A567115146C410FD038CD9726A4` | Listado del 2026-12-08 |

La instantánea de huellas de los 5360 archivos de 001–006 confirma que no cambió nada más. En particular, `playwright-results` no se vació.

## Búsqueda de copias (solo lectura)

- **Por nombre:** se buscaron los nombres afectados en Descargas, Documentos, Escritorio, OneDrive y Temp del perfil. Solo aparecen JUnit de otras ejecuciones en subcarpetas, ninguno identificable como copia.
- **Por huella:** en Descargas, Documentos, Escritorio y Temp no hay ningún archivo con las huellas de INC-007-03 (442 candidatos revisados).
- **Matriz de la 003:** no hay ningún otro `matriz-pr04.json`.
- **Git:** no hay historial, porque los archivos están ignorados.
- **Papelera:** nada relacionado.
- **Historial de archivos de Windows:** no está configurado.
- **Instantáneas de volumen:** `vssadmin` requiere privilegios de administrador. No se elevaron privilegios, así que no se comprobó si existen.

No se afirma ninguna recuperación.

## Protección aplicada (verificada)

En contexto 007 (`WASIMAKI_ESPECIFICACION=007`, o rutas `asistente-ia` en la orden):
- **Jest** (`jest.config.mjs`):
  - el destino por omisión es `evidencia/007`;
  - rechaza cualquier destino dentro de `evidencia/001`–`006`;
  - rechaza la integración sin filtro `asistente-ia`.
- **Vitest** (`vitest.config.ts`): el destino por omisión es `evidencia/007` y rechaza un `--outputFile.junit` dentro de 001–006.
- **Playwright 007:** el JUnit debe quedar dentro de `evidencia/007`.
- **Playwright 001** (`playwright.config.ts`): ignora `**/asistente-ia/**`.

Sin contexto 007, Jest y Vitest conservan la ruta histórica, y los ejecutores de 001–006 no cambian.

Verificación: `tecnologia/.local/evidencia/007/aislamiento-evidencias.txt`, con 11 casos que se cumplen. La evidencia de 001–006 queda idéntica antes y después, en contenido y fecha. Las dos líneas «NO CUMPLE» iniciales de ese archivo son un artefacto del ajuste de línea de PowerShell; la comprobación repetida, añadida al final del archivo, las confirma.

**Reglas para T038–T043:**
- nunca vaciar `EVIDENCIA_JEST`;
- no lanzar los ejecutores de 001–006 (ni siquiera con `--list`) sin redirigir sus reporteros;
- respaldar y tomar huellas antes de cualquier verificación que pueda escribir evidencia.

## Ampliación del 2026-12-08: descubrimiento y evidencia propia de la 007

Origen: revisión del PO tras INC-007-03. La protección debe cubrir también las ejecuciones de descubrimiento, como `--list`, y cualquier configuración que genere reportes aunque no ejecute pruebas.

- **Ejecutores Playwright 001, 002 y 003** (`playwright.config.ts`, `playwright.002.config.ts` y `playwright.003.config.ts`):
  - en el contexto 007 se niegan a cargar, también con `--list`, antes de crear cualquier reportero;
  - fuera de ese contexto, su comportamiento no cambia.
- **Playwright 007** (`playwright.007.config.ts`):
  - `--list` usa solo el reportero de consola y no escribe archivos;
  - una ejecución exige `PLAYWRIGHT_JUNIT_OUTPUT_FILE` explícito, dentro de `evidencia/007` y todavía inexistente. Ya no hay un destino por omisión; antes era `us1-playwright.xml`, evidencia aprobada de US1.
- **Jest y Vitest:** sin cambios respecto de la protección anterior. Las suites de unidad, contrato y arquitectura solo escriben en carpetas temporales. Las únicas suites con rutas de evidencia fijas son de integración:
  - `solicitudes-cotizaciones/seguridad-end-to-end` escribe en `003/t090/matriz-pr04.json`;
  - `contratacion/latencia-sc407` escribe en `004/sc407-latencia.json`.

  En el contexto 007 no pueden ejecutarse, porque la integración exige el filtro `asistente-ia`. El procedimiento de T040 las excluye.

Verificación en `tecnologia/.local/evidencia/007/aislamiento-descubrimiento.txt`:
- 9 rechazos en el contexto 007 que se cumplen;
- 3 cargas normales fuera de él, que siguen listando 819, 279 y 414 pruebas;
- 5 casos de `playwright.007.config.ts` que se cumplen.

La evidencia de 001–007 quedó idéntica antes y después, en contenido y fecha. Línea base de huellas de 001–006 tras esta verificación: `tecnologia/.local/evidencia/007/huellas-001-006-2026-12-08.txt`, con 5362 archivos.

Desde las 09:44 del 2026-12-08, cuando se escribieron los avisos de incidente, no se modificó ningún archivo de 001–006.

## INC-007-04 · Mediciones por proyecto de US2 reescritas por la suite e2e completa de la 007 (2026-12-13)

Origen: regresión de la 007 con simuladores (162 pruebas, Playwright 007, PostgreSQL desechable, sin Gemini) ejecutada para validar la corrección P0/P1 de la 002 (rama `fix/002-filtros-catalogo-especialidades`).

- **Qué se reescribió:** los 9 archivos `tecnologia/.local/evidencia/007/us2-mediciones/<proyecto>.json`. `degradacion.spec.ts` los escribe en una ruta fija en su `afterAll`. La protección del JUnit explícito no cubre esa ruta.
- **Detección:** comparación de huellas SHA-256 de toda la evidencia (6458 archivos) antes y después de las pruebas. Fueron los únicos archivos cambiados; ninguno de 001–006 cambió.
- **Copias:** no existe copia del contenido anterior. Sus huellas, y las nuevas, quedan en `tecnologia/.local/evidencia/002-correccion-filtros-20261213/inc-007-04-huellas-us2-mediciones.csv`. No se puede afirmar si el contenido anterior era aún el de la suite del 2026-12-08 o el de una ejecución posterior.
- **Impacto:** los resultados agregados de T025/PR08 (mínimo y máximo por caso de los 9 proyectos del 2026-12-08) siguen transcritos en `tecnologia/.local/evidencia/007/us2-pr08.md`, que ya describía la carpeta como «la última ejecución». Se pierde el detalle crudo por proyecto de aquella ejecución. Las mediciones nuevas también se copiaron en `tecnologia/.local/evidencia/007/correccion-002-filtros-20261213/us2-mediciones-20261213/`.
- **Otros efectos de la misma ejecución:**
  - `evidencia/007/navegadores` se respaldó antes de ejecutar y su `error-context.md` se restauró, con la huella verificada;
  - el archivo regenerado se conserva aparte, en `evidencia/007/correccion-002-filtros-20261213/generado-en-ejecucion/`.
- **Medida propuesta inicialmente:** que `degradacion.spec.ts` derivara la carpeta de mediciones del JUnit explícito de cada ejecución, respaldando `us2-mediciones` hasta entonces.
- **Corrección aplicada (2026-12-13, autorizada por el PO; pendiente de commit):**
  - `degradacion.spec.ts` usa ahora `tecnologia/frontend/test/soporte/asistente-ia/mediciones.ts`. Cada ejecución escribe en `<junit>-us2-mediciones/`, una carpeta hermana del JUnit explícito, que ya es nuevo y está dentro de `evidencia/007`, nunca en `evidencia/007/us2-mediciones`.
  - Cada archivo se crea con `wx`: si existe, la ejecución falla en lugar de sobrescribirlo.
  - El nombre del proyecto se valida (`<navegador>-<ancho>`).
  - La carpeta compartida `us2-mediciones` deja de escribirse y conserva su contenido actual.
- **Verificación aislada:** `tecnologia/frontend/test/unit/asistente-ia/mediciones-007.test.ts`, 6 de 6, en un directorio temporal propio, sin tocar la evidencia real (`002-correccion-filtros-20261213/vitest/15-inc-007-04-mediciones.xml`). Comprueba:
  - que la carpeta se deriva del JUnit y no es la compartida;
  - que dos ejecuciones no se pisan;
  - que no se sobrescribe un archivo existente;
  - que la carpeta compartida queda intacta;
  - el rechazo sin JUnit, fuera de la evidencia o con un nombre de proyecto inválido.
- **ESLint y `tsc`:** aprobados. La suite e2e completa de la 007 no se volvió a ejecutar para esta medida.
- **Búsqueda de copias legítimas del contenido anterior (2026-12-13):** sin resultados.
  - Se buscó en `Downloads` (incluidos el repositorio, `.local` y las copias de *worktree*), `AppData\Local\Temp`, OneDrive, Documentos y Escritorio.
  - Solo aparecen la carpeta reescrita y la copia de las mediciones nuevas.
  - `.local` no está versionado, así que Git no guarda copias. No se consultaron instantáneas de volumen: requieren permisos de administrador.
  - **No se reconstruyó ni se inventó el contenido perdido.** El incidente sigue abierto en cuanto a la pérdida del detalle crudo.
