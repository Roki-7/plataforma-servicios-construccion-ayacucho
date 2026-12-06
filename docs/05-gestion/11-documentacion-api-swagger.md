# Documentación interactiva de la API REST (Swagger UI)

> **Estado al 4 de diciembre de 2026.** Swagger UI muestra, en un solo enlace local, las **74 operaciones REST** implementadas en las funcionalidades 001 a 006. Es una herramienta de **desarrollo y demostración académica**: está apagada por omisión y no puede encenderse en producción. No añade operaciones ni cambia ninguna regla de negocio: publica el mismo contrato con el que la API valida cada petición.

## 1. Cómo abrirla (desde VS Code)

Desde la raíz del repositorio, en una terminal de PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File tecnologia\scripts\wasimaki.ps1 iniciar -ConDocumentacion
```

El lanzador arranca Docker y los cinco contenedores existentes, la API (3004) y Vite (5177). `iniciar -ConDocumentacion` habilita Swagger e `iniciar` lo deshabilita. Cuando cambia el modo, el lanzador reinicia los procesos de la API y Vite que estén registrados en esta instalación. Si un puerto lo ocupa un proceso sin registro, el comando se detiene con un aviso. Cierre esa instancia desde su terminal original antes de volver a iniciar. En modo de documentación el lanzador imprime las dos direcciones:

| Qué | URL |
|---|---|
| **Swagger UI** | `https://localhost:8447/api/docs` |
| **Documento OpenAPI (JSON)** | `https://localhost:8447/api/openapi.json` |

Las rutas largas `https://localhost:8447/api/v1/docs` y `/api/v1/openapi.json` entregan lo mismo.

Si el navegador avisa del certificado, la CA local de validación está en `tecnologia/.local/003/tls/ca.crt` (ver `tecnologia/frontend/TLS-PRUEBAS.md`). Sin el lanzador: `npm --prefix tecnologia/backend run start:validation:003:docs` (equivale a `API_DOCS=true` en el arranque normal de la 003). Para apagar: `wasimaki.ps1 detener`.

**Dos rutas, un mismo contenido.** Caddy envía `/api/v1/…` a la API. El servidor de desarrollo de Vite reenvía los atajos `/api/docs` y `/api/openapi.json` a las rutas largas cuando recibe `API_DOCS=true`. El lanzador comprueba las rutas largas y los atajos por HTTPS antes de informar que el modo está listo. Para cambiar el modo, vuelva a ejecutar `iniciar` con o sin `-ConDocumentacion`.

## 2. Qué muestra

Seis grupos desplegables, uno por funcionalidad, con su número real de operaciones:

| Grupo | Operaciones |
|---|---:|
| 001 · Usuarios y acceso | 17 |
| 002 · Prestadores y catálogo | 23 |
| 003 · Solicitudes y cotizaciones | 18 |
| 004 · Contratación | 7 |
| 005 · Finalización y conformidad | 6 |
| 006 · Notificaciones | 3 |
| **Total** | **74** |

Cada operación trae método y ruta, resumen y descripción, parámetros de ruta y consulta, cuerpo de la petición, esquemas, respuestas de éxito y de error (`400`, `401`, `403`, `429`, `503`…), y su requisito de seguridad (candado). Hay 167 esquemas y tres esquemas de seguridad: `bearerAuth`, `renovacionCookie` y `csrfHeader`. Los ejemplos de valores los genera Swagger UI a partir de los esquemas; los contratos no definen ejemplos propios y no se inventaron.

Para presentar seis grupos, la vista sustituye la etiqueta de cada operación por la de su funcionalidad (la etiqueta original queda en `x-etiquetas-originales`). Nada más cambia: esquemas, seguridad, respuestas e identificadores de operación son los del contrato.

## 3. Seguridad

