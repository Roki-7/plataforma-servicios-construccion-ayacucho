# Matriz R1 de T067: casos de prueba aprobados por módulo, antes y después de integrar la 006

> **Estado al 5 de diciembre de 2026.** El Product Owner aceptó como R1 el recuento histórico de casos de prueba aprobados por módulo, con las reservas de §5. Las comparaciones reproducen los registros existentes del repositorio y de `tecnologia/.local/`.

**Convenciones.** «Antes» = ejecución anterior al primer trabajo de la 006 (la rama de la 006 parte de `a96118a`, con 001–005 fusionadas; los registros de la 006 empiezan el 3 de diciembre de 2026 a las 04:00). «Después» = ejecución con la 006 ya en el árbol. Las fechas son la **fecha y hora de modificación del archivo de registro** (hora local), no una marca interna de la prueba. Rutas relativas a `tecnologia/.local/`. Cifras: aprobadas / total (suites).

## 1. Matriz principal (Jest: contrato e integración)

| Módulo · tipo | Antes de integrar la 006 | Después de integrar la 006 | Diferencia | Observaciones |
|---|---|---|---|---|
| **001** · contrato | **126/126** (11 suites). `evidencia/004/t058-contract-001.txt`, 2 dic 18:17 | **126/126** (11). `t055-001-contrato.log`, 3 dic 21:02 | **0** | Misma selección, ambas pasadas verdes |
| **001** · integración | **129/129** (12). `evidencia/004/t058-integ-001.txt`, 2 dic 18:19 (misma cifra el 26 nov en `evidencia/003/fase2a/regresion/resumen-integracion.txt`) | **129/129** (12). `t055-001-integracion.log`, 3 dic 21:04 | **0** | Misma selección, ambas pasadas verdes |
| **002** · contrato | **76/76** (7). `evidencia/004/t072-contract-002.txt`, 2 dic 18:21 | **76/76** (7). `t055-002-contrato.log`, 3 dic 21:10 | **0** | Misma selección, ambas pasadas verdes |
| **002** · integración | **165/165** (17). `evidencia/004/t072-integ-002.txt`, 2 dic 18:24 (también `evidencia/003/cierre2/integracion-002.txt`, 2 dic 11:49) | **165/165** (17). `t055-002-integracion.log`, 3 dic 21:13 | **0** | Sin las suites `:infra`, igual que antes (D-608) |
| **002** · infraestructura (`:infra`) | 35/35 (4), RF39 9/9, Redis 5/5, restauración 20/20: solo en `specs/003-…/implementation-status.md` §20.4 (línea 878), 27 nov | **No hay ejecución posterior** | **No comparable** | No se reejecutó con la 006; no se presenta como comparación |
| **003** · integración | 831 pruebas, 26 suites; en la regresión de la 005: **823 aprobadas, 8 fallidas** en 4 suites ajustadas por cambios aditivos de la 005; tras ajustarlas pasan 3, 8, 18 y 9 (`evidencia/005/regresion-003.txt`, `regresion-003-corregidas.txt`, 2 dic 22:54–22:55). Cierre propio de la 003: 827 aprobadas + 3 `todo`, 26/26 (`specs/003-…/implementation-status.md`, línea 1066) | 831 pruebas, 26 suites: **830 aprobadas, 1 fallida** (503 por conexiones en `avisos-negocio`), que **pasa 27/27 ejecutada junto a `diferimientos-e1-e2`** (`evidencia/006/regresion/test-integration-003-avisos.log`, 3 dic 13:26; `aislada-003-avisos.log`, 13:41) | **Total 831 = 831**; ninguna pasada única es completamente verde antes ni después | Los fallos «antes» son aserciones ajustadas (cambios aditivos de la 005); el fallo «después» es saturación de conexiones. La 006 ajustó de forma aditiva columnas de `avisos_negocio` (`excepciones.md`). Cualquier lectura de «verde» exige las repeticiones aisladas |
| **003** · contrato | **95/95** (6 suites). `evidencia/004/final-contract-003.txt`, 2 dic 16:41 | Las 5 suites de contrato de 003 y su composición **pasan** dentro de la pasada **003–006: 141/141 en 9 suites** (`evidencia/006/regresion/node24-contract-003-006.log`, 3 dic 14:19) | **No separable por módulo** | El registro no imprime casos por suite; no se reparte el 141 |
| **004** · integración | 15 suites, 121 pruebas; regresión de la 005: **119 aprobadas, 2 fallidas** (migraciones de 004, ajustadas: `regresion-004-migraciones.txt` **21/21**) (`evidencia/005/regresion-004.txt`, 2 dic 22:47). Cierre propio: 120 aprobadas en 14 suites (`evidencia/004/final-integ-004.txt`, 2 dic 16:28; una suite quedó con fallo) | 15 suites, 121 pruebas: **120 aprobadas, 1 fallida** (ronda 17 de `concurrencia`, 503), que pasa aislada; `carreras` 28/28 aislada (`evidencia/006/regresion/test-integration-004-bis.log`, 3 dic 13:38) | **Total 121 = 121**; ninguna pasada única completamente verde | Mismo patrón: fallos por competencia de conexiones, con repetición aislada verde (`implementation-status.md` de la 006, §2) |
| **004** · contrato | **14/14** (1 suite, composición). `evidencia/004/final-contract-004.txt`, 2 dic 16:41 | La suite `contratacion/composicion-contratos` **pasa** en la pasada 003–006 (141/141, 9 suites) | **No separable por módulo** | Igual que arriba |
| **005** · integración | **81/81** (14). `evidencia/005/integracion-005-como-ci.txt`, 3 dic 01:02 | **81/81** (14). `evidencia/006/regresion/test-integration-005.log`, 3 dic 10:53 | **0** | La pasada «después» es de la mañana del 3 de dic, **anterior a los últimos cambios de la 006** (p. ej. columnas de `avisos_negocio` a las 13:xx). No hay una pasada local posterior; la posterior es la CI (ver §4) |
| **005** · contrato, unitarias y arquitectura | 57/57 en 5 suites (3 unitarias, composición de contrato y arquitectura de 005) (`evidencia/005/final-backend-unit-contrato-arq-005.txt`, 3 dic 00:13) | Las suites de 005 pasan dentro de las pasadas globales de la 006 (unitarias 775/775, 51 suites; arquitectura 37/37, 6 suites; contrato 003–006 141/141) | **No separable por módulo** | Las cifras globales incluyen a la 006 |

