# T055 · Equivalencia entre el quickstart y la evidencia automática (para decisión del Product Owner)

**Estado: PENDIENTE de decisión expresa sobre la equivalencia (T055).** La discrepancia del texto HTML ya está resuelta (opción A, 2026-12-03) y el criterio quedó corregido en el quickstart. Este documento **no** declara el quickstart como ejecutado ni aprobado. Compara cada criterio de `quickstart.md` con la evidencia automática que existe, para que el Product Owner pueda (a) ejecutar el recorrido manual, (b) aprobar por escrito la equivalencia completa, (c) aprobar una equivalencia parcial indicando qué sigue pendiente, o (d) rechazarla. Nada de lo que sigue es una verificación manual.

Leyenda: **Cubierto** = hay una prueba automática que comprueba el resultado esperado con la aplicación real (HTTP y PostgreSQL, o la interfaz en navegador). **Parcial** = se comprueba una parte. **Sin equivalente** = solo lo verifica una persona.

## Recorrido principal

| # | Paso del quickstart | Evidencia automática | Cobertura |
|---|---|---|---|
| 1 | Prestador solicita el cierre | e2e `seguimiento.spec.ts` (flujo completo, paso del prestador) · `int/cierre.spec.ts` (estado, historial con fila nueva) · `int/avisos.spec.ts` (aviso registrado al cliente) | Cubierto (el aviso se comprueba en la base de datos, no en pantalla: no hay entrega, es de la 006) |
| 2 | Cliente registra una observación | e2e flujo completo · `int/observaciones.spec.ts` | Cubierto |
| 3 | Cliente intenta dar conformidad con una abierta | La interfaz oculta la acción y muestra «el prestador debe atender primero» (e2e flujo completo); la API la rechaza con 409 `OBSERVACIONES_ABIERTAS` (`int/conformidad.spec.ts`); si la pantalla está desactualizada, el mensaje claro se prueba en e2e `errores-permisos.spec.ts` | Cubierto |
| 4 | Prestador responde la observación | e2e flujo completo · `int/observaciones.spec.ts` · aviso en `int/avisos.spec.ts` | Cubierto |
| 5 | Cliente registra una segunda y resuelve la primera | La resolución por el cliente: e2e flujo completo y `int/observaciones.spec.ts`. La secuencia exacta «segunda abierta mientras la primera se resuelve» se cubre por separado (observar, resolver) y no como un único recorrido | Parcial |
| 6 | Prestador responde la segunda | e2e `seguimiento.spec.ts:79` · `int/observaciones.spec.ts` | Cubierto |
| 7 | Cliente da la conformidad (diálogo menciona las atendidas) y queda todo finalizado | e2e `seguimiento.spec.ts:79` (diálogo y resolución por `CONFORMIDAD`) · `int/conformidad.spec.ts` (`FINALIZADA`, solicitud `COMPLETADA`, bitácora, aviso al prestador, términos intactos) | Cubierto |
| 8 | Ambos revisan detalle e historial sin acciones | e2e flujo completo (sin botones, 4 filas de historial) · `seguimiento.spec.ts:94` (vista del prestador) · textos intactos en `int/conformidad.spec.ts` | Cubierto |
| 9 | Cliente no puede elegir otra cotización de la solicitud | `int/solicitud-completada.spec.ts` (409; carrera elegir × conformidad deja una sola contratación) · disparadores de PostgreSQL | Cubierto (por API y base de datos; la interfaz no ofrece la acción y se comprueba el texto de solo lectura en e2e) |
| 10 | Cuenta ajena recibe el mismo mensaje que un inexistente | e2e `errores-permisos.spec.ts` (primera prueba) · `int/permisos.spec.ts` (cuerpo idéntico) | Cubierto |

## Comprobaciones adicionales

| Criterio | Evidencia automática | Cobertura |
|---|---|---|
| Límite de 10 abiertas; atender una libera cupo | `int/observaciones.spec.ts` (`LIMITE_DE_OBSERVACIONES` a la undécima) | Cubierto por API; la pantalla con el límite no tiene prueba propia |
| Texto de menos de 10 o más de 1000 caracteres rechazado | e2e `errores-permisos.spec.ts` (validación antes de enviar, mensajes asociados al campo) · `int/observaciones.spec.ts` · `unit/dominio.spec.ts` | Cubierto |
| Texto plano: `<b>negrita</b>` se rechaza con 400 «No admite marcado HTML.» | `int/observaciones.spec.ts` (400 sin reflejar el valor) · `unit/dominio.spec.ts` · `aplicacion-api.test.ts` (mensaje) · e2e `errores-permisos.spec.ts` (mensaje asociado al campo). La interfaz escapa el texto admitido por construcción (React; sin prueba específica) | Cubierto. Criterio corregido el 2026-12-03 por decisión del Product Owner (opción A): antes el quickstart esperaba mostrarlo literal |
| Sin conformidad por silencio | El módulo no tiene temporizadores ni procesos de vencimiento (revisión de código) y la composición no añade ningún proceso periódico (`arranque-completo-005.spec.ts`); no existe una prueba que espere el paso del tiempo | Parcial |
| Teclado y 360 px: foco visible, diálogos devuelven el foco, sin desplazamiento horizontal | e2e `accesibilidad.spec.ts` (126 ejecuciones: 9 proyectos) | Cubierto en Chromium, Firefox y WebKit de escritorio emulando los tres anchos; **no** en un celular físico |

## Lo que ninguna prueba automática reemplaza

- Que una persona **lea** los mensajes y diálogos y los encuentre claros y suficientes (la prueba comprueba textos concretos, no su comprensibilidad).
- La experiencia táctil en un celular real y con lector de pantalla.
- Una lista de revisión de seguridad y accesibilidad **firmada** (T053).

## Corrección de documentación hecha junto con esta comparación

`quickstart.md` afirmaba que `finalizacion.yml` ejecuta Playwright. No es cierto: la integración continua no ejecuta Playwright (matrices de navegadores y k6 son locales). Se corrigió esa frase.

## Cómo responder

El Product Owner puede escribir en este archivo una de estas líneas con fecha y nombre, o decirlo en el chat para que se registre:

- `Ejecuté el quickstart manualmente el AAAA-MM-DD: resultado …`
- `Apruebo la equivalencia automática completa (criterio aprobado, no verificación manual).`
- `Apruebo la equivalencia automática salvo: …`
- `Rechazo la equivalencia: …`
