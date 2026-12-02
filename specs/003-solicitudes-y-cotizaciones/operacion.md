# Procedimiento operativo de la funcionalidad 003

Aplica a los archivos de solicitudes (fotografías) y a los datos de Solicitudes y cotizaciones. **La 003 no se usa con datos reales** hasta que OP-301 a OP-304 estén aprobados con evidencia (OP-307; ver el estado vigente en `implementation-status.md`). Todos los ejemplos usan la instancia de validación y datos ficticios.

**Responsable operativo.** La persona que designe el Product Owner. Hasta que la designe, la ejecución queda a cargo del Product Owner.

## 1. Los tres plazos que no deben confundirse

| Plazo | Valor | Qué es | Qué NO es |
|---|---|---|---|
| **Caducidad lógica** | 24 horas desde la carga (aprobado, FR-320) | Vigencia máxima de un archivo cargado y no confirmado. Pasada, el archivo es inaccesible, no cuenta para el cupo y no puede confirmarse. Es inmediata y no depende de ningún proceso. | No es el momento del borrado físico. |
| **Intervalo del proceso** | 300 s (`SOLICITUDES_LIMPIEZA_INTERVALO_SEGUNDOS`, mínimo 60) | Cada cuánto el monolito reclama y procesa las entradas de limpieza vencidas. Determina cuándo desaparece físicamente un objeto ya inaccesible. | No es un plazo de retención. |
| **Umbral del control** | 900 s (`SOLICITUDES_UMBRAL_PENDIENTE_SEGUNDOS`, al menos tres intervalos) | Retraso máximo tolerado entre el vencimiento de una entrada de limpieza y su procesamiento. Lo vigila `verificar`. | No es un plazo de caducidad ni de retención. |

**No hay borrado físico automático a las 24 horas.** La caducidad garantiza inaccesibilidad; el borrado físico ocurre cuando el proceso periódico se ejecuta.

**Riesgo residual (P2): retención física temporal.** Si el monolito está detenido, los objetos vencidos permanecen en el almacenamiento hasta que el proceso se reanude. Los objetos son inaccesibles desde la API (no hay enlaces públicos ni firmados), pero siguen existiendo físicamente. Es una decisión de riesgo para el Product Owner.

## 2. Proceso periódico y comandos

El proceso periódico de limpieza arranca con el monolito de la 003 y escribe solo conteos agregados. Los comandos manuales se ejecutan desde `tecnologia/backend` con Node 24.15.0. En PowerShell, ejecute `npm run` mediante `cmd /c` para que los argumentos lleguen al comando (ver `guia-ci.md`).

| Comando | Qué hace | Cuándo |
|---|---|---|
| `npm run solicitudes:limpiar:003` | Una pasada de la limpieza física: procesa las entradas vencidas, es idempotente y segura con varias instancias. Nunca borra objetos sin fila: solo los informa. | A demanda, por ejemplo tras una interrupción del monolito. |
| `npm run solicitudes:verificar:003` | Control de solo lectura: fechas de purga vencidas, inventario de objetos y contadores. Informa los cuatro hallazgos con sus umbrales. Código de salida **2** si hay algún hallazgo y **1** si no pudo ejecutarse. | **Cada día laborable, antes de cada respaldo y antes de cada despliegue.** |
| `npm run solicitudes:respaldar:003 -- --confirmo ayacucho_003_validacion` | Respaldo coherente (sección 3). | Antes de cada despliegue y con la periodicidad que acuerde el Product Owner. |
| `npm run solicitudes:restaurar:003 -- …` | Restauración en destinos nuevos (sección 4). | Solo ante una pérdida o en un ensayo. |

Los comandos imprimen solo conteos y códigos: nunca claves de objetos, identificadores de solicitud ni credenciales.

## 3. Respaldo (OP-301 y OP-304)

Variables obligatorias, fuera de Git:
- `RESPALDO_CLAVE`: 32 bytes aleatorios en base64 (cifrado AES-256-GCM y firma del manifiesto derivados de ella).
- `RESPALDO_DIRECTORIO`: ruta absoluta **fuera del repositorio**, con permisos del sistema que limiten el acceso a quien opera los respaldos. Los archivos se crean con modo `0600`; en Windows ese modo no se aplica, por lo que los permisos del directorio son responsabilidad de quien opera.