## 2. Cifras globales de contexto (no son una comparación por módulo)

| Grupo | Antes | Después | Nota |
|---|---|---|---|
| Unitarias del backend | 683/683 (42 suites) (`evidencia/004/final-unit.txt`, 2 dic 16:22) | 775/775 (51 suites) (`evidencia/006/regresion/node24-unit.log`, 3 dic 14:12) | Crece por las pruebas nuevas de la 006 (y las de 005 entre medias); no mide a 001–005 |
| Arquitectura | 22/22 (4 suites) (`evidencia/004/final-arch.txt`, 2 dic 16:24) | 37/37 (6 suites) (`arquitectura-final.log`, 3 dic 15:00; y el 5 dic en `evidencia/006/t032/`) | Idem |

## 3. Navegador (Playwright): **no comparable**

Las selecciones difieren entre «antes» y «después» (proyectos, anchos y especificaciones), por lo que **no se presentan como comparables**. Se listan solo como registro, y según la decisión del PO no se reejecutó nada.

| Registro | Resultado | Fuente |
|---|---|---|
| 003, matriz de regresión de UI (9 proyectos), 004-era | 123/126; 3 fallos de navegador (Firefox 360 gráfico nativo y WebKit 768 bajo carga) | `specs/004-…/implementation-status.md` |
| 004, matriz completa (9 proyectos) | 72/72 | idem |
| 005, matriz completa (9 proyectos) | 126/126 | `specs/005-…/implementation-status.md` |
| Regresión 003 y 004, Chromium 3 anchos (005-era, 3 dic 00:23) | 57/57 | `evidencia/005/final-e2e-regresion-003-004.txt` |
| Regresión 003 a 005, Chromium 3 anchos (006-era) | 108/108 (106 y 2 repetidas) | `specs/006-…/implementation-status.md` §2 |
| 002, Chromium 360/768/1366 (T055) | 92 pasadas + 1 repetida | `tasks.md` (T055), `.local/t055-pw-002-*.log` |

