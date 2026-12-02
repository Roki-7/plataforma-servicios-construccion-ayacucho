# Registro manual de PR07 (celular real y computadora) · 003

**Estado: PENDIENTE.** No se ha ejecutado ningún recorrido manual en un celular real. **No se hereda ninguna excepción de la 002**: hasta que este registro tenga capturas y observaciones, PR07 de la 003 **no se declara cumplido** y SC-304 queda PENDIENTE.

Lo que sí existe (automatizado, no sustituye al manual): recorridos de las cuatro historias en Chromium, Firefox y WebKit a 360, 768 y 1366 px, con accesibilidad (teclado, foco, nombres, errores y contraste), ejecutados el 2 de diciembre de 2026 sobre la aplicación real (ver `implementation-status.md`, apartado de T102).

## Qué debe hacerse (Product Owner o quien designe)

Dispositivos mínimos: un celular real (anótese modelo, versión del sistema y del navegador), y una computadora. Datos: solo cuentas ficticias de la semilla 003 y la aplicación de validación en HTTPS local; el celular debe llegar a la aplicación (misma red) con la CA de la 003 instalada como confiable. No usar datos reales.

Capturas: guardarlas fuera de Git o en esta carpeta solo si no muestran datos personales (la semilla es ficticia).

## Recorridos

| # | Recorrido | Historia | Resultado esperado (sin errores visuales) |
|---|---|---|---|
| 1 | Cliente crea una solicitud pública con fotografía y la publica | HU07 | Sin controles superpuestos, textos cortados ni botones inaccesibles; sin desplazamiento horizontal general |
| 2 | Cliente crea una dirigida y consulta el historial de versiones | HU07 | Ídem |
| 3 | Prestador ve oportunidades, abre el detalle y respeta la política de fotografías | HU08 | Ídem |
| 4 | Prestador envía una cotización estimada y la actualiza | HU10 | Ídem |
| 5 | Cliente revisa las cotizaciones recibidas y las compara (tarjetas en celular, tabla en computadora) | HU11 | La comparación no desborda; el desplazamiento interno de la tabla, si existe, está indicado |
| 6 | Cliente y prestador intercambian una aclaración | HU11 | Ídem |

## Registro (rellenar al ejecutar)

| # | Dispositivo y navegador | Fecha | Resultado (APROBADO / OBSERVACIONES / FALLIDO) | Captura | Observaciones |
|---|---|---|---|---|---|
| 1 | | | PENDIENTE | | |
| 2 | | | PENDIENTE | | |
| 3 | | | PENDIENTE | | |
| 4 | | | PENDIENTE | | |
| 5 | | | PENDIENTE | | |
| 6 | | | PENDIENTE | | |

**Criterio de cierre de SC-304:** los seis recorridos APROBADOS en el celular real y en la computadora, con captura y sin hallazgos abiertos. Un hallazgo se corrige o se registra como excepción aprobada por el Product Owner antes de cerrar.
