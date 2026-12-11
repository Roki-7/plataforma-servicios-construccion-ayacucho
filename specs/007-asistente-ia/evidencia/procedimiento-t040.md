# Procedimiento de arranque aislado para T040 (y T033, opción B)

**Estado:** preparado el 2026-12-08 y **no ejecutado**. No se inició, modificó ni detuvo ningún servicio de 001–006. Hace falta la **autorización expresa del PO** para cada fase que arranque contenedores.

**Alcance:**
- **T040:** regresiones dirigidas de 001–006 y composición 006 con la 007 ausente o degradada.
- **T033:** regresión de contratación de la 004 con el flujo real de aceptación y **ambos** adaptadores simulados (CA-IA-19, SC-706).

## 0. Ejecución preparada

Script: `tecnologia/scripts/regresion-t040.ps1 -Fase A|B|C -Autorizado`. Sin `-Autorizado` se niega a ejecutarse. Por cada fase:

1. **Comprobaciones previas:**
   - puertos libres y contenedores existentes;
   - que el proyecto `regresion-001-fase2` esté detenido (fase C);
   - huellas de 001–006 comparadas con la línea base;
   - respaldo del primer nivel de `001`, `003/t090` y `004`.
2. **Arranque:** `docker start` solo de los contenedores existentes de la fase (`postgres`, `redis`, `correo` y `objetos`), sin Compose `up`, `--build`, recreación ni `down -v`.
3. **Pruebas:** las suites de §5, con `EVIDENCIA_JEST` nuevo por grupo en `evidencia/007/t040/fase-<X>-<fecha>/` y las suites con rutas fijas excluidas. La suite de T033 (`integration/asistente-ia/contratacion-por-adaptador.spec.ts`) ya está escrita y supera tipos y lint. Se ejecuta en la fase A.
4. **Comprobaciones posteriores y cierre:**
   - recuento de bases temporales antes y después;
   - `docker stop` solo de lo que arrancó el script;
   - huellas antes y después. Si la evidencia histórica cambiara, se restaura desde el respaldo.

## 1. Corrección de puertos respecto del informe anterior

El puerto 3910 es la Garage de la **002**, no la de la 003. El entorno integrado que usan 003, 004, 005 y 006 tiene su propia Garage en **3911**. Las regresiones necesitan tres proyectos Compose:

| Proyecto | Para | PostgreSQL | Redis | Mailpit SMTP / panel | Garage | Proxy |
|---|---|---|---|---|---|---|
| `ayacucho-001-validacion` (`compose.yaml`) | 001 | 54329 | 63799 | 1025 / 8025 | 3900 | 8443 |
| `ayacucho-002-validacion` (`compose.yaml` + `compose.002.yaml`) | 002 | 54330 | 63800 | 1026 / 8026 | **3910** | 8444 |
| `ayacucho-003-validacion` (`compose.yaml` + `compose.003.yaml`) | 003, 004, 005, 006 y T033 | **54331** | 63801 | 1027 / 8027 | **3911** | 8447 |

El proxy (Caddy) **no** se arranca: las regresiones dirigidas son de backend. La 007 sigue usando su propio contenedor `wasimaki-007-aislado-*` (127.0.0.1:52747).

**Estado actual** (lectura con `docker ps -a` y `docker volume ls`, 2026-12-08):
- Los contenedores de los tres proyectos existen y están **detenidos**: 001 y 002 desde hace 2 a 4 días, 003 desde hace 18 h.
- Sus volúmenes existen: `ayacucho-00N-validacion_postgres-datos`, `_objetos-meta` y `_objetos-datos`.
- **Conflicto posible:** el proyecto detenido `ayacucho-regresion-001-fase2` declara los mismos puertos que la 001 (54329, 1025 y 3900). **No debe arrancarse.** Antes de la fase 3 hay que comprobar que esos puertos estén libres.

## 2. Bases, volúmenes y datos afectados

| Recurso | Efecto previsto | Garantía en el código |
|---|---|---|
| Bases `ayacucho_00N_validacion` | **Ninguno**: solo se usan como conexión administrativa | `exigirBase002` / `exigirBase003` rechazan cualquier otra instancia, base o usuario |
| Bases temporales `ayacucho_00N_test_<uuid>` | Cada suite crea la suya y la elimina con `DROP DATABASE … WITH (FORCE)` | `baseAislada*` usa nombres validados por patrón y un cierre idempotente |
| Garage (bucket de validación) | Objetos bajo `pruebas/<uuid>/…`, que se retiran al terminar | `retirarPrefijo003` solo admite prefijos `pruebas/<uuid>/solicitudes/` |
| Redis | Espacios de nombres de validación propios | Configuración dedicada por proyecto |
| Mailpit | Recibe correos ficticios; nada sale a internet | SMTP local de cada proyecto |
| Volúmenes Docker | Se reutilizan; **nunca** se ejecuta `down -v` ni se borran | Solo `up -d --wait` y `stop` |
| Evidencia 001–006 | **Ninguna escritura** (ver §4) | `EVIDENCIA_JEST` explícito y exclusión de suites con rutas fijas |

