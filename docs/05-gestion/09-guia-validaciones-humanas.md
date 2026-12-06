# Guía de validaciones humanas del MVP (001–006)

Para el Product Owner. Reúne en un solo lugar lo que **solo una persona puede comprobar**. Ninguna de estas pruebas se declara aprobada hasta que usted devuelva su resultado: **este documento no es evidencia de que se hayan hecho**. Todo se hace con datos ficticios.

Reserve 60–75 minutos para la preparación y los recorridos individuales. Coordine por separado la sesión con participantes y la revisión firmada.

## Preparación común (10 minutos, una sola vez)

1. Levante el entorno integrado: `powershell -ExecutionPolicy Bypass -File tecnologia\scripts\wasimaki.ps1 iniciar`. La aplicación queda en `https://localhost:8447`.
2. Cuentas ficticias: `tecnologia/.local/003/cuentas-ficticias.json` (claves `clienteUno`, `clienteDos`, `ana`, `beto`, `gema`). No copie ese archivo a otro sitio.
3. Use **dos ventanas** (una puede ser privada): una para el cliente y otra para el prestador.
4. Para cada recorrido anote **navegador y ancho** (por ejemplo, «Chrome, 360 px»). Para 360 px use las herramientas de desarrollo en vista móvil; haga además una pasada a 1366 px.
5. Para cada fila anote ✔ o ✘ y lo observado. Un ✘ no es un fracaso: se corrige o se declara.

## Bloque A · Pantallas y campana de avisos (006, T050) — 20 minutos

Qué se cierra: **T050** (revisión visual de la 006). *Estado al 5 de diciembre de 2026: el PO declaró una revisión visual a 390, 768 y 1366 px; T050 se cerró con reservas (sin 360 px humano ni celular físico; ver `implementation-status.md` §4). Este bloque sigue siendo el guion para ampliarla.* El quickstart de referencia es `specs/006-notificaciones/quickstart.md`, secciones 2, 4 y 7.

| # | Como… | Hacer | Debe verse | ✔/✘ y nota |
|---|---|---|---|---|
| A1 | Prestador (`beto`) | Iniciar sesión y mirar la barra superior a 360, 768 y 1366 px | La campana aparece junto al botón «Menú», sin tapar la marca ni el botón y sin desplazamiento horizontal |  |
| A2 | Cliente (`clienteUno`) | Publicar una solicitud; como `beto`, enviar una cotización definitiva; como `clienteUno`, elegirla | `beto` ve el contador de la campana subir |  |
| A3 | `beto` | Abrir `/avisos` | El aviso aparece en «Requieren tu respuesta» con el plazo real y el botón «Responder» |  |
| A4 | `beto` | Pulsar «Responder» y volver a la bandeja | El aviso queda leído y el contador baja en uno |  |
| A5 | Cualquiera | En la bandeja, probar «Todos» y «Sin leer» | El filtro cambia la lista; el estado vacío tiene un mensaje claro |  |
| A6 | Cualquiera | Ampliar el texto del navegador al 200 % a 360 px | Nada se corta ni se sale de la pantalla |  |
| A7 | Cualquiera | Recorrer la campana y la bandeja solo con el teclado (Tab, Enter) | El foco es visible y el orden es lógico |  |
| A8 | Cualquiera | Mirar el correo del aviso en `http://127.0.0.1:8027` (Mailpit de la 003) | Asunto «WasiMaki: tienes un aviso nuevo»; sin precio, nombres ni identificadores; con el enlace a `/avisos` |  |

**Opcional, en un celular real** (solo si tiene uno a mano): abra la aplicación por la red local y repita A1–A5. Si no lo hace, **queda pendiente y se declarará así**.

## Bloque B · Contratación y cierre (004 y 005) — 30 minutos

Qué se cierra: **T071** (004) y la verificación manual de **T055** (005).

1. **004:** complete `specs/004-contratacion/evidencia/lista-comprobacion-manual-t071.md`. Ya recibí el avance de la ruta principal; faltan los puntos **3, 4, 8, 9, 10, 11, 12, 13 y 14** y los detalles de **1, 2, 5, 6 y 7**, a 360 y 1366 px. El punto 14 (teclado) es el más importante para la accesibilidad.
2. **005:** siga `specs/005-finalizacion-conformidad/quickstart.md`, «Recorrido principal (20 minutos)» y «Comprobaciones adicionales». Compruebe en particular que **solo la conformidad del cliente finaliza** la contratación y que **no hay cierre automático por silencio**.
3. Si prefiere no hacerlas, puede **aprobar por escrito la equivalencia automática** de `specs/005-finalizacion-conformidad/evidencia/equivalencia-quickstart.md`. Eso es una decisión suya, no una comprobación realizada.

## Bloque C · Sesión con participantes y recorridos en celular

- **003, PR06 / SC-302.** Reclute cinco personas nuevas con perfil de cliente. Cronometre desde el inicio de la búsqueda hasta la confirmación del envío y registre si terminan sin ayuda y en cinco minutos o menos. La meta es 4 de 5. [Protocolo PR06](../../specs/003-solicitudes-y-cotizaciones/evidencia/protocolo-pr06.md).
- **003, T103 / PR07.** Ejecute los recorridos manuales de solicitudes y cotizaciones en computadora y celular físico. Guarde las capturas y el resultado de cada recorrido. [Registro manual](../../specs/003-solicitudes-y-cotizaciones/evidencia/registro-manual-pr07.md).
- **002, SC-04.** Complete los recorridos de catálogo y perfil en los dispositivos del criterio, con atención a la verificación pendiente en celular físico. [Registro manual de T080](../../specs/002-prestadores-y-catalogo/evidencia/t080/registro-manual-t080.md).

## Bloque D · Revisiones y firmas

- **003, T116.** Registre la revisión independiente y la revisión del PO contra la especificación y la constitución. Vincule el PR #6 fusionado (`ee21ef2`), la evidencia de CI sobre el SHA revisado y las excepciones aprobadas. Antes de usar datos reales, resuelva OP-307 con el responsable operativo y el ensayo de respaldo en el entorno de despliegue. [Estado de la 003](../../specs/003-solicitudes-y-cotizaciones/implementation-status.md).
- **005, T053.** Revise seguridad, permisos y accesibilidad con la matriz. Firme la lista de comprobación y documente cómo se resolvió o aceptó cada hallazgo. [Trazabilidad de la 005](../../specs/005-finalizacion-conformidad/evidencia/trazabilidad.md).
- **006, T058.** Una persona distinta de quien implementó revisa la matriz y el PO registra su firma. [Matriz de seguridad](../../specs/006-notificaciones/matriz-seguridad.md).

## Cómo devolver los resultados

Pegue las tablas con ✔/✘, el navegador y el ancho. Con eso:
- las filas ✔ se registran como evidencia humana fechada,
- las ✘ se convierten en defectos a corregir,
- lo no probado se mantiene como **PENDIENTE** en `implementation-status.md` y en el backlog.

---

[Pruebas](04-pruebas.md) · [Índice del proyecto](../../README.md)
