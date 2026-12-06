# Inventario de bases temporales y plan de limpieza (T067)

> **Estado al 5 de diciembre de 2026.** El PO autorizó eliminar los grupos B, C y D (45 bases) y conservar el grupo A (37). El registro de la limpieza muestra **45 eliminadas, cero fallos, 471,1 MiB liberados y 37 conservadas con el mismo OID**. El inventario y el informe de diferencias se conservan en `tecnologia/.local/evidencia/006/t067/`. T067 se cerró por D-609 y D-610. Los apartados 1 a 7 conservan el inventario y el procedimiento previos a la limpieza. [Acta de cierre](../../specs/006-notificaciones/evidencia/cierre-t067.md).

## 1. Resumen

| Dato | Valor |
|---|---|
| Servidor | contenedor `ayacucho-003-validacion-postgres-1` (PostgreSQL 18, puerto 54331), usuario `ayacucho_validacion_003` |
| Bases temporales `ayacucho_003_test_<32 hex>` | **82** (los documentos citaban 80; ver §3) |
| Espacio total | 861 999 662 bytes (≈ **822 MiB**) |
| Conexiones activas a ellas | **0** (al 5 de diciembre de 2026, 20:19 hora local) |
| Propietario | `ayacucho_validacion_003` (las 82) |
| Bases que **no** son temporales | `ayacucho_003_validacion` (la base de validación integrada, 33 MB, 2 conexiones: **no tocar**), `postgres`, `template0`, `template1` |

Listado completo (nombre, fecha, tamaño, tablas), fuera de Git: `tecnologia/.local/evidencia/006/t067/inventario-bases-temporales.csv`. Consulta usada: `pg_database` + `pg_database_size` + `pg_stat_activity` + `pg_stat_file('base/<oid>/PG_VERSION')` (fecha de creación aproximada del directorio de la base) + conteo de tablas de `information_schema` (conexión de solo lectura a cada base).

## 2. Distribución

| Fecha de creación (UTC) | Bases | Espacio | Origen probable |
|---|---:|---:|---|
| 26 nov 2026 | 7 | 66 MB | desarrollo inicial de la 003 |
| 27 nov 2026 | 30 | 292 MB | desarrollo y regresiones de la 003 |
| 2 dic 2026 | 18 | 184 MB | 004/005 |
| 3 dic 2026 | 25 | 260 MB | 006 y ciclo de cierre del MVP |
| 5 dic 2026 (tarde, hora local) | 2 | 21 MB | pruebas de T032 (ver §3) |

Contenido: **5 vacías** (0 tablas; una suite murió antes de migrar), 35 con 36 tablas, 3 con 37, 14 con 39 y 25 con 40 (el número crece con las funcionalidades 003 a 006, es decir, cada base es una copia migrada de su época). Ninguna se usa: 0 conexiones.

## 3. Dependencias y evidencias

- **Quién las crea.** `baseAislada003()` (`tecnologia/backend/test/soporte/solicitudes-cotizaciones/postgres.ts`) crea una base `ayacucho_003_test_<uuid>` por suite de integración; su `cerrar()` hace `DROP DATABASE IF EXISTS … WITH (FORCE)`. Solo quedan las de suites que **no llegaron a `cerrar()`** (interrumpidas, cortadas por tiempo o caídas del proceso). Se detectan con `patronBaseTemporal003 = /^ayacucho_003_test_[0-9a-f]{32}$/`.
- **Quién las usa.** Ninguna suite, script ni servicio cita un nombre concreto: cada ejecución genera un nombre nuevo. **Corrección del 5 de diciembre (verificación posterior):** la primera versión de este documento afirmaba que ningún documento citaba un nombre; era incorrecto. **37 de las 82 se citan por nombre en evidencia histórica de la 003** (T093: `inventario` de nombres y OID en `tecnologia/.local/evidencia/003/t093/corrida-1795812359227-d6e6c635/{inicio,fin}-003*.json` y `tras-aislamiento-003.json`; 34 en `tecnologia/.local/evidencia/003/demo-sprint2/GUIA-DEMO-SPRINT2-WASIMAKI.txt`; 1 en `specs/003-solicitudes-y-cotizaciones/implementation-status.md` línea 856). Son el registro de que el PO autorizó borrar solo lo nuevo y de que esas 37 «preexistentes» se conservaron. Borrarlas no rompe nada que se ejecute, pero deja ese registro describiendo bases que ya no existen. Por eso se tratan como grupo aparte (A, §6).
- **De qué dependen.** De nada más que del servidor. No tienen plantilla propia, réplicas ni respaldos. No contienen datos reales (solo ficticios de pruebas).
- **Qué depende de ellas.** Nada. No están enlazadas con `ayacucho_003_validacion`, con la API (3004), con Vite (5177), con Mailpit, Garage ni con los volúmenes `ayacucho-003-validacion_*`.
- **Las 2 de más.** Los documentos decían 80; hoy hay 82. Las dos más recientes (creadas el 5 de dic 2026, 19:47 y 19:51 hora local, con actividad de pruebas) coinciden con las ejecuciones de Jest de T032 en las que el proceso se cayó con el código 0xC0000409 antes de cerrar. Es una inferencia por fecha y hora, no una confirmación.
- **Riesgo de no limpiar.** Espacio en disco (≈ 822 MiB) y ruido al listar bases. Sin riesgo funcional.

