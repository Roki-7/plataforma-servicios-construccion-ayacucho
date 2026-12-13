# T067 · Control de mayoría de edad para la asistencia con Gemini (D2)

**Fecha** · 2026-12-12 · **Estado** · **TRABAJO FUTURO (D-706, cierre académico).** Es un diseño conservado y **no implementado**. Con el cierre académico rige la **opción A**: no hay Gemini para el público. No se ha implementado ningún mecanismo para personas reales, y **el uso público de Gemini sigue bloqueado**. Las decisiones del §6 se toman solo si se reabre el uso real.

**Base.**

- D2, aprobada por el PO el 2026-12-11 como requisito de diseño ([privacidad-uso-real.md](privacidad-uso-real.md), C2).
- Términos de Gemini API revisados en T048 ([condiciones-gemini.md](preintegracion/condiciones-gemini.md)). Exigen una audiencia de 18 años o más y prohíben usar el servicio en productos dirigidos a menores o que estos probablemente usen.
- Esta revisión es documental. **No es asesoría legal.**

## 1. Situación actual (verificada el 2026-12-12)

| Elemento | Situación | Cómo se comprobó |
| --- | --- | --- |
| Datos de edad en la 001 | **No existen.** No hay fecha de nacimiento, documento de identidad ni declaración de edad. | Búsqueda en `src/modulos/usuarios-acceso` y en `specs/001*`, sin resultados |
| Roles de la 001 | La API pública solo expone los perfiles `cliente` y `prestador`. **No hay rol de administrador.** | `usuarios-acceso/api-publica.ts` (`PerfilHabilitado`) |
| Gemini en la aplicación | **No seleccionable.** `configurarAsistencia007` solo admite `deshabilitada` o un simulador inyectado. | `evaluacion-d705-aislada.spec.ts` (`configurarAsistencia007('gemini')` lanza un error) |
| Gemini en la evaluación aislada | Solo **cuentas ficticias** con el prefijo `cuenta-ficticia-d705-`; cualquier otra cuenta recibe `indisponible` sin envío. | `AdmisionEvaluacion007` y su prueba; mutación M3 detectada |
| Búsqueda manual | Disponible en todos los modos | Control de SC-707 al 100 % en CI (T038) |

Como Gemini no llega hoy a ninguna persona real, el requisito D2 se cumple de forma trivial. Este diseño define qué hace falta **antes** de que eso cambie.

## 2. Declarar la edad no es verificarla

| | Declaración de mayoría de edad | Verificación de mayoría de edad |
| --- | --- | --- |
| Qué es | La persona afirma tener 18 años o más (casilla o fecha introducida por ella). | Se contrasta la edad con una **fuente independiente**: documento revisado por una persona responsable o servicio de identidad. |
| Qué prueba | Que la persona **dijo** ser mayor. | Que **consta** que es mayor, con método, fecha y responsable. |
| ¿Impide el acceso de un menor? | **No.** Un menor puede marcar la casilla. | Sí, dentro del margen de error del método. |
| Valor | Informa, traslada responsabilidad y deja constancia. | Es un control efectivo. |
| Datos personales | Mínimos | Requiere tratar datos de identidad: minimización, finalidad y plazo (Ley 29733 de Protección de Datos Personales y su reglamento). |

**Conclusión de diseño.** Una declaración **nunca habilita Gemini por sí sola** en este diseño. Puede formar parte del recorrido para informar y para descartar a quien se declare menor, pero el acceso exige una verificación registrada.

Si el PO, con su asesor, decidiera que una declaración más medidas complementarias bastan para cumplir los términos, esa sería una **decisión de riesgo explícita y documentada**. No es la recomendación técnica.

## 3. Opciones

| Opción | Descripción | Eficacia | Coste y datos | Cambios |
| --- | --- | --- | --- | --- |
| **A. Sin Gemini para el público** (estado actual) | Asistencia simulada o deshabilitada; búsqueda manual siempre disponible | Total: ningún menor ni adulto usa Gemini | Ninguno | Ninguno |
| B. Solo declaración | Casilla de mayoría de edad antes de usar el panel | **Insuficiente** (§2) | Bajo | 007 (o 001 si se guarda en el perfil) |
| **C. Verificación documental manual** | Una persona responsable revisa el documento (p. ej., DNI) fuera de la plataforma y registra **solo el resultado** | Alta para un grupo pequeño y controlado (piloto cerrado) | Bajo coste. No se guarda número ni imagen del documento | 007 (registro propio) + procedimiento operativo |
| D. Servicio de verificación de identidad | Consulta a un proveedor de identidad o a una fuente oficial | Alta y escalable | Contrato, coste por consulta y encargo de tratamiento de datos | 007 + integración nueva; fuera del alcance académico |
| E. Reutilizar una verificación existente | Dar acceso a cuentas ya verificadas por otra vía | — | — | **No aplicable:** la 001 no verifica nada |

