# Guía de validación — 005 Finalización y conformidad

Recorrido para comprobar la funcionalidad cuando esté implementada. Solo datos ficticios. Entorno integrado ya existente (`https://localhost:8447`); no crea servicios nuevos. Cuentas ficticias en `tecnologia/.local/003/cuentas-ficticias.json` (no copiar a otro sitio). Usar dos ventanas distintas (cliente y prestador).

## Preparación

1. Tener una contratación `CONFIRMADA` (flujo de la 004): el cliente elige una cotización definitiva y el prestador la confirma. Los pasos 1 a 6 del quickstart de la 004 la dejan lista. **No** reutilizar contrataciones aprobadas en validaciones anteriores si se quieren conservar tal cual.
2. Probar al menos una vez a 360 px y otra a 1366 px.

## Recorrido principal (20 minutos)

| # | Como… | Hacer | Resultado esperado |
|---|---|---|---|
| 1 | Prestador | Abrir la contratación `CONFIRMADA` → «Solicitar cierre» → confirmar | Estado `CIERRE_SOLICITADO`; historial con una fila nueva; el cliente tiene un aviso registrado |
| 2 | Cliente | Abrir la contratación → «Seguimiento» → registrar una observación (por ejemplo «Falta pintar el muro norte») | Observación n.º 1 `ABIERTA` |
| 3 | Cliente | Intentar «Dar conformidad» | Rechazado con mensaje claro: hay observaciones abiertas |
| 4 | Prestador | Responder la observación | `ATENDIDA` con su respuesta; el cliente tiene un aviso |
| 5 | Cliente | Registrar una segunda observación y resolver la primera | La segunda queda `ABIERTA`; la primera `RESUELTA` (resolución `CLIENTE`) |
| 6 | Prestador | Responder la segunda | `ATENDIDA` |
| 7 | Cliente | «Dar conformidad» → leer el diálogo (menciona las observaciones atendidas) → confirmar | Contratación `FINALIZADA`; solicitud `COMPLETADA`; la segunda observación `RESUELTA` con resolución `CONFORMIDAD`; el prestador tiene un aviso |
| 8 | Ambos | Revisar el detalle y el historial | Sin botones de acción; historial con confirmación, cierre solicitado y finalización; textos de observaciones y respuestas intactos |
| 9 | Cliente | Intentar elegir otra cotización de esa solicitud | No es posible: la solicitud está `COMPLETADA` |
| 10 | Cuenta ajena | Pegar la dirección del detalle | Mismo mensaje que un recurso inexistente |

## Comprobaciones adicionales

- **Límites:** registrar 10 observaciones abiertas y comprobar que la undécima se rechaza; atender una y comprobar que se puede registrar otra; texto de menos de 10 caracteres o de más de 1000, rechazado.
- **Texto plano:** una observación con `<b>negrita</b>` se rechaza con el mensaje «No admite marcado HTML.» y no se guarda; un texto con un `<` que no abre una etiqueta (por ejemplo «cambiar cable <2 m») sí se admite y se muestra literal.
- **Sin conformidad por silencio:** dejar una contratación en `CIERRE_SOLICITADO`; no cambia de estado por sí sola.
- **Teclado y 360 px:** recorrer todo con Tab, Enter y Esc; el foco es visible, los diálogos devuelven el foco y no hay desplazamiento horizontal.

## Verificación automática equivalente

`finalizacion.yml` ejecuta las suites de integración (PostgreSQL real), concurrencia, permisos, arquitectura, contrato y frontend (Vitest). **No ejecuta Playwright**: las matrices de navegadores son locales. La comparación criterio por criterio está en `evidencia/equivalencia-quickstart.md`. Si el Product Owner no hace el recorrido manual, T055 documenta la evidencia automática equivalente como criterio **aprobado**, no como verificación manual.