## 4. Plan de limpieza (para autorización del PO)

**Alcance propuesto:** las 82 bases que cumplan el patrón y tengan 0 conexiones. **Excluidas siempre:** `ayacucho_003_validacion`, `postgres`, `template0`, `template1`, y cualquier base de 001/002 (otros servidores y puertos). No se tocan contenedores, volúmenes, buckets ni las copias de TLS (`*.bak`, `localhost.crt.expirado-bak`).

Procedimiento (cada paso se registra y se detiene ante cualquier discrepancia):

1. **Condiciones previas.** Ninguna suite de integración en curso (`Get-Process node`, `pg_stat_activity` sin conexiones a `ayacucho_003_test_*`). Contenedor `healthy`.
2. **Foto antes.** Repetir el inventario (conteo, tamaño, conexiones) y guardarlo en `evidencia/006/t067/antes.csv`. Confirmar con el PO el número (hoy 82) y que `ayacucho_003_validacion` está fuera de la lista.
3. **Respaldo opcional.** Estas bases no tienen valor; si el PO quiere, `pg_dump` de la más reciente de cada época (4 bases, ≈ 40 MB) a `.local/` antes de borrar. No es necesario para la limpieza.
4. **Lista cerrada.** Generar la lista de nombres con `datname ~ '^ayacucho_003_test_[0-9a-f]{32}$'` y 0 conexiones; revisar visualmente que no hay nombres ajenos al patrón.
5. **Borrado de una en una**, solo de esa lista y sin comodines: `DROP DATABASE "<nombre>"` (sin `FORCE`: si alguna tuviera una conexión, falla y se omite). Comandos desde `psql` conectado a `postgres`, nunca a `ayacucho_003_validacion`.
6. **Foto después.** Esperado: 0 bases `ayacucho_003_test_*`; `ayacucho_003_validacion` intacta (33 MB, 29 migraciones, mismo recuento de filas); API y Vite respondiendo; `wasimaki.ps1 estado` sin cambios.
7. **Cierre de T067.** Registrar el resultado antes/después en `implementation-status.md` y `tasks.md`. **T067 pide además** «recuentos antes y después de 001–005»: ese recuento es un paso aparte (las bases de 001 y 002 viven en otros servidores) y, si no se ejecuta, se declara como pendiente en lugar de darse por cumplido.

**Prevención (no se aplica sin autorización, es un cambio de pruebas):** que `baseAislada003()` o el `globalTeardown` de Jest borre las bases `ayacucho_003_test_*` huérfanas con más de un día y sin conexiones, y que los scripts de prueba se lancen con un tiempo máximo que no mate el proceso antes de `cerrar()`.

## 6. Verificación previa a la limpieza (5 de diciembre de 2026, solo lectura)

**Archivos conservados** (en `tecnologia/.local/evidencia/006/t067/`): `inventario-bases-temporales.csv` y su copia idéntica `inventario-bases-temporales.ORIGINAL-2026-12-05.csv` (SHA-256 `17D9A4138185DF7AA98DA4EDB419036C7A0DEFD242A052B18F65506746A72C43`); `lista-autorizada-propuesta.csv` (82 filas con grupo; SHA-256 `4F52527A233029C14C3D572D3EA13AD7EDBB33B47D18839769BE3362FA4B815F`).

