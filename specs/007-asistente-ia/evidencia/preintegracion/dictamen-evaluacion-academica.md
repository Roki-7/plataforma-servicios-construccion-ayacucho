# T049 (ámbito limitado) · Dictamen para la evaluación académica D-705 con datos ficticios

**Fecha** · 2026-12-12 · **Estado** · **APROBADO POR EL PO el 2026-12-12, solo para la evaluación técnica con datos ficticios** (§5).

**Veredicto técnico propuesto** · **HABILITABLE PARA LA EVALUACIÓN ACADÉMICA**, con las condiciones del §3 y solo después de la autorización expresa del PO para las 60 llamadas (T052).

- **No habilita** el uso por personas reales.
- **No modifica** el [dictamen general](dictamen.md), que sigue en **NO HABILITABLE** para usuarios reales mientras I-5 siga abierto.

## 1. Alcance

| Incluido | Excluido |
| --- | --- |
| Las dos ejecuciones D-705 (T052): 30 casos ficticios del corpus `d705-corpus-v1` × 2 = **60 envíos** | Personas reales, descripciones reales y cuentas de la 001 |
| La composición aislada `evaluacion-aislada-007.ts` (T051 limitada), en local y fuera de CI | La aplicación desplegada, Azure, producción y CI |
| `Default Gemini Project`, nivel gratuito sin facturación (D1) | Activar facturación o el nivel de pago |
| El modelo `gemini-3.5-flash-lite` con la configuración fijada por la huella de la evaluación | Cambios de modelo, instrucciones, esquema, corpus o expectativas |

## 2. Comprobaciones

| Comprobación | Estado para este ámbito | Evidencia |
| --- | --- | --- |
| I-1 · Cuotas (T044) | Resuelta: 15 RPM / 250 000 TPM / 500 RPD. La evaluación usa ≤ 10/min y 60 envíos, el 12 % del RPD. | [cuotas.md](cuotas.md) |
| I-2 · Revisión de la API (T045) | Resuelta: `v1/interactions` 200 `completed` | [revision-api.md](revision-api.md) |
| I-3 · Cota D-704a (T047) | Resuelta. La composición se niega a arrancar sin una cota acreditada para el catálogo completo. Cada caso se detiene si el uso real supera la cota. | [cota-tokens.md](cota-tokens.md) |
| I-4 · Lista cerrada | Resuelta (opción A) | [decision-i4.md](decision-i4.md) |
| I-6 · Modelo | Resuelta | [modelo-y-calibracion.md](modelo-y-calibracion.md) |
| T046 · Custodia de la clave | La clave solo se lee de una variable temporal de la consola y se borra del entorno al leerla. No se registra. La evidencia se comprueba sin clave. | [custodia-clave.md](custodia-clave.md); prueba «evidencia sin descripciones ni clave» |
| **I-5 · Condiciones de uso** | **Cubierta para este ámbito**, con la reserva de D3:<br>• **D1:** nivel gratuito solo con el corpus ficticio.<br>• **D2:** ninguna persona real usa Gemini; solo cuentas ficticias, impuesto en el código.<br>• **D3:** la finalidad sigue **pendiente de confirmación**. | [privacidad-uso-real.md](../privacidad-uso-real.md), [control-mayoria-edad.md](../control-mayoria-edad.md) |
| T050 · Contrato del adaptador | 33/33 con transporte simulado (2026-12-12) | `test/contract/asistente-ia/gemini-interactions.spec.ts` |
| Procedimiento T051–T053 | Verificado con simuladores: 18/18 pruebas, 4/4 mutaciones detectadas y 4 escenarios de la orden real | [evaluacion-d705.md](../evaluacion-d705.md) §4 |

## 3. Condiciones del dictamen limitado

1. **Autorización expresa del PO** para las 60 llamadas, con la huella de la evaluación: `AUTORIZO_EVALUACION_D705_007=cbd225824f27952181ac091fcd06c0cfad0b52864eb42126e0db7199ed25afc3`.
   - Sin ella, la herramienta se niega antes de leer la clave. Comprobado el 2026-12-12.
2. **D3:** al autorizar, el PO deja constancia de que asume, para este ámbito académico, la duda pendiente sobre la finalidad (§5 de `privacidad-uso-real.md`), o la resuelve antes.
3. Ejecución **en local**, con `WASIMAKI_ESPECIFICACION=007` y sin variables de Azure, identidad administrada ni CI. La composición lo comprueba.
4. `CONFIRMO_SIN_FACTURACION_007=si` y `CONFIRMO_PROYECTO_007=Default Gemini Project`, después de comprobarlo en AI Studio.
5. Las salvaguardas de la herramienta, que no se desactivan:
   - cupo total de 60;
   - cada ejecución una sola vez por huella;
   - marca previa al primer envío;
   - bloqueo de simultaneidad;
   - ≤ 10 envíos por minuto;
   - detención ante un 4xx, un uso mayor que la cota o 3 fallos seguidos.
6. La reserva del contraste (1 de 5) **no se usa** para la evaluación.

## 4. Lo que este dictamen no cambia

- `configurarAsistencia007` sigue rechazando el modo real. Ninguna pieza de la aplicación importa la composición aislada, y la prueba lo comprueba.
- Para personas reales siguen pendientes:
  - D3;
  - C1 (nivel de pago);
  - C2 con mecanismo (T067);
  - T053;
  - C7;
  - T068.
- Azure y la configuración de retención no se tocan. La fecha de eliminación de la demostración (180 días por omisión) sigue **sin aprobar**.

## 5. Firma

- [x] El PO aprueba este dictamen limitado para la evaluación académica D-705. **PO, 2026-12-12.**
  - **Autorización:** como máximo **60 interacciones acumuladas** con `gemini-3.5-flash-lite` en `Default Gemini Project`, nivel gratuito sin facturación. Solo los 30 casos ficticios, en dos ejecuciones independientes, sin reintentos automáticos y con ≤ 10 solicitudes por minuto y D-704a.
  - **Restricciones:** no se usa la interacción de reserva de los contrastes y no se modifican las expectativas del corpus.
  - **Orden:** la segunda ejecución empieza solo después de revisar con el PO los resultados de la primera.
  - **T051:** el adaptador real solo se usa desde la herramienta local de evaluación. Sin conexión al frontend público ni cambios en Azure.
  - **D3 para este ámbito:** el PO declara la finalidad (`privacidad-uso-real.md` §5). Queda documentada como **declaración del PO**, no como confirmación jurídica definitiva del cumplimiento de los términos de Google.
  - El dictamen de uso real sigue en **NO HABILITABLE**.

## 6. Resultado (2026-12-12)

- Se usaron las **60** interacciones autorizadas, ninguna más. Se cumplieron todas las condiciones del §3.
- Resultados:
  - ejecución 1: 20/20 y 9/10;
  - ejecución 2: 19/20 y 9/10;
  - **T053 aceptada** ([evaluacion-d705.md](../evaluacion-d705.md) §6).
- La reserva del contraste sigue intacta.
- No se activó facturación ni se tocó Azure.
- La autorización queda agotada: la herramienta rechaza cualquier llamada adicional.