## 3. Comprobaciones previas (solo lectura, antes de cada fase)

1. **Autorización:** registrar qué fase autorizó el PO y la fecha.
2. **Puertos libres:** comprobar con `Get-NetTCPConnection -State Listen -LocalPort <puertos>` que ningún proceso escucha en los puertos de la fase.
3. **Inventario:** guardar `docker ps -a` y `docker volume ls` en `evidencia/007/t040/estado-inicial.txt`.
4. **Huellas y respaldo de evidencias:**
   - tomar las huellas SHA-256 de `evidencia/001`–`006` con el script de huellas de Node, que admite rutas largas;
   - compararlas con la línea base `evidencia/007/huellas-001-006-2026-12-08.txt`;
   - copiar a `evidencia/007/t040/respaldo-previo/` los archivos del primer nivel de `001/`, `003/t090/` y `004/`.
5. **Huella de las bases de validación** (de lectura, después de arrancar PostgreSQL y antes de las pruebas):
   - `SELECT count(*) FROM catalogo_clasificaciones` y las tablas principales de la especificación;
   - `SELECT datname FROM pg_database WHERE datname LIKE 'ayacucho_00N_test_%'` para registrar las bases temporales residuales previas.
6. **Configuración:** existen `tecnologia/.local/backend.env` (001), `.local/002/backend.env` + `compose.env` y `.local/003/backend.env` + `compose.env`. No se muestran ni se copian sus valores.
7. **Ejecución:** Node 24 de la cadena de herramientas y `NODE_OPTIONS=--experimental-vm-modules`.

## 4. Protección de evidencias durante T040

- **Sin contexto 007.** Se ejecuta **sin** `WASIMAKI_ESPECIFICACION=007`, porque se lanzan suites de 001–006. Sin esa variable, Jest no impone `evidencia/007`, así que cada orden fija **explícitamente** `EVIDENCIA_JEST=…\evidencia\007\t040\<grupo>`, una carpeta nueva para cada grupo. Nunca se vacía esa variable.
- **Suites excluidas,** porque escriben rutas fijas de evidencia histórica:
  - `solicitudes-cotizaciones/seguridad-end-to-end` (`003/t090/matriz-pr04.json`, ver INC-007-02);
  - `contratacion/latencia-sc407` (`004/sc407-latencia.json`).

  Se excluyen con `--testPathIgnorePatterns`.
- **Sin E2E de navegador de 001–006.** Sus ejecutores escriben en la evidencia de su especificación. Si el PO los pidiera, se usarían carpetas nuevas mediante `E2E_EVIDENCIA`, con autorización aparte.
- **Al terminar cada fase:** se repiten las huellas. Cualquier diferencia en 001–006 detiene el procedimiento; se restaura desde `respaldo-previo/` y se registra un incidente nuevo.

## 5. Ejecución por fases (un proyecto cada vez)

Todas las órdenes se lanzan desde `tecnologia/` y Jest desde `tecnologia/backend/`. Ejemplo de orden Jest, con `<grupo>` y `<patrón>` según cada fase:

```powershell
Remove-Item Env:WASIMAKI_ESPECIFICACION -ErrorAction SilentlyContinue
$env:NODE_OPTIONS = '--experimental-vm-modules'
$env:EVIDENCIA_JEST = "$PWD\..\.local\evidencia\007\t040\<grupo>"
node node_modules/jest/bin/jest.js --selectProjects integration --runInBand --testPathPatterns "<patrón>" --testPathIgnorePatterns "seguridad-end-to-end|latencia-sc407"
```

### Fase A: entorno integrado 003 (003, 004, 005, 006 y T033)

- **Arranque** (requiere autorización):

  ```powershell
  docker compose -p ayacucho-003-validacion --env-file .local/003/compose.env -f compose.yaml -f compose.003.yaml up -d --wait postgres redis correo objetos
  ```

  No usar `--build`, `--force-recreate`, `--profile web` ni `down`.
- **Pruebas:**

  | T040 | Grupo | Patrón |
  |---|---|---|
  | 003 elegibilidad | `003` | `solicitudes-cotizaciones/(ciclo-solicitudes\|ciclo-cotizaciones\|frontera-004\|arranque-completo-003)` |
  | 004 unicidad y aceptación | `004` | `contratacion/(elegir\|responder\|concurrencia\|carreras\|idempotencia-atomicidad\|arranque-completo-004)` |
  | 005 finalización atómica | `005` | `seguimiento/(cierre\|conformidad\|idempotencia-atomicidad\|arranque-completo-005)` |
  | 006 avisos desacoplados | `006` | `notificaciones/(atomicidad\|entrega\|bandeja\|arranque-completo-006)` |
  | 006 con la 007 ausente o degradada | `007-composicion` | `asistente-ia/arranque-composicion`. Usa el contenedor de la 007, además del contexto 006. |

