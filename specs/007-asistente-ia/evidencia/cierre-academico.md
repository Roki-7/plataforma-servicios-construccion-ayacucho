# D-706 · Cierre académico de la 007 — Asistente de Inteligencia Artificial

**Fecha** · 2026-12-12 · **Decisión** · D-706, aprobada por escrito por el PO, Anderson Ochoa, el 2026-12-12 · **Estado** · **CIERRE ACADÉMICO APROBADO por el PO el 2026-12-12**

**Veredicto**

| Ámbito | Veredicto |
| --- | --- |
| Alcance académico | **TERMINADO** |
| Uso con personas reales | **NO HABILITABLE** |

## 1. Decisión y justificación

**Decisión.** La 007 se cierra con alcance académico:

- búsqueda asistida verificada con simuladores;
- integración real con Gemini verificada solo en un entorno local aislado con datos ficticios.

La atención a personas reales con Gemini queda **diferida**: no se implementa ni se activa en esta entrega.

**Motivos.**

- WasiMaki es un prototipo académico sin usuarios reales, ingresos ni facturación (finalidad declarada por el PO, `privacidad-uso-real.md` §5).
- Los requisitos pendientes para uso real dependen de decisiones externas al desarrollo:
  - confirmación jurídica de la finalidad (D3);
  - nivel de pago y facturación (C1);
  - mecanismo de verificación de edad (T067);
  - cambios en la 001 (T068);
  - configuración de Azure.

**Alternativa descartada.** La ruta completa hacia usuarios reales, recogida en el informe del 2026-12-12: exige autorizaciones de facturación, Azure y la 001 que no forman parte del proyecto académico.

**Conformidad con Spec Kit y la constitución.**

- La constitución **no cambia**: no es una enmienda.
- D-706 es una decisión de alcance de la especificación, aprobada por el responsable antes de aplicarse, como exige la gobernanza.
- No contradice los requisitos:
  - la especificación ya dejaba la activación con usuarios reales fuera de la aceptación («Assumptions»: «Para activar la asistencia con usuarios reales siguen pendientes…»);
  - SC-707 se definió para la demostración.
- No se cambia ningún resultado de prueba ni ninguna expectativa del corpus, y no se marca como implementado lo que solo está diseñado.

**Impacto:**

- `spec.md`: estado, sesión de aclaraciones y sección D-706.
- `tasks.md`: estado de T049, T051, T054, T067 y T068.
- Evidencias de privacidad, edad y dictamen, y trazabilidad.
- Sin impacto en contratos, datos, código, pruebas, la 001–006 ni Azure.

## 2. Funcionalidades terminadas (alcance académico)

| Funcionalidad | Requisitos | Evidencia principal |
| --- | --- | --- |
| Interpretación de necesidades en lenguaje cotidiano, con un máximo de 3 alternativas | HU06, RF11, FR-701 a FR-704, US1 | `us1.md`; contrato e integración 007 |
| Validación contra el catálogo vigente y lista cerrada (I-4); T066 | D-702, FR-704 | `vocabulario-cerrado` 9/9; `catalogo-y-confirmacion` 16/16 |
| Confirmación explícita antes de aplicar filtros | CA-IA-04 a CA-IA-08 | `confirmacion`; navegador 63/63 |
| Búsqueda manual siempre disponible | US2, SC-703 | `degradacion` 13/13; control SC-707 en CI |
| Privacidad previa al envío (D-703) y registros sin datos personales | US3, SC-704, CA-IA-13/14/16/17 | `privacidad-y-salida` 29/29; T036 |
| Cuotas, presupuesto (D-704/D-704a), circuito y tope global de 10/min | US2, PR08 | `cuotas-y-circuito` 24/24; `admision-postgres` 9/9 |
| Retención automática (D4) | T054, D4 | Unidad `retencion` 6/6; integración `retencion` 9/9 |
| Adaptador sustituible (PR05) | SC-706, CA-IA-19 | `sustitucion-adaptador` 12/12; T033 en CI |
| Accesibilidad automatizada y observación humana con NVDA + Chrome | CA-IA-15, SC-705 (EXC-007-01) | `accesibilidad.spec.ts` 27/27; `t037-observacion-lector.md` |
| Integración real con Gemini **solo en el entorno aislado** | T051 limitada | `evaluacion-aislada-007.ts`; `evaluacion-d705-aislada` 18/18 |
| Evaluación D-705 con Gemini, aceptada | SC-707, T052, T053 | [evaluacion-d705.md](evaluacion-d705.md) |

