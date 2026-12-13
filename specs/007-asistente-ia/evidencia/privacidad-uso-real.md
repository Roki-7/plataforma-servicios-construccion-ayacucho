# T054 · Privacidad y retención antes de atender usuarios reales

**Fecha** · 2026-12-10, con decisiones del PO del 2026-12-11 · **Estado** · D1, D2 y D4 aprobadas; **D3 pendiente de confirmación**. T054 sigue **abierta** y el uso por personas reales sigue **bloqueado** (I-5 abierto).

**Base.**

- [Condiciones de Gemini (T048)](preintegracion/condiciones-gemini.md)
- [Dictamen T049](preintegracion/dictamen.md)
- [Excepción EXC-007-01](excepcion-t037.md)
- [Seguridad y privacidad de WasiMaki](../../../docs/02-arquitectura-software/seguridad-y-privacidad.md)

## 1. Condiciones para habilitar a personas reales (todas obligatorias)

| N.º | Condición | Situación actual |
| --- | --- | --- |
| C1 | Servicio de pago del proveedor (Google no usa los datos para mejorar productos), o aceptación expresa y documentada del uso de los datos en el nivel gratuito. | **D1 aprobada para desarrollo y evaluación (2026-12-11).** `Default Gemini Project` sigue en el nivel gratuito, solo con los casos ficticios del corpus D-705 y las pruebas autorizadas expresamente. Sin descripciones reales, sin facturación ni uso público, y con la búsqueda manual plenamente funcional. **Para personas reales sigue pendiente:** el nivel de pago y sus condiciones de tratamiento requieren una autorización independiente. |
| C2 | Audiencia elegible de 18 años o más, según los términos del proveedor. | **D2 aprobada como requisito de diseño (2026-12-11), sin mecanismo todavía.** Hay que preparar un control de acceso que impida a menores usar Gemini (T067). Durante la evaluación solo se usan cuentas ficticias y datos sintéticos. **Una declaración de mayoría de edad no es, por sí sola, una verificación efectiva.** La 001 no se modifica sin autorización. El uso real sigue bloqueado hasta contar con un mecanismo de cumplimiento adecuado. **2026-12-12:** diseño propuesto en [control-mayoria-edad.md](control-mayoria-edad.md), pendiente de decisión. La evaluación aislada ya rechaza cualquier cuenta no ficticia. |
| C3 | Finalidad: uso como desarrollador con fines profesionales o comerciales, confirmada por el PO o un asesor. | **D3 pendiente de confirmación.** No se declara cumplida. Finalidad, términos y dudas en el apartado 5. |
| C4 | Región: Perú admitido; sin usuarios del EEE, Suiza ni el Reino Unido. | Cumplida documentalmente. |
| C5 | Aviso previo al envío y bloqueo de datos personales (D-703). | Implementado y probado: CA-IA-13 y T031. |
| C6 | D-705 aprobada (T053) y 100 % de los cuatro controles simulados en CI (T038). | **Cumplida (2026-12-12).** CI: T038, ejecución 48875060811, los 4 controles al 100 %. D-705: T052–T053 cerradas, con 20/20 y 9/10 en la ejecución 1 y 19/20 y 9/10 en la ejecución 2, **aceptada** ([evaluacion-d705.md](evaluacion-d705.md)). |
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

## 3. Ciclo de vida aprobado (D4, 2026-12-11) e implementado

| Dato | Plazo aprobado | Cómo se cumple |
| --- | --- | --- |
| Huella de la descripción (`huella_peticion`) | 24 h desde el intento | Se pone a NULL. La misma clave responde «vencida»: ni se reproduce ni se confunde con un conflicto. |
| Resultado repetible | 24 h desde el intento | Se pone a NULL en la misma sentencia. |
| Vínculo con la cuenta (el intento completo) | 48 h desde el intento | Se **elimina** el intento: es el único registro de la 007 que contiene la cuenta. |
| Contadores agregados de la demostración | Hasta `eliminar_en`, fecha definida por demostración | Se eliminan la demostración y sus intentos restantes. La asistencia queda «no disponible»: no se reponen cuotas. Si no se indica fecha al crearla, rigen **180 días**, un valor técnico que **el PO debe confirmar o sustituir**. |
| Métricas técnicas | 90 días | La 007 **no guarda métricas en la base de datos**: se agregan en memoria y se emiten como líneas de registro sin cuenta, sesión, huellas, claves, texto ni respuestas (T034). El plazo de 90 días debe configurarse en el colector de registros de la operación. **Pendiente**: no se ha modificado Azure. |

**Implementación** (sin llamadas a Gemini):

- Migración aditiva `RetencionAsistencia1797000000003` en `retencion-asistencia-007.ts`: `huella_peticion` admite NULL, columna `eliminar_en` e índice por antigüedad.
- Proceso `RetencionAsistencia007` en `persistencia/retencion-asistencia-007.ts`. Se arranca cada 900 s en la composición `oferta-007` mediante `iniciarRetencion007`, en cualquier modo, también deshabilitado. Sin la migración no hace nada.
  - El retraso máximo entre el vencimiento de un plazo y la limpieza es el intervalo: **≤ 15 min**.
  - Si el backend está detenido, los datos vencidos se eliminan en la primera pasada al arrancar de nuevo.
