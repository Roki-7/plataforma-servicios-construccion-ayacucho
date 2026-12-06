# Guía de validaciones humanas del MVP (001–006)

Para el Product Owner. Reúne en un solo lugar lo que **solo una persona puede comprobar**. Ninguna de estas pruebas se declara aprobada hasta que usted devuelva su resultado: **este documento no es evidencia de que se hayan hecho**. Todo se hace con datos ficticios.

Tiempo total estimado: **60–75 minutos**, en tres bloques que puede hacer por separado.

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

## Bloque C · Sesión con personas y celular (003 y 002) — a coordinar

Qué se cierra: **PR06 / PR07** (003) y **SC-04** (002). **No pueden hacerse sin participantes y un celular físico.**

- Pida a 2–3 personas ajenas al proyecto que publiquen una solicitud y comparen cotizaciones **sin ayuda**, desde un celular. Anote el tiempo y los puntos donde dudan.
- Si no es posible ahora, ambos puntos quedan **pendientes y declarados**; no bloquean continuar el desarrollo, pero sí deben revisarse antes de usuarios reales.

## Cómo devolver los resultados

Pegue las tablas con ✔/✘, el navegador y el ancho. Con eso:
- las filas ✔ se registran como evidencia humana fechada,
- las ✘ se convierten en defectos a corregir,
- lo no probado se mantiene como **PENDIENTE** en `implementation-status.md` y en el backlog.

---

[Pruebas](04-pruebas.md) · [Índice del proyecto](../../README.md)
