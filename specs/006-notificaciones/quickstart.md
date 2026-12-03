# Quickstart — 006 Notificaciones

Recorrido para verificar la funcionalidad completa una vez implementada. Requiere el entorno integrado (`tecnologia\scripts\wasimaki.ps1 iniciar`): API 3004, Vite 5177, HTTPS 8447, PostgreSQL 54331, Mailpit SMTP 1027 y panel en `http://127.0.0.1:8027`.

## 1. Preparar

1. Aplicar migraciones: debe haber **29** (`select count(*) from migrations`).
2. Confirmar que Mailpit está vacío (panel de Mailpit, «Delete all»; es un buzón de pruebas).
3. Iniciar sesión como un cliente y como un prestador sembrados (dos navegadores o una ventana privada).

## 2. Bandeja

1. Como cliente, publicar una solicitud dirigida al prestador y, como prestador, ver la campana con `1`.
2. Abrir `/avisos`: el aviso «solicitud dirigida» aparece, sin leer, con título y mensaje genéricos y sin datos de la contraparte.
3. Abrir el aviso: navega al detalle y el contador baja a `0`; recargar confirma que quedó leído.
4. Filtrar «Sin leer»: la lista queda vacía con el mensaje «No tienes avisos».

## 3. Correo

1. Con el aviso anterior, abrir Mailpit: hay **un** correo al prestador, texto plano, asunto fijo, enlace a `/avisos` y ningún nombre, teléfono, precio ni descripción.
2. Cambiar la solicitud (`SOLICITUD_CAMBIADA`): aparece en la bandeja del prestador interesado y **no** llega correo.
3. Completar el flujo (cotizar, elegir, confirmar, cierre, observación, conformidad): cada aviso aparece en la bandeja de su destinatario y llega un correo por cada uno, salvo los dos tipos excluidos.

## 4. Aviso con plazo

1. El cliente elige una cotización: el prestador ve en `/avisos` el bloque «Requieren tu respuesta» con la fecha límite y recibe un correo con la plantilla «con plazo».
2. El prestador confirma: el aviso deja de destacarse.

## 5. Falla de SMTP

1. Detener Mailpit (`docker compose -p ayacucho-003-validacion … stop correo`).
2. Elegir otra cotización: la contratación se completa con normalidad y el aviso aparece en la bandeja.
3. Iniciar Mailpit de nuevo: en menos de 5 minutos llega el correo. `npm run avisos:estado` muestra el aviso pasando de `PENDIENTE` a `ENVIADO`.
4. Si la caída duró más de ≈ 8,5 minutos, el aviso queda `FALLIDO`; al restablecerse el servicio, la recuperación automática lo envía en ≤ 5 minutos sin intervención. `npm run avisos:reencolar` queda como respaldo para avisos de más de 24 h.

## 6. Permisos

1. Como una tercera cuenta, pedir el aviso de otra persona (por identificador): 404 `RECURSO_NO_DISPONIBLE`.
2. Sin sesión: 401.
3. Probar `PATCH` con `{ "leido": false }`: 400.

## 7. Pantallas

Revisar campana y `/avisos` a 360, 768 y 1366 px: sin desbordes, teclado completo, foco visible y contador anunciado por el lector de pantalla.

## 8. Suites

```
npm --prefix tecnologia/backend run test:unit -- --testPathPatterns notificaciones
npm --prefix tecnologia/backend run test:contract -- --testPathPatterns notificaciones
npm --prefix tecnologia/backend run test:architecture -- --testPathPatterns notificaciones
npm --prefix tecnologia/backend run test:integration:006
npm --prefix tecnologia/frontend run test:unit
npm --prefix tecnologia/frontend run test:e2e   # matriz de 9 proyectos
```

Luego, la regresión de 001 a 005 (`test:integration:003`, `:004`, `:005`).
