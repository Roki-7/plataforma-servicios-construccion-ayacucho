# Excepciones formales de cierre · 003 Solicitudes y cotizaciones

**Estado de este documento: EXC-003-01 y EXC-003-02 APROBADAS por el Product Owner, Anderson Ochoa, el 2 de diciembre de 2026** (mensaje de aprobación expresa, con el alcance y las condiciones de este documento; ver la sección 6). Registra las verificaciones que se **difieren** para continuar con el desarrollo. La constitución exige que las excepciones se documenten y se aprueben **antes** de aplicarse: se documentaron y se aprobaron antes de fusionar. La aprobación **no cierra T116**: faltan el pull request revisado y fusionado y la comprobación de los demás requisitos de cierre.

## 1. Qué dicen las fuentes

| Fuente | Texto relevante | Consecuencia |
|---|---|---|
| Constitución (Definition of Done) | Una funcionalidad solo se declara terminada con «artefactos completos, tareas marcadas, **escenarios probados**, controles de permisos y concurrencia, **CI en verde**, documentación actualizada y **pull request revisado y fusionado en `main`**», con revisión en sesión nueva y revisión manual contra la especificación y la constitución. | Fusionar un pull request **no equivale** a declarar terminada la funcionalidad. |
| Constitución (Governance) | «Las excepciones DEBEN documentarse y aprobarse antes de aplicarse.» Cada pull request DEBE «identificar desviaciones, justificación y aprobación». | Se permite una excepción **si** está documentada y aprobada. |
| `spec.md`, D9 | Las evidencias de cierre PR04, PR06, PR07, PR01 y PR12 se aportan «**sin heredar excepciones de la 002**». | La 003 no hereda automáticamente las excepciones de la 002 (T080, T093 y T094 de 002 se cerraron «por excepción»). Cualquier excepción de la 003 debe ser **propia, explícita y aprobada ahora**. No prohíbe una excepción nueva. |
| `tasks.md`, T103 y T107 | Si no se ejecuta, PR07 «queda PENDIENTE y no se declara cumplido» y SC-302 «queda PENDIENTE». | Lo no ejecutado se **declara PENDIENTE**; nunca cumplido. |
| `tasks.md`, T116 | «Cualquier prueba aplicable en estado PENDIENTE, EJECUTADA sin evaluar o FALLIDA **sin excepción aprobada** impide cerrar la funcionalidad.» | Con excepción aprobada, no impide cerrar. Sin ella, impide **cerrar** (T116). |
| `research.md` R-22 | «La 003 puede cerrarse con OP-307 en PENDIENTE solo si se declara que no se usa con datos reales.» | OP-307 no necesita excepción si se mantiene esa declaración. |

**No hay contradicción entre fuentes que obligue a consultar la precedencia.** La tensión aparente (D9 y T103 frente a cerrar con pendientes) se resuelve así: lo pendiente se declara PENDIENTE, y cerrar exige una excepción propia aprobada (T116 la prevé).

## 2. Conclusión sobre la fusión a `main`

- **Nada de lo diferido es un bloqueo técnico:** la CI está aprobada sobre `5d512fb` y las pruebas automatizadas están ejecutadas y documentadas.
- **La fusión a `main` es compatible con la constitución** porque el pull request **identifica las desviaciones** (este documento) y el Product Owner **aprobó las excepciones EXC-003-01 y EXC-003-02** (2 de diciembre de 2026). Sin esa aprobación, la fusión habría incumplido la regla de excepciones.
- **Lo que no se puede afirmar** aunque se fusione: que la 003 está «terminada», que SC-302 y SC-304 se cumplen, que PR06 y PR07 pasaron, ni que la plataforma es apta para datos reales (OP-307).

## 3. Excepciones propuestas

### EXC-003-01 · Recorridos manuales en celular real (T103, PR07 manual, SC-304)
- **Qué no se ejecuta:** los seis recorridos de `evidencia/registro-manual-pr07.md` en un celular real y en una computadora.
- **Motivo:** decisión del Product Owner de continuar con el desarrollo; no hay celular disponible en la sesión de implementación.
- **Reglas afectadas:** T103, SC-304 (EQ-07 y PR07 en su parte manual), D9.
- **Alternativas:** (a) ejecutar los recorridos antes de fusionar; (b) diferir con fecha límite y responsable; (c) esta excepción. Se propone (c) con el compromiso de (b).
- **Impacto:** PR07 queda **PARCIAL**: la parte automatizada está aprobada (126 pruebas en Chromium, Firefox y WebKit a 360, 768 y 1366 px, con accesibilidad); no hay verificación en dispositivo físico. No cambia contratos, datos ni código.
- **Compensaciones y condiciones:** el registro y el procedimiento están listos; el estado en todos los documentos es PENDIENTE; la 003 no se presenta como verificada en celular; **debe ejecutarse antes de entregar la plataforma a usuarios reales o antes de la demostración final**, lo que ocurra primero.
- **Aprobación del Product Owner:** ☒ Aprobada ☐ Rechazada · Nombre: Anderson Ochoa · Fecha: 2 de diciembre de 2026 · Observaciones: aprobada expresamente con el alcance y las condiciones de este documento y de la sección 6. La verificación diferida se ejecutará antes de habilitar el sistema para usuarios reales y según los plazos aquí aprobados.

