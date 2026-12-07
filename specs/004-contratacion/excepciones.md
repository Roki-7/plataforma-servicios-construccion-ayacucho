# Excepciones y diferimientos de la 004 · Contratación

Este documento lista lo que la 004 **no entrega** y a quién corresponde cerrarlo. Ningún diferimiento se presenta como cumplido: donde el criterio de aceptación no se satisface, se dice. Fuente: `spec.md` (§ Diferimientos D-01 a D-05) y `plan.md` (riesgos R-004-01 a R-004-04). Estado actualizado el 2026-12-02 con la implementación en el árbol de trabajo (sin commit).

| Id | Alcance diferido | Criterio de aceptación | Razón | Quién lo cierra |
|---|---|---|---|---|
| **D-01** | RF20 parcial: **aceptación directa**, sin confirmación del prestador y con `CONFIRMADA` desde el inicio. | **No satisfecho.** No se declara cumplido. | No existe la «disponibilidad confirmada» como dato (RF06 la define declarativa y sin reserva); sin ella no hay forma verificable de aceptar sin confirmación. En la 004 toda contratación pasa por `EN_CONFIRMACION` y exige la respuesta del prestador. | Una funcionalidad futura que defina cómo se comprueba la disponibilidad (decisión del PO). No tiene número asignado todavía. |
| **D-02** | RF22 y HU13 parciales en 004 (entrega, visualización y lectura de avisos). | La 004 registra el aviso `REGISTRADO` por destinatario, con identificadores y en la misma transacción del negocio (FR-417). | La composición de 004 cubre el registro del aviso. | La 006 aporta la entrega, bandeja y lectura. PR15 se verificó localmente mediante integración, recuperación EQ-08 y navegador con SMTP detenido. [Estado de 006](../006-notificaciones/implementation-status.md). |
| **D-03** | RF26 y HU16 parciales: **seguimiento** de la contratación. | **Parcial.** Solo los estados `EN_CONFIRMACION`, `CONFIRMADA`, `RECHAZADA`, `VENCIDA` y `CANCELADA` y sus transiciones. | Las demás transiciones (en ejecución, terminada, etc.) y el seguimiento dependen de pagos y documentos. | Funcionalidades **005**, **010** y **011**. |
| **D-04** | RF23–RF25: **resumen descargable, documento y cambios de condiciones**. | **No satisfecho.** | Requieren generación de documentos y reglas de cambio de condiciones fuera del alcance. La pantalla de detalle solo muestra los términos aceptados (instantánea inmutable). | Funcionalidad **009**. |
| **D-05** | RF33: **cancelación de una contratación confirmada**. | **No satisfecho.** | La 004 cancela solo selecciones pendientes (retiro del cliente, edición relevante o cierre de la solicitud). Una contratación `CONFIRMADA` es terminal en esta funcionalidad. | Funcionalidad **011**. |

## Riesgos aceptados

| Id | Riesgo | Mitigación en la 004 | Estado real |
|---|---|---|---|
| R-004-01 | Sin entrega de avisos, un prestador puede no ver a tiempo una selección pendiente. | «Mis contrataciones» destaca el plazo y las acciones; el estado se ve en «Mis cotizaciones»; los avisos quedan registrados. | **Aceptado** hasta la 006. |
| R-004-02 | Muchos cambios en la 003. | Cambios aditivos; la regresión completa de la 003 es la puerta; las pruebas modificadas se listan en `implementation-status.md`. | Verificado con regresión (ver estado de implementación). |
| R-004-03 | El respaldo y la restauración selectiva de la 003 no cubren las tablas de la 004. | Las tablas de la 004 viven en la misma base y quedan cubiertas **solo** por el respaldo completo de base de datos. **Se declara que no se restauran selectivamente.** | **Aceptado y declarado.** La verificación de que no rompe la restauración de la 003 consta en `implementation-status.md` (T076); además `respaldo-restauracion-004.spec.ts` demuestra que el volcado completo incluye las tablas de la 004 y que restaurarlo las deja idénticas, con disparadores e índices (cierre técnico, §8). La restauración selectiva sigue sin existir. |
| R-004-04 | Aborto nativo intermitente de Node en Windows. | Repetir y registrar. | Sin ocurrencias atribuibles a la 004 hasta ahora. |

## Lo que sigue pendiente de decisión del PO

- Si el certificado de pruebas local de la 003 y su CA caducan el 2026-12-26, hay que renovarlos antes de repetir la matriz de navegadores después de esa fecha (no es de la 004; se anota por trazabilidad operativa).