## 3. Criterios de aceptación

| Criterio | Estado | Evidencia |
| --- | --- | --- |
| CA-IA-01 a CA-IA-19 | Cumplidos en la demostración. **CA-IA-15**, mediante EXC-007-01 (§5). | `tecnologia/.local/evidencia/007/cierre-simulado.md` (T043) |
| SC-701 a SC-706 | Cumplidos | T043; CI 48875060811 y 49050106584 |
| **SC-707** | **Cumplido.** Ejecución 1: 20/20 y 9/10. Ejecución 2: 19/20 y 9/10. Las 4 familias simuladas al 100 % en CI. | T052, T053; `aceptacion-2026-12-13T01-58-18-907Z.json` |
| Constitución IX: pruebas por escenario con evidencia de ejecución | Cumplido para el alcance académico | Unidad, contrato, integración, arquitectura y navegador; CI n.º 1 y n.º 2 en `success` |

## 4. Estado de las 68 tareas

- **63 cerradas con evidencia.** Verificado el 2026-12-12: las 158 referencias a archivos que citan existen.
- **5 no cerradas.** Se registran como **DIFERIDAS para uso real (D-706)**. **No** se marcan como completadas.

| Tarea | Lo realizado en el alcance académico | Lo diferido |
| --- | --- | --- |
| **T049** Dictamen | Dictamen general emitido como **NO HABILITABLE**, con los impedimentos I-1 a I-6. Dictamen limitado para la evaluación, **aprobado** y agotado. Dictamen de cierre académico en el §6. | El dictamen **favorable** para personas reales |
| **T051** Integración | Adaptador real verificado en la composición aislada: contrato 33/33, 60 llamadas reales y D-705 aceptada | Conectarlo desde `aplicacion-007.ts` para el público. `configurarAsistencia007('gemini')` sigue rechazado. |
| **T054** Privacidad | D1, D2 (requisito) y D4 aprobadas. D4 implementada y probada. D-703 implementada. C4, C5 y C6 cumplidas. | D3 (confirmación jurídica), C1 (nivel de pago), C2 (mecanismo), C7, 90 días en el colector de Azure y fecha de borrado de la demostración (180 días sin aprobar) |
| **T067** Mayoría de edad | Diseño propuesto (`control-mayoria-edad.md`). Restricción a cuentas ficticias **implementada solo en la evaluación aislada**. | El mecanismo para personas reales: **solo diseñado, no implementado** |
| **T068** Supresión por cuenta | `suprimirCuenta` implementada y probada (integración `retencion`, punto 6). Límite efectivo de 48 h. | Conectarla a la eliminación de cuentas, que la 001 no ofrece hoy. Exige autorizar un cambio en la 001. |

## 5. Accesibilidad: EXC-007-01

- **¿Son obligatorias las seis observaciones humanas para el cierre académico? No.**
  - EXC-007-01, aprobada el 2026-12-08, exime la matriz de seis observaciones (NVDA + Firefox, NVDA + Chrome y Narrador + Edge, a 360 y 1366 px) y el desglose P1–P9 **para la demostración**.
  - Esa exención no se extiende a la activación para usuarios reales.
  - El cierre académico no activa a usuarios reales, y la interfaz de la demostración sigue usando el simulador.