| # | Comprobación | Resultado |
|---|---|---|
| 1 | CSV | 82 filas, 82 nombres únicos, 82 cumplen `^ayacucho_003_test_[0-9a-f]{32}$`; coincide exactamente con las bases vivas (diferencia 0) |
| 2 | Las dos más recientes | `…74c52fc0…` creada 01:47:32Z, 10 avisos escritos entre 01:47:39 y 01:47:41; `…82d21fbe…` creada 01:51:29Z, 0 avisos (murió al arrancar). `t032-final.log` empieza a las 01:47:18Z y su ejecución buena (17/17) termina a las 01:52:04Z; esas dos son los **dos intentos que se cayeron con 0xC0000409** antes de ese pase. La ejecución buena cerró y borró la suya. Se descartan como origen `t032.log` (01:45, 17/17) y el control negativo (01:46–01:47:01): no hay base suya viva. Correlación por hora y por contenido, no hay registro directo de nombre |
| 3 | Solo temporales de pruebas | Las 82 tienen un único propietario (`ayacucho_validacion_003`), ninguna es plantilla, todas aceptan conexiones, sin réplicas ni suscripciones. Ninguna es base de 001/002 (otros servidores) |
| 4 | Conexiones activas | **0** en las 82 (comprobado dos veces) |
| 5 | Uso por scripts, suites, servicios | Ningún script, suite, servicio, flujo de CI ni compose cita un nombre concreto (4 966 archivos buscados, sin `node_modules`). Solo el **patrón** aparece en código: `postgres.ts` crea y borra, `notificaciones.yml:120` solo **lista** residuales, `restauracion-solicitudes.ts` y `configuracion-003.ts` lo admiten como destino. Ningún servicio en ejecución (API 3004, Vite, Mailpit, Garage) se conecta a ellas |
| 5b | Citadas en evidencia | **37** (Grupo A, ver abajo) en evidencia histórica de la 003. Las otras 45 no se citan en ningún archivo |
| 6 | Exclusiones | `ayacucho_003_validacion`, `postgres`, `template0`, `template1` y toda base fuera del patrón: **no están** en la lista y el procedimiento las rechaza |

**Grupos** (lista exacta en `lista-autorizada-propuesta.csv`; los nombres completos son `ayacucho_003_test_` + el sufijo de 32 caracteres):

| Grupo | Bases | Espacio | Criterio |
|---|---:|---:|---|
| **A** | 37 | ≈ 358 MB | creadas el 26 y 27 de nov (7 + 30; 4 vacías); citadas por nombre y OID en la evidencia T093 de la 003 («preexistentes conservadas») |
| **B** | 18 | ≈ 184 MB | 2 de dic (004/005); no citadas |
| **C** | 25 | ≈ 260 MB | 3 de dic (006 y cierre del MVP; 1 vacía); no citadas |
| **D** | 2 | ≈ 21 MB | 5 de dic: restos de los intentos caídos de T032 |

Sufijos (Grupo D): `74c52fc0b91941479840a8e141438c8b`, `82d21fbee94d4cabbb4e784f70122da8`. Los de A, B y C están en el CSV y en el informe entregado al PO.

**Decisión pendiente específica sobre el Grupo A:** borrarlo implica que `inicio-003.json` y compañía listan bases inexistentes. Opciones: (a) borrar A también y añadir una nota fechada en `specs/003-…/implementation-status.md` y junto a la evidencia indicando que se retiraron por autorización del PO el día de la limpieza; (b) borrar solo B, C y D (45) y dejar A. Recomendación: (a), con la nota; no se edita la evidencia original de la 003.

## 7. Procedimiento previo a la eliminación autorizada

Sustituye al §4 donde difieran. Cada orden se ejecuta con el contenedor `ayacucho-003-validacion-postgres-1`, usuario `ayacucho_validacion_003`, **conectado a la base `postgres`** (nunca a la que se borra ni a `ayacucho_003_validacion`).

1. **Puerta de autorización:** solo si el PO escribe qué grupos (A, B, C, D) y el número exacto.
2. **Precondiciones, abortar si falla alguna:** contenedor `healthy`; no hay procesos Jest/Playwright en marcha; `select count(*) from pg_database where datname ~ '^ayacucho_003_test_[0-9a-f]{32}$'` = 82; 0 filas en `pg_stat_activity` para ese patrón; el SHA-256 de `lista-autorizada-propuesta.csv` coincide con el de arriba.
3. **Foto antes:** copiar el resultado a `t067/antes.csv`; guardar también el recuento de filas de `ayacucho_003_validacion` (tablas y `migrations` = 29).
4. **Lista cerrada:** se lee **solo** de `lista-autorizada-propuesta.csv`, filtrada por los grupos autorizados. Cada nombre se revalida con el patrón estricto y se comprueba que sigue existiendo y con 0 conexiones.
5. **Borrado individual, una orden por base, sin comodines ni bucles sobre `pg_database`:**
   `DROP DATABASE "ayacucho_003_test_<32 hex>";` — **sin `FORCE`**. Si falla (conexión activa u otro error), se detiene todo el proceso, no se reintenta con `FORCE` y se informa. Tras cada orden se verifica que esa base ya no está y se anota en `t067/borrado.log` (hora, nombre, resultado).