- **Ejecuciones simultáneas y reintentos:** lotes reclamados con `FOR UPDATE SKIP LOCKED` y sentencias idempotentes. La eliminación de una demostración bloquea su fila igual que la admisión.
- **Otros módulos:** solo toca `catalogo_asistencia_intentos` y `catalogo_asistencia_demostraciones`.
- **Huellas:** HMAC-SHA-256 con la clave HMAC activa del servidor (`config.hmac`), separación de dominio y la cuenta y la demostración en el mensaje. Sin la clave, un ataque de diccionario no reproduce la huella. Ya era así: no hizo falta cambiarlo.
- **Supresión por cuenta:** `suprimirCuenta` desvincula de inmediato los intentos de una cuenta (cuenta sustituida por el UUID nulo) y retira huellas y resultados. No repone cuota global ni presupuesto.
  - **La 001 no tiene hoy eliminación de cuentas.** Conectarla exige autorizar un cambio en la 001 (T068).
  - Mientras tanto, el plazo de 48 h es el límite máximo.
- **Registros:** la pasada solo informa tres conteos (`Retención periódica 007: {...}`), y solo cuando hubo cambios. Los errores no se registran.
- **Pruebas:** unidad `retencion.spec.ts` 6/6 e integración `retencion.spec.ts` 9/9 con PostgreSQL desechable. Dos mutaciones (plazo de 48 h cambiado a 24 h y guarda de huella retirada eliminada) fueron detectadas.

## 4. Decisión

- [x] **D1** (nivel gratuito solo para desarrollo y evaluación con datos ficticios). PO, 2026-12-11.
- [x] **D2** como requisito de diseño. PO, 2026-12-11. Mecanismo pendiente (T067).
- [ ] **D3**: finalidad profesional o comercial. **Pendiente de confirmación** (apartado 5).
- [x] **D4**: ciclo de vida del apartado 3. PO, 2026-12-11. Implementado y probado. Quedan pendientes la fecha de eliminación de la demostración real y los 90 días en el colector.
- [ ] C1 para personas reales: nivel de pago o aceptación expresa, con autorización independiente.
- [ ] C2 con un mecanismo de cumplimiento adecuado (T067).
- [ ] C6 y C7 cumplidas, con su evidencia. *2026-12-12:* **C6 cumplida**; **C7 pendiente**: las seis observaciones de EXC-007-01.

**T054 no se cierra** y no se emite dictamen favorable para uso real mientras quede una casilla sin marcar. Hasta entonces la asistencia solo funciona con simuladores o en modo deshabilitado, y Gemini solo con el corpus ficticio y una autorización expresa.

## 4 bis. Estado en el cierre académico (D-706, 2026-12-12)

**T054 queda DIFERIDA para uso real. No se cierra.**

| Implementado y probado | Pendiente para personas reales |
| --- | --- |
| D-703: bloqueo de datos personales antes del envío y aviso previo (C5) | D3: confirmación jurídica de la finalidad |
| D4: retención de 24 h y 48 h, retención por demostración y supresión por cuenta disponible | C1: nivel de pago o aceptación expresa |
| Registros y métricas sin cuenta, texto ni claves (T034 y T036) | C2: mecanismo de mayoría de edad (T067, solo diseñado) |
| C4: región; C6: CI y D-705 aceptadas | C7: las seis observaciones de accesibilidad |
| D1: Gemini solo con el corpus ficticio, ya agotado | Los 90 días en el colector de Azure y la fecha de borrado de la demostración (180 días sin aprobar). T068. |

## 5. Finalidad (D3): pendiente de confirmación

**Declaración del PO (2026-12-12).** La finalidad del proyecto es desarrollar y validar académicamente un prototipo de plataforma de intermediación de servicios de construcción, con una aplicación profesional o comercial prevista.

- Con esta declaración, el PO aprobó el dictamen limitado para la evaluación técnica D-705 con datos ficticios ([dictamen-evaluacion-academica.md](preintegracion/dictamen-evaluacion-academica.md)).
- **No es una confirmación jurídica definitiva** de que el uso cumpla los términos de Google. Las dudas de abajo siguen abiertas para el uso con personas reales.
- D3 **no se marca como cumplida** y T054 sigue abierta.

**Finalidad exacta.**

- WasiMaki es un **proyecto académico**. Construye una plataforma de intermediación de servicios de construcción para Ayacucho (Perú).
- El asistente usa Gemini API desde el servidor de WasiMaki. Su única función es proponer clasificaciones del catálogo a partir de la descripción de un trabajo. El cliente las confirma y la búsqueda la hace WasiMaki.
- Hoy no hay usuarios reales, ingresos ni facturación.

**Términos aplicables** (revisión documental de T048, **no es asesoría legal**):

- Términos adicionales de Gemini API, vigentes desde el 23 de marzo de 2026: servicio para desarrolladores que crean con modelos de Google «con fines profesionales o comerciales, no para uso de consumo».
- Edad mínima de 18 años, y prohibición de usarlo en servicios dirigidos a menores o que estos probablemente usen.
- Nivel gratuito: Google usa el contenido para mejorar sus productos y puede revisarlo una persona.

**Dudas pendientes de confirmación** por el PO o un asesor:

1. ¿Un proyecto académico sin actividad comercial cuenta como uso «profesional»?
2. ¿Quién es el desarrollador titular: la cuenta personal del PO o una institución? ¿Exige eso aceptar los términos en nombre de una institución?
3. ¿Mostrar el asistente a evaluadores o a terceros, aunque sea con datos ficticios, cambia la calificación?
4. ¿Un servicio de intermediación abierto a clientes finales es uso del desarrollador, o se acerca al «uso de consumo» que los términos excluyen?
5. Si la respuesta a la 1 es negativa, ¿qué alternativa se elige: nivel de pago a nombre de una entidad, otro proveedor o mantener solo simuladores?

**I-5 sigue abierto** mientras D3 y C2 para uso real no estén resueltos.
