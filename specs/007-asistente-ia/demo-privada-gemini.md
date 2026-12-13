# 007 · Demostración privada de la búsqueda asistida con Gemini

**Estado (2026-12-13):** implementada y validada en local **solo con simuladores**. No se ha hecho ninguna llamada real con esta conexión. Para activarla en
Azure hacen falta la autorización específica del PO para llamadas reales y los pasos de este documento.

**Qué NO cambia:**
- El dictamen de uso real sigue siendo **NO HABILITABLE**.
- D-705, D-706 y EXC-007-01 siguen como estaban.
- El modo público `gemini` sigue rechazado al arrancar.
- Sin `ASISTENCIA_IA_MODO=gemini-demo-privada`, la asistencia queda **deshabilitada** y la búsqueda manual funciona igual.

## 1. Qué es

Esta conexión lleva el adaptador `GeminiInteractions007`, el mismo de D-705, a la aplicación desplegada. Solo funciona para una **lista cerrada de
cuentas ficticias** con perfil cliente. Reutiliza el caso de uso y los controles de la 007:

| Control | Valor |
|---|---|
| Activación | Explícita: `ASISTENCIA_IA_MODO=gemini-demo-privada` en la composición `COMPOSICION=oferta-007`. Se niega a arrancar en CI. |
| Acceso | `ASISTENCIA_IA_CUENTAS_PERMITIDAS`: de 1 a 10 UUID de cuentas ficticias. Cualquier otra cuenta recibe un 503 `motivo: deshabilitada` y el panel muestra la búsqueda manual. No se reserva cuota ni se llama al proveedor para ella. |
| Privacidad | D-703: el texto con teléfonos, correos, direcciones, DNI o nombres se bloquea antes de admitir, sin envío. Petición con `store: false`. La salida pasa por un contrato estricto y solo se muestran nombres oficiales del catálogo. |
| Concurrencia y cuotas | Admisión duradera en PostgreSQL: 3/min y 15/día por cuenta, 10/min global y circuito compartido con pausa ante errores o 429. |
| Presupuesto | `ASISTENCIA_IA_MAX_INTENTOS` (1–150) limita el total de intentos de la demostración. La reserva es de 1 254 400 nanodólares por intento (D-704a), así que con 150 intentos el máximo teórico es de US$0,19. |
| Tiempos | 5 s de espera al proveedor dentro de un plazo de 7 s en el servidor, y 7,5 s en el navegador; después se ofrece la búsqueda manual. Un único envío por gesto, sin reintentos. |
| Clave | `GEMINI_API_KEY`, solo por entorno. Nunca aparece en errores, registros ni serializaciones; está cubierto por pruebas. |
| Modelo | `gemini-3.5-flash-lite` fijo, con salida de hasta 256 tokens y entrada de hasta 2 048. |

## 2. Requisitos previos

1. **Autorización específica del PO** para las llamadas reales. Tope inicial decidido el 2026-12-13: **10 intentos** (`ASISTENCIA_IA_MAX_INTENTOS=10`), con una reserva máxima de 12 544 000 nanodólares, unos US$0,0125. Hasta que el PO lo autorice, la fase C no se ejecuta.
2. **Sin facturación:** una clave de un proyecto de Google AI Studio **sin facturación** funciona en el nivel gratuito. En ese nivel, Google puede usar el contenido para mejorar sus productos, por eso **solo se usan datos y cuentas ficticias**, igual que en D-705.
3. **Una sola cuenta ficticia** con perfil cliente, registrada en WasiMaki con un correo de dominio reservado, por ejemplo `demo.cliente1@example.invalid`. Su UUID se obtiene en la VM con una consulta que **solo devuelve el identificador**, sin contraseñas, nombres ni correos:
   ```
   docker exec <contenedor-postgres> psql -U <usuario> -d <base> -tAc \
     "SELECT id FROM usuarios WHERE correo_canonico = lower('demo.cliente1@example.invalid')"
   ```
4. **Respaldo** previo de la base con `pg_dump -Fc` a un archivo fechado, y etiqueta de la imagen actual del backend y del frontend como `:anterior-AAAAMMDD` para poder revertir.

## 3. Activación en Azure por fases, sin modificar la aplicación que funciona

La versión actual **no se borra ni se sobrescribe**: los contenedores nuevos se crean con otro nombre y los anteriores solo se detienen. Nunca se usa
`docker compose down -v` ni se eliminan volúmenes.

