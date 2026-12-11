# T047 · Cota local de tokens de entrada (D-704a: 2 048)

**Fecha** · 2026-12-10, actualizado el 2026-12-11 · **Estado** · **Acreditada (2026-12-11, T047 cerrada).** La cota se contrastó con 3 interacciones reales autorizadas: C1, C3 y C2. Implementada con la lista cerrada de I-4 ([decision-i4.md](decision-i4.md)).

- **Fase 1 de calibración hecha** (T061): las etiquetas, las instrucciones y el esquema están medidos con `countTokens`.
- **No acreditada:** `countTokens` no cuenta el esquema de salida, así que falta el contraste con interacciones reales ([modelo-y-calibracion.md](modelo-y-calibracion.md) §7).
- **Contraste real C1 (2026-12-11).** `total_input_tokens` = 136, frente a una cota de 1 538, con el catálogo completo de 85 etiquetas en el `enum`. El uso informado **no incluye el esquema**: M04, sin esquema, dio 135.
  - La cota sigue contando el esquema: Vertex AI documenta que el esquema cuenta para el límite de entrada, y su facturación no está determinada.
  - Falta contrastar la entrada máxima (C3, cota 1 941) y la selección por categorías (C2). Ver [modelo-y-calibracion.md](modelo-y-calibracion.md) §9.4 y §10.
- **Contraste completo (2026-12-11).**

  | Caso | Uso informado | Cota |
  |---|---|---|
  | C1 | 136 | 1 538 |
  | C3, entrada máxima | 226 | 1 941 |
  | C2 | 136 | 584 |

  - La cota supera el uso real en todas. C2 − C1 = 0 confirma que el uso informado no incluye el esquema.
  - `cotaAcreditada` es `true` para el catálogo vigente con la calibración derivada (prueba local).
  - **Riesgo residual documentado.** No consta si Google factura el esquema o lo cuenta en el TPM. La cota lo incluye medido como texto, así que, si se contara, quedaría cubierto según esa medición.
  - **La calibración se carga en el adaptador solo con T051**, que requiere autorización.
  - Ver [modelo-y-calibracion.md](modelo-y-calibracion.md) §9.6.

**Precisión sobre el límite.**

- La enmienda **D-704a** fija **2 048 tokens de entrada** totales: instrucciones, esquema con la lista cerrada y texto.
- La salida sigue en **256 tokens**, incluido el razonamiento.
- El valor anterior, 1 024, no admitía la lista cerrada ([spec.md](../../spec.md), Session 2026-12-10).

## Por qué no hay un contador exacto

- Google no publica un tokenizador local para `gemini-3.5-flash-lite` (ni para el 3.1). La documentación solo ofrece una aproximación: 1 token equivale a unos 4 caracteres ([Tokens](https://aistudio.google.com/docs/tokens)).
- `countTokens` es remoto. No se factura ni consume cuota de inferencia ([página de facturación](https://aistudio.google.com/docs/billing)), pero requiere la clave. R-703 lo descarta por solicitud; sí se propone una sola vez, para calibrar.

## Cota implementada

Archivo: `tecnologia/backend/src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.ts`.

```
cota = base + envoltura(64) + Σ coste(etiqueta) + cotaTexto(texto)
```

- **Supuesto.** El tokenizador es de subpalabras con respaldo por bytes, así que cada token cubre al menos un byte UTF-8.
- **Texto.**
  - Se toma el máximo entre NFC y NFKC.
  - Cada espacio cuenta como el marcador de 3 bytes.
  - Se suma 1 token por el prefijo.
- **Base** (instrucciones y esqueleto del esquema sin la lista).
  - Sin calibrar, se aplica la misma regla.
  - Con calibración, se usa `tokensBase`, solo si la huella SHA-256 de instrucciones y esqueleto coincide: `439c63031edf263634ddafd5e86e1ef3a554714f6e59538e51fb281012435800`.
  - Si cambia una coma de las instrucciones, la calibración deja de aplicarse.
- **Etiqueta.**
  - Calibrada: `tokensPorEtiqueta[e] + margenPorEntrada`.
  - Sin calibrar: la cota por bytes de su forma JSON + 1.
- **Validación.**
  - El caso de uso selecciona la lista que cabe: completa o progresiva por categorías.
  - Si no cabe ninguna, responde 503 o, si el texto es la causa, 422 `LIMITE_ENTRADA_INTERPRETACION`. En ambos casos rechaza antes de admitir: no reserva cuota ni hace llamadas.
  - El adaptador rechaza además cualquier respuesta con `usage.total_input_tokens` mayor que 2 048.

## Resultados (Node 24.15, sin red, catálogo de referencia D-705)

| Medición | Cota por bytes | ~4 c/token |
| --- | --- | --- |
| Instrucciones | 655 | 125 |
| Esqueleto | 433 | 108 |
| Lista completa (85 nombres) | 4 633 | 941 |
| Solo categorías (14) | 665 | 137 |
| Total: lista completa + texto más largo del corpus | 5 978 (> 2 048) | 1 259 (≤ 2 048) |
| Total: categorías + texto más largo del corpus | 1 939 (≤ 2 048) | — |

**Consecuencias.**

- **Sin calibrar**, la selección progresiva envía solo las categorías: la cota está garantizada, pero no hay subcategorías.
- Con la calibración y la estimación oficial, cabe el catálogo completo.

**Pruebas.**

- `test/unit/asistente-ia/cota-tokens-gemini.spec.ts`: **16/16**. Cubre NFC/NFD/NFKC, emoji, espacios Unicode, quechua, monotonía, peor caso de 500 caracteres, huella, calibración inválida (incluido el modelo vacío) o ajena y la medición de referencia.
- `test/unit/asistente-ia/calibracion-tokens.spec.ts`: **11/11**. Cubre la herramienta de calibración con transporte simulado.
- `test/unit/asistente-ia/vocabulario-cerrado.spec.ts`: **16/16**. Cubre selección completa y progresiva y el caso sin cabida.
- `test/contract/asistente-ia/gemini-interactions.spec.ts`: **30/30**. Un catálogo que no cabe da 503 sin tráfico, y un uso real mayor que 2 048 se rechaza.

## Herramienta de calibración (fase 1 autorizada el 2026-12-10)

`tecnologia/backend/scripts/calibrar-tokens-007.ts` (núcleo en `scripts/calibracion-tokens-007.ts`). Detalle en [modelo-y-calibracion.md](modelo-y-calibracion.md).

- Ejecuta 90 `countTokens`: instrucciones, esqueleto, lista completa, las 85 etiquetas y 2 solicitudes completas (sin esquema y con esquema), en ese orden.
- La propuesta es **provisional**: `tokensBase` = (instrucciones + esqueleto + 64) × 1,10; tokens por etiqueta medidos; margen por entrada derivado de lista − Σ etiquetas.
- `efectoEsquema` = M05 − M04. Si vale 0, `countTokens` no contó el esquema y el contraste con interacciones es imprescindible.
- La calibración incluye `modelo`; el adaptador rechaza una calibración de otro modelo.

## Procedimiento de cierre (requiere autorización)

Ver [decision-i4.md](decision-i4.md) §5. En resumen:

1. Ejecutar `countTokens` por etiqueta y para la base.
2. Hacer como máximo 5 interacciones de contraste.
3. Registrar `CalibracionVocabulario007` con la huella vigente.
4. Comprobar que la cota calibrada es mayor o igual que el uso real.

T047 se cerró el 2026-12-11 con el procedimiento completado: el paso d se hizo con 3 interacciones y la quinta quedó de reserva por decisión del PO.