6. **Foto después:** 0 bases del patrón en los grupos autorizados (y las no autorizadas intactas, mismo nombre y OID); `ayacucho_003_validacion` con el mismo tamaño aproximado y recuentos; `wasimaki.ps1 estado` sin cambios; contenedores, volúmenes y TLS intactos.
7. **Informe y documentación:** resultado antes/después en `implementation-status.md` y `tasks.md`; si se borró el Grupo A, la nota de la opción (a). T067 se cierra solo si además se presenta el recuento de 001–005 que pide la tarea; si no, queda cerrada la parte de bases y se declara el resto.

## 9. Recuento antes y después de 001–005 (revisión y procedimiento propuesto; **no ejecutado**)

**Texto exacto de la tarea** (`tasks.md`, T067): «Evidencia final: resultados de cada suite, 9 proyectos de Playwright, **recuentos antes y después de 001–005** y verificación de que no quedan bases temporales. Cierre: carpeta `evidencia/` completa». El documento no define «recuento». Hay dos lecturas y cada una requiere cosas distintas:

| Lectura | Qué demostraría | Evidencia existente | Hueco |
|---|---|---|---|
| **R1. Recuento de pruebas** (suites y casos aprobados por módulo, antes y después de la 006) | La 006 no rompió 001–005 (FR-626: solo se ajustaron recuentos 28→29 migraciones y 71→74 operaciones) | Resultados por suite en `evidencia/006/regresion` y `desarrollo`; T055 cerrada (CI de `6995ca1` con 001–006 en verde; Playwright 003–005 108/108; Playwright 002 92 + 1); cifras de la línea de 003 (T093, 20.4): 001 contrato 126, integración 129; 002 contrato 76, integración 165, infraestructura 35; 004 y 005 en sus `final-*.txt` | No hay una tabla única «antes (cierre de cada módulo) / después (hoy)». Se puede armar leyendo los informes ya existentes, sin reconstruir cifras |
| **R2. Recuento de datos** (filas por tabla, bases y objetos, antes y después de ejecutar las validaciones) | Las validaciones no alteran los datos existentes | T093 (003) guardó inventarios de **bases (nombre y OID) y buckets** antes y después para los perfiles 001, 002 y 003 (`inicio-/fin-*.json`, `reconciliacion.json`); **no** guardó filas por tabla. En 001, 002, 004 y 005 no hay inventarios de filas. Hoy solo existe la foto de `ayacucho_003_validacion` del 5 de diciembre (`validacion-recuentos-antes/despues.txt`, 40 tablas, 34 655 filas), tomada para la limpieza, no para una validación | No existe línea base histórica de filas por tabla de 001–005. **No se reconstruye**: solo puede medirse hacia adelante, desde una foto tomada ahora |

Observación: en `inicio-002.json`/`fin-002.json` el servidor de 002 pasa de 16 a 17 bases; la conciliación de T093 lo trata; no se reinterpreta aquí.

**Dónde viven los datos de 001–005:** 004, 005 y 006 comparten con 003 la base integrada `ayacucho_003_validacion` (29 migraciones, 40 tablas); 001 y 002 tienen sus propios servidores y volúmenes (puertos 54329 y 54330), hoy con los contenedores **detenidos**. Arrancarlos cambia el estado de la infraestructura, por eso requiere autorización.

### Procedimiento propuesto (no se ejecuta sin la decisión del PO)

**Regla de seguridad:** solo se ejecutan validaciones en recursos aislados (bases `ayacucho_003_test_*` nuevas que cada suite crea y borra, y el ejecutor efímero de 002) o de solo lectura. **No se ejecutan** E2E de navegador contra `ayacucho_003_validacion`, porque crean cuentas y solicitudes ficticias y cambiarían sus recuentos. Ninguna eliminación manual; los residuos que aparezcan se **informan, no se borran**. Nunca dos suites pesadas a la vez en la misma infraestructura.