**Recomendación.**

- **Ahora y durante D-705:** opción **A**. Gemini solo en el entorno aislado y con cuentas ficticias.
- **Si en el futuro se autoriza un piloto con personas reales:** opción **C**, con un registro mínimo propio de la 007. La declaración (B) puede añadirse como paso informativo, pero no da acceso.
- **D** solo si hay un uso real a escala, con presupuesto y contrato aparte.

## 4. Mecanismo propuesto para la opción C (sin modificar la 001)

**Principio: cierre seguro.** Sin una verificación vigente registrada, la interpretación no envía nada a Gemini y la persona sigue con la búsqueda manual.

1. **Puerto nuevo en Aplicación de la 007:** `ElegibilidadAsistencia007.consultar(cuentaId) → 'verificada' | 'no_verificada'`.
   - Lo consulta `InterpretarBusqueda` después de autenticar y **antes** de validar, admitir o consumir cuota.
   - Sin verificación responde **403 `ASISTENCIA_REQUIERE_VERIFICACION_EDAD`**, con el mensaje de seguir con los filtros.
   - La confirmación (`confirmarBusqueda007`) no cambia: no llama al proveedor.
   - Si el registro no está disponible, se aplica el mismo 403. Nunca se deja pasar por error.
2. **Registro propio de la 007** (migración aditiva, solo tablas `catalogo_asistencia_*`): `catalogo_asistencia_elegibilidad`.
   - Columnas: `cuenta_id`, `metodo` (`documento_revisado`), `verificado_en`, `verificado_por` (identificador del responsable), `vence_en` y `revocada_en`.
   - **No guarda** fecha de nacimiento, número de documento ni imágenes.
   - La cuenta solo se referencia por su identificador, igual que hoy los intentos de la 007. La 001 no se modifica.
3. **Alta y revocación:**
   - Como la 001 no tiene rol de administrador, el alta sería un **procedimiento operativo por script** del responsable del piloto, con registro de quién y cuándo.
   - Un panel de administración exigiría autorizar un rol nuevo en la 001.
4. **Política ligada al modo:**
   - Con simulador o deshabilitada no se exige verificación: no hay proveedor externo.
   - Con Gemini para personas reales, la exigencia es **obligatoria y no configurable**.
   - En la evaluación aislada se mantienen las cuentas ficticias (ya implementado).
5. **Ciclo de vida:**
   - La verificación vence en `vence_en`, plazo que fija el PO.
   - Se elimina al revocarla o al suprimir la cuenta, mediante el mismo gancho que T068.
   - La retención de D4 no cambia.
6. **Pruebas previstas:**
   - unidad: cierre seguro, vencida, revocada y no disponible;
   - contrato: el 403 y su mensaje;
   - integración: ningún envío ni consumo sin verificación, y la búsqueda manual intacta;
   - arquitectura: el puerto solo depende de Aplicación;
   - mutaciones: quitar la consulta y aceptar `no_verificada`.

## 5. Condiciones para desbloquear el uso público (ninguna cumplida en conjunto)

1. **D3** (finalidad) confirmada por el PO o un asesor.
2. **C1** para personas reales: nivel de pago o aceptación expresa, con su autorización independiente.
3. **T067:** el PO elige el mecanismo, que después se implementa y verifica.
4. **T053** aceptada con las dos ejecuciones reales de D-705.
5. **C7:** las seis observaciones de accesibilidad de EXC-007-01.
6. **T068** o una decisión equivalente sobre la supresión de cuentas.
7. Autorización operativa del PO para activar el modo real, sin modificar Azure sin una autorización aparte.

## 6. Decisiones que se piden al PO

- [ ] Mantener la **opción A** mientras dure la evaluación académica. Es la recomendación.
- [ ] Para un eventual piloto real, aprobar la **opción C** (verificación documental manual con registro mínimo), o indicar otra.
- [ ] Plazo de vigencia de una verificación (`vence_en`).
- [ ] Quién actúa como responsable de verificación y cómo se le autoriza, dado que la 001 no tiene rol de administrador.

Hasta que se tomen estas decisiones, **T067 sigue abierta** y no hay ningún código para personas reales.
