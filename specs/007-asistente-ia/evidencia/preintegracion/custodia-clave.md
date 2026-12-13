# T046 · Diseño de protección de la clave

**Fecha** · 2026-12-10 · **Estado** · VERIFICADO EN DISEÑO Y PRUEBAS SIMULADAS. No existe ninguna clave real. La facturación no se tocó.

Fuente: [Claves de Gemini API](https://aistudio.google.com/docs/api-key). Según esa página:

- Desde el 28 de mayo de 2026, AI Studio crea claves de autorización.
- La API rechaza las claves estándar sin restricción.
- Google recomienda no exponer la clave en el cliente ni en el control de versiones, y restringirla a Gemini API.

| Control | Cómo se cumple | Evidencia |
| --- | --- | --- |
| Solo en el servidor | El adaptador es Infraestructura del backend. El frontend no contiene el host del proveedor, la cabecera ni variables de clave. | Búsqueda de `generativelanguage`, `x-goog`, `GEMINI_API_KEY` y `GOOGLE_API_KEY` en `tecnologia/frontend/src` y `.env.example`: sin resultados. Arquitectura 007: 11/11. |
| Cabecera `x-goog-api-key` y host HTTPS fijo | La URL es la constante `urlInteracciones007`. Las cabeceras son exactamente `content-type` y `x-goog-api-key`. La clave nunca va en la URL ni en el cuerpo. | `gemini-interactions.spec.ts`: «envía un único POST…». |
| Redirecciones rechazadas | `redirect:'error'` en `fetch`. Una respuesta 3xx se trata como fallo. | Pruebas «redirección devuelta» y «fallo del transporte». La mutación `redirect-follow` se detecta. |
| Fuera de errores, logs, serialización e inspección | Campo privado `#clave`. `toJSON` e `inspect` personalizados. Los errores son fijos: no copian cuerpos, texto ni mensajes del transporte. | La prueba de custodia y `sinFugas` se aplican a todos los errores. La mutación `clave-en-error` hace fallar 16 pruebas. |
| Formato validado sin repetir la clave | Se exigen 20–256 caracteres ASCII imprimibles. El mensaje de error no incluye el valor. | Prueba «no expone la clave…». |
| Fuera de Git | `.env` y `.env.*` y `tecnologia/.local/` están en `.gitignore`. Las pruebas usan una clave ficticia marcada `NO-REAL`. | `.gitignore` líneas 8, 9 y 20. |
| Fuera de CI | `bloquear-proveedor-ci.sh` falla si hay variables `GEMINI*`, `GOOGLE_API*`, `GOOGLE_GENAI*` o `GOOGLE_APPLICATION_CREDENTIALS`, y bloquea los hosts del proveedor. El flujo no declara secretos. | `.github/workflows/asistente-ia.yml`. |
| Sin SDK | Se usa transporte nativo. Ninguna dependencia de proveedor. | Arquitectura: «ningún SDK de proveedor está instalado». |

## Pendiente para T051, con autorización

1. Crear en AI Studio una clave de autorización restringida a Gemini API, en el proyecto verificado en T044.
2. Inyectarla solo en el entorno del backend de validación, por ejemplo `GEMINI_API_KEY` en el gestor de secretos del despliegue, nunca en el repositorio.
3. La composición leerá la variable únicamente en modo real. Hoy `configurarAsistencia007('gemini')` lanza un error.
