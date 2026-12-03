# Lista de comprobación manual · T071 (quickstart de la 004)

Para la persona responsable del producto. **T071 sigue abierta hasta que se devuelva esta lista completada.** Tiempo estimado: 20–30 minutos. Solo datos ficticios.

## Preparación

- Entorno integrado ya levantado: `https://localhost:8447` (si no responde: `powershell -ExecutionPolicy Bypass -File tecnologia\scripts\wasimaki.ps1 iniciar`).
- Cuentas ficticias: `tecnologia/.local/003/cuentas-ficticias.json` (claves `clienteUno`, `clienteDos`, `ana`, `beto`, `gema`; correo y contraseña dentro del archivo). No copiar ese archivo a ningún otro sitio.
- Usar dos ventanas de navegador distintas (o una privada) para el cliente y el prestador a la vez.
- Si las solicitudes sembradas ya no tienen cotizaciones definitivas vigentes: como `clienteUno`, publicar una solicitud; como `ana` y `beto`, enviar cada uno una cotización **definitiva**.
- Probar al menos una vez a **360 px** (herramientas de desarrollo → vista móvil) y otra a **1366 px**.

## Comprobaciones (marcar ✔ / ✘ y anotar lo observado)

| # | Como… | Hacer | Resultado esperado | ✔/✘ y nota |
|---|---|---|---|---|
| 1 | Cliente (`clienteUno`) | Abrir la solicitud `ABIERTA` → cotizaciones recibidas → comparar | Se ven las cotizaciones definitivas; la estimada no se puede elegir |  |
| 2 | Cliente | Elegir la de `ana` → leer el resumen y el plazo → confirmar el diálogo | Contratación `EN_CONFIRMACION`; plazo = el menor entre 24 h y la vigencia; la solicitud sigue `ABIERTA`; la cotización dice «selección pendiente» |  |
| 3 | Cliente | Intentar elegir otra cotización de la misma solicitud | Se rechaza con un mensaje claro (ya hay una activa) |  |
| 4 | Prestador (`ana`) | «Mis cotizaciones» → intentar modificar o retirar la cotización elegida | Bloqueado con mensaje claro; el único camino es rechazar la selección |  |
| 5 | Prestador (`ana`) | «Mis contrataciones» → detalle | Se ve la selección pendiente, su plazo y el historial; **sin** correo ni teléfono del cliente |  |
| 6 | Prestador (`ana`) | Confirmar | Contratación `CONFIRMADA`; sin botones de acción; historial con 2 filas (creación y confirmación) |  |
| 7 | Cliente | Volver a la solicitud y a las cotizaciones | Solicitud `CONTRATADA`; cotización de `ana` `SELECCIONADA`; las demás `NO_SELECCIONADA` |  |
| 8 | Cliente y `beto` | Probar a modificar o retirar la cotización `NO_SELECCIONADA` de `beto` | Bloqueado con mensaje claro |  |
| 9 | Repetir 1–2 con otra solicitud; prestador | **Rechazar** la selección | Contratación `RECHAZADA`; la cotización vuelve a ser elegible si sigue vigente; la solicitud sigue `ABIERTA` |  |
| 10 | Repetir 1–2; cliente | **Retirar** la selección | Contratación `CANCELADA` (causa: selección retirada); cotización elegible de nuevo |  |
| 11 | Repetir 1–2; cliente | Editar la solicitud con un cambio relevante (descripción) | La selección se cancela en la misma operación (causa: solicitud editada) |  |
| 12 | Repetir 1–2; cliente | Cerrar la solicitud | La selección se cancela (causa: solicitud cerrada) |  |
| 13 | Cuenta ajena (`clienteDos`) | Pegar la dirección del detalle de una contratación que no es suya | Mismo mensaje que un recurso inexistente (no revela que existe) |  |
| 14 | Cualquiera | Recorrer todo solo con teclado (Tab, Enter, Esc) y a 360 px | Foco visible; los diálogos se cierran con Esc y devuelven el foco; sin desplazamiento horizontal |  |