- **Apagada por omisión.** Solo se enciende con `API_DOCS=true`. Con `NODE_ENV=production` pedirla **hace fallar el arranque**.
- **Sin servicios externos.** Los recursos salen de `swagger-ui-dist` 5.36.0 (dependencia de **desarrollo**, no entra en la imagen de producción), sin CDN y sin scripts en línea, con `Content-Security-Policy` estricta (`default-src 'none'; script-src 'self'…`) y `Cache-Control: no-store`.
- **Telemetría de instalación desactivada.** El backend usa `scarfSettings.enabled=false` y el workflow de la 006 aplica también `SCARF_ANALYTICS=false`. [Configuración de Scarf](https://docs.scarf.sh/package-analytics/).
- **Las protecciones no cambian.** Autenticación, permisos, límites y CSRF los aplica la API igual que siempre; Swagger solo envía peticiones normales. El token del botón **Authorize** vive solo en la memoria de la pestaña (`persistAuthorization: false`).
- **Solo datos ficticios.** No hay credenciales en la página ni en el documento. Las cuentas ficticias de validación están en `tecnologia/.local/003/cuentas-ficticias.json`; no copie ese archivo.
- Las rutas de la documentación se atienden antes que el contrato y la sesión, solo con `GET` y `HEAD`, y solo sirven los archivos previstos (cualquier otro nombre da `404`).

## 4. Demostración para la exposición

1. Abra `https://localhost:8447/api/docs`: se ven los seis grupos y la descripción de cómo autenticarse.
2. Despliegue **002 · Prestadores y catálogo** y abra `GET /categorias` (candado abierto: pública). Revise los parámetros y las respuestas.
3. Pulse **Try it out → Execute**. Respuesta `200` con la lista de categorías ficticias.
4. Despliegue **006 · Notificaciones**, abra `GET /avisos` (con candado), **Try it out → Execute** sin autenticarse: **`401`** con `{"codigo":"NO_AUTENTICADO","mensaje":"Debe autenticarse.","detalles":[]}`.
5. (Opcional) Ejecute `POST /sesiones` con una cuenta ficticia, copie `tokenAcceso`, pulse **Authorize**, pegue el token en `bearerAuth` y repita `GET /avisos`: ahora responde `200`.

**Capturas sugeridas** (las cuatro primeras ya están en `tecnologia/.local/evidencia/api-docs/`, ignorada por Git): los seis grupos; el detalle de `GET /categorias` con sus parámetros; la respuesta `200`; la respuesta `401` de `GET /avisos`; el botón **Authorize** abierto con los tres esquemas de seguridad.

**Ejemplo con `curl`** (equivale a lo que ejecuta Swagger):

```
curl --cacert tecnologia/.local/003/tls/ca.crt https://localhost:8447/api/v1/salud
→ 200 {"estado":"disponible"}
curl --cacert tecnologia/.local/003/tls/ca.crt https://localhost:8447/api/v1/avisos
→ 401 {"codigo":"NO_AUTENTICADO","mensaje":"Debe autenticarse.","detalles":[]}
```

## 5. Qué son, en breve

- **API REST.** Forma de ofrecer los servicios de un sistema por HTTP: cada recurso (cuentas, solicitudes, cotizaciones, avisos…) tiene una dirección y se usa con métodos estándar (`GET` consulta, `POST` crea, `PATCH` modifica, `DELETE` elimina) que responden con códigos de estado (`200` correcto, `401` sin autenticar, `403` sin permiso, `404` no existe).
- **OpenAPI.** Estándar para describir una API REST en un archivo (aquí JSON): rutas, parámetros, datos, respuestas y seguridad. Es el **contrato** entre el servidor y quien lo usa; en WasiMaki el servidor lo usa además para validar cada petición.
- **Swagger UI.** Página que lee un documento OpenAPI y lo muestra de forma navegable y probable: permite leer la documentación y ejecutar peticiones reales desde el navegador.

## 6. Verificación

| Comprobación | Resultado |
|---|---|
| Documento OpenAPI 3.1 válido (validador independiente `@seriousme/openapi-schema-validator`) | Válido, sin errores |
| Operaciones en el documento servido | 74 (17 + 23 + 18 + 7 + 6 + 3); 74 `operationId` distintos; 0 método y ruta repetidos |
| Referencias `$ref` | 1 019, todas resueltas |
| Contrato frente a rutas reales | El arranque compara el router de Nest con el contrato (`verificarRouter`) y falla si difieren; la API arrancó con las 74 |
| Swagger UI en navegador (Chromium, 1366 px, en `/api/docs` y en `/api/v1/docs`) | Abre con los seis grupos; `GET /categorias` → `200`; `GET /avisos` sin token → `401`; único error de consola: el `401` provocado |
| Pruebas | `test/unit/documentacion-api.spec.ts`, 11 pruebas (conteos, contrato intacto, referencias, seguridad, activación y producción, CSP, rutas). Los atajos de Vite se comprobaron por HTTP real y en navegador |
| Sin regresión | ESLint y `tsc` del backend limpios; arquitectura 37/37; composición de contratos de la 006 16/16 |

## 7. Límites

- Solo existe en la composición integrada de validación y en desarrollo; no hay documentación pública ni en producción.
- Las operaciones que usan la cookie `__Secure-renovacion` y `X-CSRF-Token` (renovación de sesión) se prueban mejor desde la aplicación web.
- No se verificó la interfaz en Firefox ni en WebKit, ni en pantallas móviles.

---

[Requisitos previos al despliegue](10-requisitos-previos-al-despliegue.md) · [Índice del proyecto](../../README.md)