Qué hace: abre una instantánea con un bloqueo compartido de `solicitudes_archivos` y `solicitudes_objetos_pendientes` (pausa las escrituras de archivos y la limpieza de todas las réplicas y espera a que terminen las operaciones en curso; si el drenaje no se confirma en 15 s, aborta con `DRENAJE_NO_CONFIRMADO`), vuelca la base **completa** con esa instantánea, copia los objetos de los archivos `PREPARADO` y `CONFIRMADO` verificando tamaño y SHA-256, y solo declara el manifiesto `COMPLETO` si ambos lados coinciden. Las lecturas no se bloquean. Un fallo en cualquier etapa deja un manifiesto `INCOMPLETO` con su causa, libera el bloqueo y **no es restaurable**.

Protección: el volcado, cada objeto y el manifiesto se guardan cifrados; el identificador del respaldo y el nombre del artefacto son datos autenticados, así que un artefacto de otro respaldo no se descifra. El manifiesto está firmado. La clave de PostgreSQL viaja por el entorno del proceso, nunca por argumentos.

**Permisos.** Los artefactos se crean con modo `0600` en un directorio `0700` (en Windows ese modo no se aplica: proteja el directorio con permisos del sistema). El cifrado y la firma usan subclaves **distintas** derivadas de `RESPALDO_CLAVE`, pero en esta versión **no existen credenciales separadas para leer y para restaurar**: quien tenga la clave y el directorio puede hacer ambas cosas. La separación es **operativa**: restaurar exige además permiso para crear bases en PostgreSQL y escribir en el almacenamiento de destino, y los comandos piden la confirmación del nombre exacto. Guarde la clave y los respaldos en sitios distintos y con responsables distintos (riesgo R14).

**Contenedor.** Los comandos ejecutan `pg_dump` y `psql` con `docker exec` dentro del contenedor `ayacucho-003-validacion-postgres-1` (el de la instancia de validación). En otro despliegue hay que ajustar ese nombre en `scripts/solicitudes-respaldar-003.ts` y `scripts/solicitudes-restaurar-003.ts`.

Después de cada respaldo, guarde la salida del comando (identificador, conteos) y compruebe que dice `COMPLETO`.

## 4. Restauración (OP-302 y OP-303)

La restauración **nunca sobrescribe**: crea una base nueva (`ayacucho_003_restauracion_<sufijo>`) y usa un bucket nuevo o un prefijo nuevo (`pruebas/<uuid>/solicitudes/`). Requiere `--confirmo <nombre exacto de la base de destino>`.

Antes de empezar:
1. **Detenga el tráfico y la limpieza.** Detenga o aísle todas las réplicas del monolito antiguo y el proceso periódico de limpieza. La puerta de restauración protege el **arranque** de nuevas instancias; no detiene una API que ya esté funcionando.
2. Compruebe que el respaldo es `COMPLETO`.

Redis: la caché de lectura de la oferta pública (002) se indexa por revisión, así que la restauración fija un **espacio Redis nuevo** (`ayacucho:003:restaurada-…`) en la puerta y el arranque lo impone a todas las réplicas; el espacio del origen no se reutiliza.

Qué hace, en orden: verifica el manifiesto, el volcado y **todos** los objetos antes de tocar ningún destino; rechaza versiones distintas de PostgreSQL o de las migraciones, un prefijo con objetos y una base existente; crea la base; crea la puerta de restauración `CERRADO`; restaura el volcado; reconcilia; copia los objetos; coteja cada referencia con su objeto, tamaño y SHA-256; y solo entonces abre la puerta.

Conciliación: una fila sin objeto **no se publica** (la restauración falla y la puerta queda cerrada); un objeto sin fila queda en **cuarentena** (nadie lo referencia, así que la API no lo sirve, y se informa su cantidad); los `PREPARANDO` inconclusos se descartan junto con su preparación pendiente; las purgas y las preparaciones de los demás archivos se conservan.

Si la restauración se interrumpe, la base no arranca (el monolito rechaza una base `ayacucho_003_restauracion_*` cuya puerta no esté `ABIERTO`). No se reanuda sobre el mismo destino: elimine el destino fallido (solo si es suyo) y repita con otro.

Después: arranque la aplicación sobre la base restaurada, ejecute `solicitudes:verificar:003` y compruebe con una cuenta de prueba que el dueño recupera sus fotografías y que un ajeno recibe 404.

## 5. Límites y cosas que NO se hacen

- No se usa la 003 con datos reales mientras OP-307 esté pendiente.
- El respaldo y la restauración de **portafolio** de la 002 son independientes y no cambian.
- No se purgan objetos sin fila de forma automática: exige una orden explícita del responsable.
- Este procedimiento no cubre la entrega de avisos (006) ni la contratación (004).
