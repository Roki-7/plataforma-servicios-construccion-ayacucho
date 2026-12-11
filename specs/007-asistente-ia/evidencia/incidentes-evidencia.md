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
