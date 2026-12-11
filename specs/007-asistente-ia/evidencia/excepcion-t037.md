# Excepción EXC-007-01 · Cobertura parcial de la observación con lector de pantalla (T037, CA-IA-15)

**Estado:** aprobada por el PO por escrito el 2026-12-08, antes de aplicarse. **Aplicada** el 2026-12-08 al cerrar T037, una vez aprobada T033 en T040 fase A (`tecnologia/.local/evidencia/007/regresion-001-006.md`). **Alcance:** solo la demostración simulada de la 007.

## Fundamento normativo

- **Constitución, gobernanza:** «Las excepciones DEBEN documentarse y aprobarse antes de aplicarse». La aprobación corresponde al responsable, Anderson Ochoa (PO).
- **CA-IA-15** exige lo siguiente:
  - que «una persona opera los controles con teclado y comprueba los estados con un lector de pantalla»;
  - que se prueben interpretación, selección, edición de filtros, confirmación, corrección, error y búsqueda manual en celular, tableta y computadora;
  - que el recorrido se complete con etiquetas, foco visible y lógico, mensajes perceptibles y sin textos cortados, superposiciones ni desplazamiento horizontal general.
- **SC-705** exige que el 100 % de los recorridos de aceptación de interfaz se complete a 360, 768 y 1366 px, en la matriz de navegadores del proyecto.
- **Lo que esta excepción exime:** la matriz de **seis observaciones humanas** (NVDA + Firefox, NVDA + Chrome y Narrador + Edge, a 360 y 1366 px) y el desglose P1–P9 que fijó la guía de T037 (`guia-t037-lector-pantalla.md`) como forma de acreditar CA-IA-15.

## Qué se exime y qué se acredita

| Requisito | Acreditación |
|---|---|
| Una persona opera con teclado y comprueba estados con un lector de pantalla | **Sí.** El PO, en persona, con NVDA y Google Chrome, con resultado favorable. Confirmó campos, botones, sugerencias, resultados, confirmación de clasificaciones, búsqueda manual con teclado, mensajes de error y advertencias de privacidad, sin inconvenientes. Registro: `tecnologia/.local/evidencia/007/t037-observacion-lector.md`. |
| Recorridos a 360, 768 y 1366 px en la matriz de navegadores (SC-705) | **Sí, automatizado.** `accesibilidad.spec.ts` dio 27/27 en Chromium, Firefox y WebKit a los tres anchos: nombres accesibles, `aria-invalid`, regiones vivas, foco y ausencia de desplazamiento horizontal. Matriz de interfaz US1 y US2: 63/63. |
| Seis observaciones humanas (3 combinaciones × 2 anchos) | **No realizadas: exentas.** Solo existe la observación NVDA + Chrome, sin ancho declarado. |
| Desglose humano P1–P9 (espera P5, aviso de aplicar sin elegir P6, filtros durante la espera P8, presentación P9) | **No consta.** La cobertura automatizada de esos estados sustituye parcialmente al desglose. |

## Justificación

- El alcance es una demostración con datos ficticios y un intérprete simulado, sin usuarios reales.
- La observación humana obligatoria por CA-IA-15 existe y es favorable.
- Los anchos y navegadores de SC-705 están cubiertos por pruebas automatizadas aprobadas.
- El PO decidió no repetir el recorrido.

## Riesgo residual

- **Diferencias entre lectores y navegadores no observadas por una persona.** Es posible que NVDA con Firefox o Narrador con Edge anuncien de otro modo las regiones vivas, como la espera, la alerta de privacidad o el aviso de elegir una alternativa, aunque las pruebas automatizadas verifiquen los atributos ARIA.
- **Experiencia a 360 px con lector no observada.** Afecta al orden de lectura y al foco en la vista de celular.
- **Mitigación:** antes de habilitar la asistencia para usuarios reales (fase 8, T054), repetir la observación humana completa de la guía. La excepción **no se extiende** a esa activación.

## Aplicación

- Con esta excepción, T037 puede cerrarse si se cumplen también sus demás criterios: independencia del adaptador (T033), datos ficticios, pruebas de acceso y privacidad, teclado y lector. T033 depende de la regresión de contratación con ambos adaptadores (T040, fase A).
- La matriz completa de seis observaciones **no se realizó**, y así debe constar en el cierre (T043) y en la trazabilidad (T042).