### EXC-003-02 · Sesión de usabilidad con participantes reales (T107 ejecución, PR06, SC-302)
- **Qué no se ejecuta:** la sesión con cinco participantes nuevos del protocolo `evidencia/protocolo-pr06.md`.
- **Motivo:** decisión del Product Owner de continuar con el desarrollo.
- **Reglas afectadas:** SC-302 (EQ-06, PR06), D9.
- **Alternativas:** (a) realizar la sesión antes de fusionar; (b) diferirla con fecha y responsable; (c) esta excepción. Se propone (c) con el compromiso de (b).
- **Impacto:** **no hay verificación con participantes reales**: PR06 y SC-302 quedan **NO VERIFICADOS (PENDIENTE)**. El protocolo está redactado (T107 cumplida en su parte documental). No hay datos de tiempos ni de éxito, y no se infiere ninguno de las pruebas automáticas.
- **Compensaciones y condiciones:** los recorridos funcionales automáticos y la accesibilidad (teclado, foco, nombres, errores y contraste) pasan, pero **no sustituyen** la observación de usuarios. Debe realizarse **cuando exista la búsqueda y el envío completos con usuarios de prueba y antes de cerrar el Sprint de oferta y demanda con usuarios reales**.
- **Aprobación del Product Owner:** ☒ Aprobada ☐ Rechazada · Nombre: Anderson Ochoa · Fecha: 2 de diciembre de 2026 · Observaciones: aprobada expresamente con el alcance y las condiciones de este documento y de la sección 6. La sesión con participantes se realizará según los plazos aquí aprobados y antes de habilitar el sistema para usuarios reales.

## 4. Lo que NO es una excepción (se conserva sin cambios)

| Elemento | Estado | Condición |
|---|---|---|
| OP-307 (requisito previo al uso con datos reales) | **PENDIENTE de aceptación del Product Owner.** La evidencia local de OP-301 a OP-304 existe. | La 003 **no se usa con datos reales** hasta que el Product Owner acepte la evidencia, designe al responsable operativo y se repita el ensayo en la infraestructura de despliegue. **No se declara aptitud para producción con datos reales.** |
| Prueba académica de 2 000 usuarios | No ejecutada; no forma parte de PR01. | Requiere entorno aislado y autorización. |
| 3 casos `todo` de `frontera-004.spec.ts` | Contrato futuro de la 004. | Se cumplen al implementar la 004. |
| Dos códigos 422 declarados sin escenario (`cerrarSolicitud003`, `retirarCotizacion003`) | Sin regla que los produzca. | Revisar al ampliar el contrato. |
| 35 pruebas de infraestructura de 002 | Ejecutadas en T093; el flujo de CI de 003 las ejecuta en su trabajo `regresion-002`. | — |
| Riesgos R12, R13 y R14 | Abiertos en `docs/05-gestion/05-riesgos.md`. | Decisión del Product Owner. |

## 5. Registro de la decisión

Mensaje del Product Owner (2 de diciembre de 2026): decidió no ejecutar por ahora las pruebas manuales pendientes y confirmó el commit `5d512fb`, los cinco trabajos de GitHub Actions aprobados, la revisión independiente realizada y las pruebas automatizadas ejecutadas y documentadas. **Aprobación:** el Product Owner aprobó expresamente EXC-003-01 y EXC-003-02 el 2 de diciembre de 2026 (casillas de arriba y sección 6).

## 6. Condiciones de la aprobación (2 de diciembre de 2026)

El Product Owner aprobó las excepciones **con el alcance y las condiciones documentadas**, y fijó estas condiciones:

1. **T103, PR06 y SC-302 permanecen PENDIENTES.** No se inventan resultados ni se infieren de las pruebas automáticas.
2. Las verificaciones diferidas **se ejecutan antes de habilitar el sistema para usuarios reales** y según los plazos aprobados en EXC-003-01 (recorridos en celular real) y EXC-003-02 (sesión con cinco participantes).
3. **OP-307 permanece pendiente de aceptación.** No se declara aptitud para producción ni para datos reales.
4. Esta aprobación y su fecha constan en este documento y en `implementation-status.md` §29.5, `tasks.md`, `checklists/requirements.md`, `README.md` y `evidencia/descripcion-pull-request.md`.
5. La CI aprobada del commit `5d512fb` se registra **sin inventar el número de ejecución**.
6. **T116 no se cierra** hasta comprobar los requisitos de cierre, incluida la fusión del pull request.

**Quién ejecuta y cuándo (seguimiento).** Responsable de ambas verificaciones diferidas: el Product Owner (o quien designe por escrito). Fecha límite común: antes de habilitar la 003 para usuarios reales o de la demostración final, lo que ocurra primero (el plazo de EXC-003-02 es antes de cerrar el sprint de oferta y demanda con usuarios reales). Si se vence un plazo sin ejecutarlo, la excepción se considera **no cumplida** y debe renovarse o cerrarse la brecha.