- **Lo que no se declara:** las seis observaciones **no se realizaron**. CA-IA-15 queda acreditado solo mediante la excepción, con su riesgo residual.
- **Procedimiento para completarlas** (requisito previo de cualquier uso real, C7):
  1. Seguir `guia-t037-lector-pantalla.md`: entorno local con el simulador, cuenta ficticia, recorridos P1–P9.
  2. Hacer las 6 combinaciones: NVDA + Firefox, NVDA + Chrome y Narrador + Edge, cada una a 360 y a 1366 px.
  3. Registrar por combinación: fecha, versiones de lector y navegador, resultado P1–P9 y observaciones, en `tecnologia/.local/evidencia/007/t037-observacion-lector.md`, sin datos personales.
  4. Corregir cualquier hallazgo con su prueba automatizada y repetir la combinación afectada.

## 6. Dictamen de cierre académico (T049, ámbito académico)

| Comprobación | Resultado |
| --- | --- |
| Alcance académico de D-706, completo y verificado | Sí: §2 y §3 |
| Gemini verificado con datos ficticios en un entorno aislado, sin facturación ni Azure | Sí: 60/60 envíos, coste real US$0 |
| Gemini desconectado de la aplicación y del frontend | Sí: prueba `evaluacion-d705-aislada`; sin referencias en `frontend/src` |
| Llamadas adicionales bloqueadas | Sí: la herramienta responde «cupo agotado» |
| Evidencias conservadas | Sí: en `tecnologia/.local/evidencia/007/` (no versionadas) y artefactos de CI hasta el 2027-03-11/13. Se recomienda un respaldo fuera del equipo. |
| Requisitos de uso real | Pendientes (§7) |

**Dictamen:**

- La 007 está **académicamente terminada**.
- El dictamen para personas reales ([dictamen.md](preintegracion/dictamen.md)) sigue en **NO HABILITABLE**, separado de este.

## 7. Requisitos diferidos para uso real (en este orden)

1. C7: las seis observaciones de accesibilidad (§5).
2. T067: elección e implementación del mecanismo de mayoría de edad.
3. D3: confirmación jurídica de la finalidad.
4. C1: nivel de pago, con autorización de facturación.
5. T068 o una decisión equivalente: eliminación de cuentas en la 001.
6. Fecha de borrado de la demostración.
7. Retención de 90 días en el colector de Azure.
8. Cierre de T054 y dictamen favorable (T049).
9. Conexión pública (T051) y autorización operativa.

## 8. Riesgos y limitaciones

- **Variación del modelo.** Entre ejecuciones cambiaron las alternativas en 11 de 30 casos, y la primera en 2. Aparece una tendencia a añadir clasificaciones generales (O-2, `evaluacion-d705.md` §6.5). La confirmación explícita y la búsqueda manual la mitigan.
- **Vigencia.** D-705 es válida para `gemini-3.5-flash-lite`, con las instrucciones, el esquema y el catálogo de referencia evaluados (huella `cbd22582…afc3`). Un cambio en cualquiera exige una evaluación nueva y autorizada.
- **Nivel gratuito.** Google puede usar y revisar el contenido: solo se usó el corpus ficticio.
- **Accesibilidad.** Riesgo residual de EXC-007-01: lectores y navegadores no observados, y 360 px con lector.
- **Evidencias locales.** Las evidencias de `.local` no están versionadas: dependen del respaldo. Los artefactos de CI caducan el 2027-03-11 y el 2027-03-13.
- **Reloj.** El reloj del equipo iba unos 57 min adelantado en UTC (`evaluacion-d705.md` §6.7): las horas absolutas de los sellos locales están desplazadas.
- **Pruebas que no corren en local.** `contratacion-por-adaptador` (T033) solo se ejecuta en la CI o con la infraestructura de la 003.
- **Retención.** Los 180 días por omisión de la demostración no están aprobados; los 90 días de métricas no están configurados en Azure.

## 9. Firma

- [x] El PO revisó y aprobó por escrito el cierre académico de la 007 (D-706) el 2026-12-12. La aprobación no habilita el uso real: el dictamen general sigue en **NO HABILITABLE**.
