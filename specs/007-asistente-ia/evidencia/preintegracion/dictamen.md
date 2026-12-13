# T049 · Dictamen previo de integración de Gemini

**Fecha** · 2026-12-10, actualizado el 2026-12-11 · **Dictamen provisional** · **NO HABILITABLE.** Gemini sigue deshabilitado y `configurarAsistencia007('gemini')` lanza un error.

La tarea sigue abierta. **T044, T045, T046, T047 y T048 ya están cerradas** (2026-12-11).

Para poder emitir un dictamen favorable falta:

- resolver **I-5** (T054);
- obtener la autorización expresa de integración (T051).

**2026-12-12 · Dictamen limitado aparte.** Para la evaluación académica D-705 con datos ficticios hay una propuesta de dictamen separada, **pendiente de firma del PO**: [dictamen-evaluacion-academica.md](dictamen-evaluacion-academica.md). No cambia este dictamen, que sigue en **NO HABILITABLE para usuarios reales** mientras I-5 siga abierto.

**2026-12-12 · Cierre académico (D-706).**

- La 007 se cierra con alcance académico, con un dictamen propio en [cierre-academico.md](../cierre-academico.md) §6.
- **Este dictamen general sigue siendo el de uso real y sigue en NO HABILITABLE.**
- T049 queda diferida para uso real.

**2026-12-12 · D-705 completada.** El PO aprobó el dictamen limitado. T052 y T053 están cerradas: ejecución 1 con 20/20 y 9/10, ejecución 2 con 19/20 y 9/10, **aceptada** ([evaluacion-d705.md](../evaluacion-d705.md)).

Esto acredita la **calidad técnica** del candidato con el corpus ficticio. **No cambia este dictamen**, que sigue en **NO HABILITABLE** para personas reales. Siguen abiertos:

- I-5: D3 sin confirmación jurídica, y C1 y C2 para personas reales (T067);
- C7 (accesibilidad, EXC-007-01);
- T068.

Además falta una autorización operativa aparte. Gemini sigue desconectado de la aplicación.

## Estado de las comprobaciones

| Comprobación | Estado | Evidencia |
| --- | --- | --- |
| T044 · Cuotas del proyecto | **Cerrada (2026-12-10)**: 15 RPM, 250 000 TPM y 500 RPD; nivel gratuito sin facturación; tope global de 10/min añadido | [cuotas.md](cuotas.md) |
| T045 · Revisión de la API y modelo | **Cerrada (2026-12-11)**: `v1/interactions` respondió 200 `completed` en el proyecto, sin `Api-Revision` | [revision-api.md](revision-api.md) |
| T046 · Custodia de la clave | Verificada en diseño y pruebas | [custodia-clave.md](custodia-clave.md) |
| T047 · Cota de 2 048 tokens (D-704a) | **Cerrada (2026-12-11)**: acreditada; la cota supera el uso real en C1 (1 538 frente a 136), C3 (1 941 frente a 226) y C2 (584 frente a 136) | [cota-tokens.md](cota-tokens.md) |
| T048 · Condiciones | Revisión documental hecha | [condiciones-gemini.md](condiciones-gemini.md) |
| T050 · Contrato del adaptador | 30/30 con transporte simulado y lista cerrada; 6/6 mutaciones detectadas | `test/contract/asistente-ia/gemini-interactions.spec.ts` |
| I-4 · Lista cerrada (opción A) | Implementada y verificada con simuladores | [decision-i4.md](decision-i4.md) |

## Impedimentos

