# Propuesta de alcance reducido para T071 (pendiente de aprobación del Product Owner)

**Estado: PROPUESTA. No está aprobada y T071 no se ha modificado.** Criterio vigente (`tasks.md`): «Recorrido manual de `quickstart.md` con cuentas ficticias. Se anotan resultados observados; lo no verificado queda como PENDIENTE (como PR07 y PR06 de la 003)». Ese criterio ya admite dejar lo no verificado como PENDIENTE; la propuesta solo precisa qué cuenta como recorrido.

## Propuesta
1. **T071 se cierra con el recorrido principal ya comprobado a mano por el Product Owner** (solicitud → cotización → elección → confirmación → `CONTRATADA` → historial, términos conservados), en el navegador, con dos cuentas.
2. Los demás puntos del quickstart (segunda elección, bloqueos de cotización, `NO_SELECCIONADA`, rechazo, retiro, edición, cierre, ajeno, ausencia de datos de contacto, plazo efectivo, teclado y anchos de 360 y 1366 px) **no se declaran verificados manualmente**: se anotan como PENDIENTES de verificación manual, con su evidencia automática al lado.
3. Los escenarios `T071-E1`…`E6` y su guía se conservan para retomarlos en la revisión del PR o en la demostración.

## Evidencia automática que respalda los puntos que no se hicieron a mano (no los sustituye)
| Punto | Evidencia automática |
|---|---|
| 1 estimada no elegible; 3 segunda selección | `elegir.spec.ts` (422 de la estimada; una activa por solicitud), `concurrencia.spec.ts`, `carreras.spec.ts` |
| 4 y 8 bloqueos de la cotización | `visibilidad-resultado.spec.ts` (409 `COTIZACION_BLOQUEADA`, elegida y no seleccionada) |
| 2 plazo, estado de la solicitud; 5 sin datos de contacto | `elegir.spec.ts`, `dominio.spec.ts`, `permisos-avisos.spec.ts` (sin correos ni teléfonos); `pantallas.test.tsx` |
| 7 `SELECCIONADA` y `NO_SELECCIONADA` | `visibilidad-resultado.spec.ts`, `responder.spec.ts` |
| 9 rechazo; 10 retiro; 11 edición; 12 cierre | `responder.spec.ts`, `retiro.spec.ts`, `carreras.spec.ts` |
| 13 cuenta ajena | `permisos-avisos.spec.ts` (matriz de seguridad: 404 indistinguible) |
| 14 teclado y 360/1366 px | Playwright `contratacion.spec.ts` y `accesibilidad.spec.ts` de la 004: 72 de 72 en Chromium, Firefox y WebKit a 360, 768 y 1366 px; repetición ×2 de accesibilidad: 42 de 42 |
| Focalizadas del 2026-12-03 | 6 suites y 40 pruebas de integración, 27 de Vitest (`t071-focalizadas-*.txt`) |

## Riesgo que se acepta
Un defecto de uso que las pruebas no vean (texto, orden visual, claridad de un mensaje) en los flujos no recorridos a mano puede aparecer después. Se mitiga con la guía de escenarios lista y con la revisión del PR.

## Para aprobar
Responder «Apruebo el alcance reducido de T071»: entonces se marca T071 `[x]` con esta salvedad escrita (no con un «todo verificado a mano»). Si no se aprueba, T071 sigue abierta.