| Paso | Acción | Salida |
|---|---|---|
| 0 | Decisión del PO: lectura R1, R2 o ambas; autorización de arrancar (`docker start`) los contenedores de 001 y 002 existentes solo para leer; ventana de ejecución | `decision-po.md` (texto del PO) |
| 1 | **Foto antes, solo lectura:** para cada servidor (003/54331, 002/54330, 001/54329): bases con OID y tamaño; en cada base de aplicación, filas por tabla (misma consulta de `validacion-recuentos-antes.txt`), migraciones; buckets de Garage (claves, tamaños, ETag) con el inventario de T093 (`inventario.mjs`); Mailpit: número de mensajes; temporales `ayacucho_003_test_*`: lista con OID (esperado: las 37 del grupo A) | `recuento/antes-<modulo>.json` + SHA-256 |
| 2 | **Ejecutar validaciones de 001–005** por sus propios scripts y con `--listTests` verificado antes (como T093): 001 contrato e integración; 002 contrato, integración e infraestructura (ejecutor efímero); 003, 004 y 005 contrato e integración con bases aisladas; arquitectura; Playwright 003–005 solo si el PO acepta que use un entorno efímero (ver más abajo). Una suite por vez, resultados JUnit por módulo | `recuento/resultados-<modulo>.xml`, tabla de casos aprobados por módulo (R1) |
| 3 | **Foto después**, con las mismas consultas | `recuento/despues-<modulo>.json` + SHA-256 |
| 4 | **Informe de diferencias** por módulo: bases, objetos y filas por tabla (esperado **0 diferencias** en los servidores persistentes), temporales nuevas (esperado **0**; las 37 intactas), resultados R1 contra los del cierre de cada módulo. Cualquier diferencia se explica con su causa o queda como hallazgo; no se ajusta nada para que cuadre | `recuento/informe-diferencias.md` |
| 5 | Aplicar la decisión D-609 sobre el grupo A y registrar la decisión del PO en `excepciones.md`, `tasks.md` y `implementation-status.md` | T067 solo se marca `[x]` si el PO acepta D-609 y D-610 queda resuelta con evidencia |

**Límites que conviene aceptar o resolver antes:**
- *Playwright contra la base integrada:* las pruebas de 003–006 escriben datos ficticios en `ayacucho_003_validacion` (por eso crece: 3 342 avisos, 6 970 sesiones…). Para respetar «sin alterar datos existentes» hay dos caminos: (a) no ejecutarlas y usar como evidencia de Playwright la ya registrada (T055, T053, 9 proyectos), o (b) ejecutarlas y presentar la diferencia como **adiciones ficticias** esperadas, sin modificaciones ni borrados de filas anteriores. Recomendación: (a) para esta tarea.
- *Contenedores de 001 y 002:* leer su estado exige arrancarlos; no se hace sin autorización. Alternativa: declarar R2 solo para el servidor 003 y R1 para todos.
- *Cuánto cuesta:* varias horas de ejecución y reintentos probables por los cierres 0xC0000409 de Windows (ya documentados). No se rebaja ningún criterio.

**Lo que ya se puede entregar sin ejecutar nada nuevo:** tabla R1 compuesta a partir de los informes existentes (cada cifra con su archivo y fecha) y la foto del 5 de diciembre de 2026 como línea base de R2 para `ayacucho_003_validacion`. Ambas se rotularían como lo que son, no como el recuento «antes y después» de 001–005.

## 8. Decisiones del Product Owner

**Decidido por el PO (5 de diciembre de 2026):**
1. Borrar B, C y D (45; hecho) y **conservar A (37)**: **D-609 aprobada**, excepción aceptada al requisito literal de no dejar bases temporales. Condiciones: no eliminarlas, no modificarlas, conservar sus OID y mantener su inventario (`lista-autorizada-propuesta.csv`, SHA-256 `4F52527A…815F`).
2. Recuento = **R1** (casos aprobados por módulo): ver `13-matriz-recuento-r1-t067.md`. **R2 queda documentado como no reconstruible** retrospectivamente (sin línea base de filas por tabla); no se inventa.
3. La auditoría se ciñe a la evidencia histórica. El PO dispuso conservar el Grupo A, abstenerse de más eliminaciones, mantener detenidos los contenedores de 001 y 002 y evitar nuevas ejecuciones de Playwright y de contrato para T067.

**Estado de T067: cerrada por excepción.** D-609 aprueba conservar las 37 bases y D-610 acepta la matriz R1 con reservas. R2 carece de línea base histórica. [Matriz R1](13-matriz-recuento-r1-t067.md) · [Acta de cierre](../../specs/006-notificaciones/evidencia/cierre-t067.md).

---

[Requisitos previos al despliegue](10-requisitos-previos-al-despliegue.md) · [Estado de la 006](../../specs/006-notificaciones/implementation-status.md) · [Índice del proyecto](../../README.md)
