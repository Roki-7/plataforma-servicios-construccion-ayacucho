# Guía de validación — 004 Contratación

Se valida en el **entorno integrado existente** (`ayacucho-003-validacion`). No se crean entornos Docker nuevos.

## Arranque

```powershell
powershell -ExecutionPolicy Bypass -File tecnologia\scripts\wasimaki.ps1 iniciar
```

Aplica las migraciones nuevas con `npm run db:migrate:003` (desde `tecnologia/backend`) antes de arrancar la API si el entorno ya estaba levantado. La semilla ficticia de la 003 ya trae solicitudes abiertas y cotizaciones definitivas.

## Recorrido manual (datos ficticios)

1. Iniciar sesión como **cliente** ficticio y abrir una solicitud `ABIERTA` con cotizaciones recibidas.
2. Comparar y elegir una cotización definitiva y vigente. Ver el resumen, el plazo (24 h o la vigencia, la menor) y confirmar. La contratación aparece `EN_CONFIRMACION` y la solicitud sigue `ABIERTA`.
3. Intentar modificar o retirar esa cotización como prestador: se rechaza (409 `COTIZACION_BLOQUEADA`). Rechazar la selección es la salida.
4. Como **prestador** autor, abrir «Mis contrataciones»: la selección pendiente con su plazo. Confirmarla.
5. Comprobar: contratación `CONFIRMADA`, solicitud `CONTRATADA`, cotización `SELECCIONADA` y las demás `NO_SELECCIONADA`; historial con dos filas (creación y confirmación) y rol de cada actor; avisos registrados sin entrega.
6. Repetir con rechazo, con retiro del cliente, con edición relevante de la solicitud, con cierre y con una selección vencida (reloj de pruebas) para ver cada estado final y su causa.

## Pruebas automáticas

```powershell
# desde tecnologia/backend (Node 24 del toolchain local); comprobar antes con --listTests
npm run test:unit -- --testPathPatterns contratacion
npm run test:contract -- --testPathPatterns contratacion
npm run test:architecture
npm run test:integration:004
```

`test:integration:004` es el nuevo script (T006). La regresión de la 003 (`test:integration:003`) y la de 002 y 001 se ejecutan como puertas (T025, T058 y T072). Playwright (360, 768 y 1366 px) usa la configuración de la 003 con el directorio de pruebas de la 004.

## Criterios mínimos de aceptación

PR09 (100 × 10 elecciones simultáneas), PR10, PR11 de la 004, PR04, regresión de 001, 002 y 003 sin cambios más allá de los aprobados, y el recorrido web a tres anchos. La evidencia va a `tecnologia/.local/evidencia/004/`; lo no ejecutado no se declara probado.
