# T054 · Privacidad y retención antes de atender usuarios reales

**Fecha** · 2026-12-10 · **Estado** · PROPUESTA PARA APROBACIÓN DEL PO. No está aprobada. La activación para usuarios reales sigue bloqueada.

**Base.**

- [Condiciones de Gemini (T048)](preintegracion/condiciones-gemini.md)
- [Dictamen T049](preintegracion/dictamen.md)
- [Excepción EXC-007-01](excepcion-t037.md)
- [Seguridad y privacidad de WasiMaki](../../../docs/02-arquitectura-software/seguridad-y-privacidad.md)

## 1. Condiciones para habilitar a personas reales (todas obligatorias)

| N.º | Condición | Situación actual |
| --- | --- | --- |
| C1 | Servicio de pago del proveedor (Google no usa los datos para mejorar productos), o aceptación expresa y documentada del uso de los datos en el nivel gratuito. | **Pendiente.** Recomendación: nivel de pago con tope de gasto en el proyecto, con autorización separada de facturación. |
| C2 | Audiencia elegible de 18 años o más, según los términos del proveedor. | **Pendiente.** La 001 no acredita la edad. Se propone que el panel de asistencia exija una declaración de mayoría de edad en el perfil cliente, o restringir la asistencia a cuentas verificadas. Es una decisión de producto. |
| C3 | Finalidad: uso como desarrollador con fines profesionales o comerciales, confirmada por el PO o un asesor. | **Pendiente.** |
| C4 | Región: Perú admitido; sin usuarios del EEE, Suiza ni el Reino Unido. | Cumplida documentalmente. |
| C5 | Aviso previo al envío y bloqueo de datos personales (D-703). | Implementado y probado: CA-IA-13 y T031. |
| C6 | D-705 aprobada (T053) y 100 % de los cuatro controles simulados en CI (T038). | Pendiente. |
| C7 | EXC-007-01: las seis observaciones humanas de accesibilidad (NVDA + Firefox, NVDA + Chrome y Narrador + Edge, a 360 y 1366 px) y el desglose P1–P9. | **Pendiente.** Hay que hacerlas antes de habilitar usuarios reales. |

## 2. Inventario de datos que conserva la 007

Según el modelo de datos y la migración `control-asistencia-007`:

| Dato | ¿Personal? | Finalidad |
| --- | --- | --- |
| Descripción original | No se guarda | — |
| Cuerpos del proveedor | No se guardan | — |
| Intento (`catalogo_asistencia_intentos`): demostración, cuenta, `huella_clave`, estado, reserva, generación y tiempos | Contiene el identificador de cuenta | Cuotas por cuenta, idempotencia y circuito |
| `huella_peticion`: HMAC de 32 bytes derivado de la descripción, con separación de dominio | Seudónimo derivado del texto. No es reversible sin la clave del servidor, pero vincula descripciones idénticas. | Detectar la reutilización de una clave con otra descripción |
| Resultado canónico idempotente (alternativas oficiales) | No contiene texto del cliente | Reproducir la misma respuesta |
| Acumulados de la demostración: intentos, coste, pausa | No | Presupuesto D-704 |
| Métricas: resultado, enviado y duración | No (T034) | Operación |

## 3. Propuesta de ciclo de vida (a aprobar)

| Dato | Plazo propuesto | Motivo |
| --- | --- | --- |
| Enlace entre intento y cuenta | 48 h después del intento. Después se anonimiza el identificador de cuenta. | Cubre la ventana de 24 h de D-704 más un margen de diagnóstico. |
| Resultado idempotente | 24 h | Ninguna repetición legítima necesita más. |
| Acumulados de la demostración | Toda la demostración, sin datos personales | Al restaurar no deben reponerse cuotas: la base del presupuesto tiene que preservarse. |
| Métricas agregadas | 90 días | Operación y auditoría de coste. |

La limpieza se implementaría como un proceso periódico. Reutilizaría el patrón de limpieza de la 003 y tendría pruebas propias.

**No se implementa hasta que se apruebe este plazo**, porque la tarea exige la aprobación antes de definir la política.

## 4. Decisión

- [ ] El PO aprueba C1–C3 y el ciclo de vida del apartado 3. Fecha y firma: ____
- [ ] C6 y C7 cumplidas, con su evidencia.

Hasta marcar ambas casillas, la asistencia solo funciona con simuladores o en modo deshabilitado.