- **T033, opción B:** la suite `integration/asistente-ia/contratacion-por-adaptador.spec.ts`. Aprobada 1/1 en la fase A del 2026-12-08.
  - Reutiliza `montar004`, cuya opción `crear` admite otra composición, sobre una base `ayacucho_003_test_*` con las migraciones de 003 a 007 y el prefijo propio de Garage.
  - Compone `oferta-007` con el **simulador A** y luego con el **simulador B**.
  - Con cada adaptador ejecuta el mismo recorrido real: solicitud, cotización, selección o aceptación y unicidad de la contratación.
  - Compara los resultados entre ambos adaptadores. Un `GET` vacío no se considera suficiente.
- **Cierre:**

  ```powershell
  docker compose -p ayacucho-003-validacion stop
  ```

  Los contenedores vuelven a «Exited», como estaban.

### Fase B: 002 (búsqueda y visibilidad)

- **Arranque** (requiere autorización):

  ```powershell
  docker compose -p ayacucho-002-validacion --env-file .local/002/compose.env -f compose.yaml -f compose.002.yaml up -d --wait postgres redis correo objetos
  ```

- **Pruebas:** grupo `002` con el patrón `prestadores-catalogo/(busqueda-publica|visibilidad-categorias|privacidad-publica|arranque-completo)`.
- **Cierre:**

  ```powershell
  docker compose -p ayacucho-002-validacion stop
  ```

### Fase C: 001 (sesión y perfiles)

- **Antes de arrancar:** comprobar que `ayacucho-regresion-001-fase2` sigue detenido y que 54329, 1025 y 3900 están libres.
- **Arranque** (requiere autorización):

  ```powershell
  docker compose -f compose.yaml up -d --wait postgres redis correo objetos
  ```

- **Pruebas:** grupo `001` con el patrón `usuarios-acceso/(registro|perfil|permisos|garantias-transversales)`. Además, las suites de contrato de 001 (`--selectProjects contract --testPathPatterns usuarios-acceso`), que no usan servicios.
- **Cierre:**

  ```powershell
  docker compose -f compose.yaml stop
  ```

## 6. Comprobaciones posteriores y cierre

1. Las bases temporales `ayacucho_00N_test_%` residuales coinciden con las de antes; no queda ninguna nueva.
2. Los recuentos de las bases de validación no cambian.
3. Las huellas de la evidencia 001–006 coinciden con la línea base.
4. `docker ps -a` final: los proyectos 001, 002 y 003 detenidos, como al inicio, y la 007 sin cambios.
5. Registro en `tecnologia/.local/evidencia/007/regresion-001-006.md`, con:
   - autorización, órdenes, resultados por suite y JUnit en `t040/<grupo>`;
   - suites excluidas y el motivo;
   - huellas antes y después;
   - estado final de los contenedores.
6. Solo con esa evidencia completa se valoran T040 y T033. T040 depende además de T037.

## 7. Qué debe autorizar el PO

- Fase A: arrancar y detener los servicios `postgres`, `redis`, `correo` y `objetos` del proyecto `ayacucho-003-validacion` (54331, 63801, 1027/8027 y 3911), con bases temporales y prefijos de prueba que se retiran al terminar.
- Fase B: lo mismo para `ayacucho-002-validacion` (54330, 63800, 1026/8026 y 3910).
- Fase C: lo mismo para `ayacucho-001-validacion` (54329, 63799, 1025/8025 y 3900).
- Escribir y ejecutar la suite de T033 (opción B) durante la fase A.

Se pueden autorizar las fases por separado.

## Ejecución (2026-12-08)

Las fases A, B y C se autorizaron por escrito y se ejecutaron en orden, sin problemas críticos. El resultado completo y las incidencias están en `tecnologia/.local/evidencia/007/regresion-001-006.md`.

Lecciones incorporadas al lanzador:
- `-Grupos` repite solo los grupos fallidos.
- `-PorArchivo` ejecuta un proceso de Jest por archivo. Evita el cierre abrupto 0xC0000409 de Node 24 en Windows al encadenar suites.
- La línea base se lee en UTF-8.
- Las bases temporales se registran por nombre para identificar residuos.
- El servidor desechable de la 007 debe crearse con `-c cluster_name=wasimaki007-aislado`, que exige `test/soporte/asistente-ia/entorno.ts`.