## 4. Integración continua (después de integrar la 006)

T055 registra GitHub Actions sobre `6995ca1` con **001, 002, 003, 004, 005 y 006 en verde**. El recuento por módulo de esos artefactos **no se conserva en el repositorio** (ya se declaró para la 001 en `docs/05-gestion/04-pruebas.md`, línea 121). Se cita como **evidencia de resultado verde**, no como recuento.

## 5. ¿Satisface R1 el criterio de recuento de T067?

**Parcialmente.**

- **Sí, con evidencia exacta:** 001 (contrato e integración) y 002 (contrato e integración): **idéntico antes y después, 0 diferencias**, misma selección, pasadas verdes.
- **Coincidencia de totales con reservas.** Integración de 003 (831), 004 (121) y 005 (81). En 003 y 004 las pasadas anteriores tuvieron fallos de aserciones tras cambios aditivos y las posteriores registraron 503 por conexiones. Las comprobaciones afectadas pasaron en repeticiones dirigidas. La pasada posterior de 005 precede a los últimos cambios de 006.
- **No:** contrato de 003, 004 y 005 y unitarias por módulo (solo agregados que incluyen a la 006); 002 `:infra` (sin reejecución); Playwright (selecciones distintas).

**D-610 (5 de diciembre de 2026).** El Product Owner aceptó esta matriz con las reservas anteriores para cerrar T067 por excepción. La auditoría cotejó los registros existentes de contrato e integración y los informes de navegador, sin volver a ejecutar esas pruebas. [Acta de cierre](../../specs/006-notificaciones/evidencia/cierre-t067.md).

## 6. R2 (recuento de filas por tabla): no reconstruible

No existe una línea base histórica de filas por tabla de 001–005 antes de ninguna validación. Los inventarios de T093 (003) guardan **bases (nombre y OID) y buckets**, no filas, y en 004 y 005 no hay inventarios de datos. Solo se dispone de la foto de `ayacucho_003_validacion` del 5 de diciembre de 2026 (40 tablas, 34 655 filas, 29 migraciones; `tecnologia/.local/evidencia/006/t067/validacion-recuentos-antes.txt` y `-despues.txt`), tomada **para la limpieza**, no para una validación, y que antes y después de esa limpieza es idéntica. **No se reconstruye ni se estima R2.**

## 7. Referencias verificadas

Los 29 archivos de registro citados existen en disco (comprobado el 5 de diciembre de 2026); cada cifra de las tablas se leyó en su archivo (líneas `Tests:` y `Test Suites:`). Archivos: `evidencia/004/` (`t058-*`, `t072-*`, `final-contract-003`, `final-contract-004`, `final-arch`, `final-unit`, `final-integ-004`), `evidencia/005/` (`integracion-005-como-ci`, `regresion-003`, `regresion-003-corregidas`, `regresion-004`, `regresion-004-migraciones`, `final-backend-unit-contrato-arq-005`, `final-e2e-regresion-003-004`), `evidencia/006/regresion/` (`test-integration-003-avisos`, `aislada-003-avisos`, `test-integration-004-bis`, `test-integration-005`, `node24-contract-003-006`, `node24-unit`, `arquitectura-final`) y `t055-001-*` y `t055-002-*` en `tecnologia/.local/`.

---

[Inventario de bases temporales (T067)](12-inventario-bases-temporales-t067.md) · [Estado de la 006](../../specs/006-notificaciones/implementation-status.md) · [Índice del proyecto](../../README.md)