La **vencida por plazo** (paso 6 del quickstart) solo se puede observar con el reloj de pruebas: la cubren `vencimiento.spec.ts` y el e2e; **no** se pide en la comprobación manual.

## Para cerrar T071

Devolver esta tabla con ✔/✘ y notas, más el navegador y los anchos usados. Cada ✘ se corrige o se declara; lo no probado queda como PENDIENTE.

## Resultados recibidos (2026-12-03) · avance parcial, T071 sigue abierta

Recorrido real en el navegador con dos cuentas ficticias (cliente y prestador), declarado por la persona responsable. No indicó navegador ni ancho de pantalla.

| # | Estado | Observado / falta |
|---|---|---|
| 1 | Parcial | Cliente recibió la cotización definitiva. **Falta:** comparar con más de una y comprobar que la estimada no se puede elegir |
| 2 | Acreditado en lo esencial | Selección y solicitud de confirmación; contratación pendiente visible para ambos. **Falta confirmar:** plazo (el menor entre 24 h y la vigencia) y que la solicitud seguía `ABIERTA` |
| 3 | **Falta** | Segunda elección sobre la misma solicitud |
| 4 | **Falta** | Prestador intenta modificar o retirar la cotización elegida |
| 5 | Parcial | Detalle pendiente visto por ambos. **Falta confirmar:** que no muestra correo ni teléfono de la otra parte |
| 6 | Acreditado en lo esencial | Confirmación por el prestador, `CONFIRMADA`, historial con selección y confirmación. **Falta confirmar:** que no quedan botones de acción |
| 7 | Parcial | Solicitud `CONTRATADA` y en solo lectura. **Falta:** cotización `SELECCIONADA` y las demás `NO_SELECCIONADA` (exige al menos dos cotizaciones) |
| 8 | **Falta** | Cotización `NO_SELECCIONADA` bloqueada para modificar o retirar |
| 9 | **Falta** | Rechazo de la selección |
| 10 | **Falta** | Retiro por el cliente |
| 11 | **Falta** | Edición relevante de la solicitud con selección pendiente |
| 12 | **Falta** | Cierre de la solicitud con selección pendiente |
| 13 | **Falta** | Cuenta ajena ante el detalle de una contratación |
| 14 | **Falta** | Teclado (Tab, Enter, Esc), foco y devolución del foco; **ningún ancho acreditado: faltan 360 px y 1366 px** |

Además se acreditó (fuera de la lista, apoya FR-405): los términos acordados se conservan en la contratación.

## Escenarios preparados (2026-12-03)
Los datos para los puntos pendientes están creados en el entorno integrado y la guía por escenario (cuenta, pantalla, acción, resultado esperado y evidencia, a 360 y 1366 px) está en `tecnologia/.local/t071/guia-revision.md` (no versionada: lleva identificadores del entorno). Pruebas focalizadas automáticas: 6 suites y 40 pruebas pasan, más 27 de Vitest; ver `implementation-status.md`.

## Registro de la decisión del Product Owner (2026-12-03)
El Product Owner confirma haber comprobado **personalmente** en el navegador, con dos cuentas distintas, el flujo principal: publicación de solicitudes, oportunidades del prestador, envío y selección de cotizaciones, confirmación, historial y cambio de la solicitud a `CONTRATADA` (también perfil y servicio del prestador y la conservación de los términos). Eso queda **registrado como aprobado manualmente**.

**No** se registran como verificados manualmente: los puntos 3, 4, 8, 9, 10, 11, 12, 13 y 14 ni los detalles pendientes de 1, 2, 5, 6 y 7 (incluidos los anchos de 360 y 1366 px y el teclado). Quedan **PENDIENTES de verificación manual**; los escenarios `T071-E1`…`E6` siguen preparados por si se retoman. Su única evidencia es automática (no manual): ver `propuesta-alcance-t071.md`. T071 permanece **abierta** hasta que el Product Owner apruebe la propuesta de alcance reducido o complete los puntos.