### Fase A · Imágenes (sin efecto en producción)

1. En la VM, `git fetch` y *checkout* del commit de esta rama en una carpeta nueva, sin tocar la del despliegue actual.
2. Imagen del backend: `docker build -t wasimaki-backend:007-demo tecnologia/backend`. **La clave no interviene en la construcción.**
3. Imagen del frontend con `VITE_ASISTENCIA_007=true`. Es la única variable de la asistencia en el frontend; la clave nunca se pasa como `--build-arg`, `ARG` ni `VITE_*`.
4. Comprobación de que el frontend no contiene secretos (debe devolver 0):
   ```
   docker run --rm wasimaki-frontend:007-demo sh -c "grep -rEc 'AIza|GEMINI_API_KEY' /usr/share/nginx/html | grep -v ':0' | wc -l"
   ```
   Ajusta la ruta a la del servidor web de la imagen.

### Fase B · Panel visible con Gemini deshabilitado (sin llamadas)

1. Preparación aditiva de la base (migraciones de la 007 que falten y fila de control; no borra nada, y repetida no cambia nada):
   ```
   docker run --rm --env-file <entorno actual del backend> -e ASISTENCIA_IA_DEMOSTRACION=<uuid nuevo> \
     wasimaki-backend:007-demo node dist/src/composicion/preparar-demo-privada-007.js
   ```
2. Detén el backend y el frontend actuales, **sin eliminarlos**, y arranca los nuevos con otro nombre, la misma red y los mismos volúmenes. Añade `COMPOSICION=oferta-007` y **no** pongas `ASISTENCIA_IA_MODO`. El arranque debe escribir `asistencia deshabilitada`.
3. Comprueba el registro, el inicio de sesión, el catálogo y la contratación. El panel «Describa lo que necesita» aparece; al pedir una sugerencia indica que la asistencia no está disponible y los filtros siguen funcionando.
4. **Reversión:** detén los contenedores nuevos y vuelve a arrancar los anteriores con `docker start`.

### Fase C · Gemini privado (solo con la autorización del PO para llamadas reales)

1. Crea un archivo de entorno **solo en la VM**, fuera de cualquier repositorio, con propietario `root` y permisos `600`, por ejemplo `/opt/wasimaki/secretos/asistencia-007.env`:
   ```
   ASISTENCIA_IA_MODO=gemini-demo-privada
   ASISTENCIA_IA_DEMOSTRACION=<el mismo uuid de la fase B>
   ASISTENCIA_IA_CUENTAS_PERMITIDAS=<uuid de la cuenta ficticia>
   ASISTENCIA_IA_MAX_INTENTOS=10
   ASISTENCIA_IA_CALIBRACION=/config/asistencia/calibracion-007.json
   GEMINI_API_KEY=<clave>
   ```
   Escribe la clave con un editor en la propia VM: no la pegues en comandos (quedaría en el historial), en chats ni en Git.
2. Copia la calibración `tecnologia/.local/evidencia/007/calibracion-tokens/derivada-demo-privada-2026-12-13.json` (SHA-256 `0483361e…`, sin secretos; es la de D-705) a la VM y móntala en solo lectura en `/config/asistencia/calibracion-007.json`.
3. Recrea **solo el contenedor del backend** de la fase B, añadiendo `--env-file /opt/wasimaki/secretos/asistencia-007.env` y el montaje de la calibración. El frontend no cambia. El arranque debe escribir `asistencia gemini-demo-privada`; si falta una variable, el backend no arranca y el mensaje indica cuál, sin mostrar valores.
4. Comprobación, iniciando sesión con la cuenta ficticia permitida: describe el trabajo, pulsa «Sugerir clasificación», elige y pulsa «Aplicar a la búsqueda». Con otra cuenta, el panel indica que no está disponible. Los intentos consumidos se ven con:
   ```
   SELECT intentos, coste FROM catalogo_asistencia_demostraciones WHERE id = '<uuid>';
   ```
   Al llegar a 10 intentos, la aplicación responde que se alcanzó el límite y no envía nada más.

## 4. Desactivación

Recrea el backend sin el archivo de entorno de la fase C: la asistencia vuelve a quedar deshabilitada. Después borra ese archivo de la VM y revoca la
clave en Google AI Studio. La fila de la demostración y sus contadores caducan con la retención de la 007 (T054).