| N.º | Impedimento | Quién lo resuelve |
| --- | --- | --- |
| I-1 | **RESUELTO (2026-12-10).** Cuotas verificadas por el PO y compatibles con D-704a más el tope de 10/min. | [cuotas.md](cuotas.md) |
| I-2 | **RESUELTO (2026-12-11).** `v1/interactions` con `gemini-3.5-flash-lite` respondió 200 `completed` en el proyecto, sin `Api-Revision` (diagnóstico C1). | [revision-api.md](revision-api.md) |
| I-3 | **RESUELTO (2026-12-11).** Cota acreditada con C1, C3 y C2 (T047). Historial: la cota de entrada no estaba acreditada para el catálogo completo. Fase 1 (`countTokens`) hecha el 2026-12-10: propuesta provisional con cota de 1 538 para los casos D-705. Como `countTokens` no cuenta el esquema, falta contrastar con ≤ 5 interacciones reales. 2026-12-11: C1 dio 136 tokens informados, frente a una cota de 1 538; el uso informado no incluye el esquema. Faltan C3 (entrada máxima) y C2. El modo `contraste-c3-c2` está preparado (T065), pero su ejecución no está autorizada. | Autorización del PO para las interacciones ([modelo-y-calibracion.md](modelo-y-calibracion.md) §7 y §9) |
| I-4 | **RESUELTO (2026-12-10).** El PO aprobó la opción A. Se aplica la enmienda D-704a. | [decision-i4.md](decision-i4.md) |
| I-5 | **ABIERTO (2026-12-11).** Términos: mayoría de edad de la audiencia y finalidad profesional o comercial. D1 limita Gemini al corpus ficticio y a pruebas autorizadas. D2 está aprobada como requisito, pero sin mecanismo (T067). **D3 (finalidad) está pendiente de confirmación.** D4 (retención) está implementada. No es habilitable para uso real. | T054, [privacidad-uso-real.md](../privacidad-uso-real.md) §4–§5 y asesoría del PO |
| I-6 | **RESUELTO (2026-12-10).** El PO eligió `gemini-3.5-flash-lite`, sin fecha de retiro anunciada. | [modelo-y-calibracion.md](modelo-y-calibracion.md) |

### I-4 · Nombres oficiales frente a los límites de tokens (histórico: resuelto con la opción A)

- **El problema.**
  - El resolvedor (D-702) acepta una sugerencia solo si su nombre coincide, normalizado, con un nombre oficial vigente.
  - El corpus D-705 espera subcategorías con nombres largos y específicos, como «Instalación de aparatos sanitarios y griferías».
  - Las instrucciones no incluyen el catálogo: los 63 nombres de las ondas 1 y 2 suman unos 2 750 caracteres y no caben en 1 024 tokens junto con instrucciones, esquema y texto.
  - Sin ver los nombres oficiales, es improbable que el modelo los reproduzca exactamente. **Es probable no alcanzar 18/20.** Es un riesgo razonado, no una medición.
- **Opciones para el PO.** Cualquiera de ellas exige repetir T047 y aplicar D-705 sin cambiar sus expectativas.
  - **A.** Enviar los nombres vigentes como `enum` del campo `nombre` del esquema. La API admite `enum`. Previsiblemente supera 1 024 tokens: exige **enmendar D-704**, en el límite de entrada y en la reserva de coste. Por ejemplo, con 2 048 tokens de entrada la reserva sería de 0,000896 US$ por intento, y el corte de US$2 llegaría antes de los 3 000 intentos.
  - **B.** Usar una tabla local y versionada de sinónimos o términos cotidianos asociados a los nombres oficiales, aplicada por WasiMaki antes de resolver. No consume tokens. Exige mantenimiento y revisar D-702, porque la traducción la haría WasiMaki y no el modelo.
  - **C.** Pedir al modelo solo la categoría raíz (14 nombres, que caben) y dejar que el cliente elija la subcategoría. Cambia las expectativas de las claras de D-705: requiere aprobar un corpus v2. Las expectativas actuales no se tocan.
- **Recomendación técnica.** A, si la enmienda de D-704 es aceptable, porque mantiene la autoridad del catálogo y el modelo elige entre valores cerrados. En otro caso, B.

## Conclusión

1. **No se habilita Gemini.** El adaptador (`gemini-interactions-007.ts`) existe y está probado, pero **no está conectado** a la composición.
2. Antes de T051 hacen falta:
   - I-1, I-2, I-3, I-4 e I-6 ya están resueltos; queda **I-5** (T054);
   - la autorización expresa de integración del PO.
3. Antes de T052 hacen falta:
   - la autorización expresa de llamadas reales;
   - mantener la facturación desactivada salvo autorización aparte;
   - D-704 activo con los topes más restrictivos de T044.
4. Antes de usuarios reales hacen falta T053, T054 y EXC-007-01: las seis observaciones de lector de pantalla.
