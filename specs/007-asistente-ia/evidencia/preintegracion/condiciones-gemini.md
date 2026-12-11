# T048 · Condiciones de uso y tratamiento del nivel gratuito

**Fecha de revisión** · 2026-12-10 · **Estado** · REVISIÓN DOCUMENTAL HECHA. La decisión sobre usuarios reales se trata en T054.

Fuentes:

- [Términos adicionales de Gemini API](https://aistudio.google.com/docs/terms), vigentes desde el 23 de marzo de 2026
- [Retención de interacciones](https://aistudio.google.com/docs/interactions-overview)
- [Regiones](https://aistudio.google.com/docs/available-regions)
- [Precios](https://aistudio.google.com/docs/pricing)
- [Facturación](https://aistudio.google.com/docs/billing)

Revisión documental hecha por el equipo técnico. **No es asesoría legal.**

| Aspecto | Lo que dicen las fuentes | Consecuencia para la 007 |
| --- | --- | --- |
| Finalidad | AI Studio y Gemini API son para desarrolladores que crean con modelos de Google «con fines profesionales o comerciales, no para uso de consumo». | WasiMaki usa la API como desarrollador de un servicio. Que un proyecto académico o de demostración encaje en esa finalidad debe confirmarlo el PO o un asesor. |
| Región | Perú figura entre los países admitidos. Si una aplicación ofrece clientes de la API a usuarios del EEE, Suiza o el Reino Unido, debe usar solo servicios de pago. La página de facturación afirma, en cambio, que ambos niveles están disponibles allí: las fuentes se contradicen. | Para Ayacucho no hay restricción regional. No se prevén usuarios del EEE, Suiza o el Reino Unido. |
| Audiencia | Hay que tener 18 años o más para usar las API, que tampoco pueden usarse en servicios dirigidos a menores o que estos probablemente usen. | **Impedimento para usuarios reales.** La 001 no acredita la mayoría de edad del cliente. Se trata en T054. |
| Tratamiento en el nivel gratuito | Google usa el contenido enviado y las respuestas para mejorar productos. Pueden revisarlo personas. Recomienda no enviar información sensible, confidencial ni personal. | Admisible solo para un **corpus sintético**. No es apto, sin más, para descripciones de clientes reales. |
| Tratamiento en el nivel de pago | Google no usa las solicitudes ni las respuestas para mejorar productos. Las registra durante un periodo limitado para detectar abusos y por obligaciones legales. Pueden almacenarse de forma transitoria en cualquier país. | Es la opción compatible con el uso real, pero exige facturación y una autorización separada. |
| `store:false` | Excluye la interacción del almacenamiento recuperable. Por omisión, `store:true` retiene 1 día en el nivel gratuito y 55 días en el de pago. | El adaptador fija `store:false`. Eso **no** anula el uso para mejora de productos del nivel gratuito ni los registros de seguridad del de pago. |
| Otros | Prohibido el uso clínico. La búsqueda con Google guarda los datos 30 días. | No aplica: el adaptador no usa herramientas ni búsqueda. |

## Aptitud del corpus para D-705

- `corpus-d705.json` (`d705-corpus-v1`) se declara en su campo `naturaleza` como «Casos ficticios, sin datos personales reales».
- La prueba `corpus-d705.spec.ts` comprueba que cada una de las 30 descripciones pasa la validación de entrada y obtiene `apta` en la comprobación local de privacidad (`evaluarPrivacidad`). Forma parte de la regresión unitaria, que pasó 106/106 el 2026-12-10.
- Esa prueba usa la cota del simulador. Con la cota real sin calibrar, las 30 se rechazarían antes del envío (ver [cota-tokens.md](cota-tokens.md)).
- **Solo el corpus sintético es apto** para las ejecuciones autorizadas en el nivel gratuito.

## Separación de decisiones

La retención, la audiencia y el uso con personas reales **no** se deciden aquí. Pasan a T054 ([privacidad-uso-real.md](../privacidad-uso-real.md)).
