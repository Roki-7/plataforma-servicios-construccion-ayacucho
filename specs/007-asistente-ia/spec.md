# Feature Specification: 007 — Asistente de Inteligencia Artificial

**Feature Branch**: `007-asistente-ia`  
**Created**: 2026-12-07  
**Status**: **Cierre académico (D-706)**, aprobado por el PO el 2026-12-12. Alcance académico terminado: simuladores, Gemini verificado en un entorno aislado y SC-707 cumplido. La activación para personas reales queda diferida y **no está habilitada**.  
**Input**: El cliente describe en palabras cotidianas el trabajo que necesita, revisa los criterios sugeridos y decide cuándo aplicarlos a la búsqueda de WasiMaki (HU06, RF11).

La 007 es una funcionalidad posterior al MVP con prioridad «Debería» en el backlog. Dentro de Catálogo y búsqueda, atiende necesidades de construcción, reparación y mantenimiento en Ayacucho. La asistencia termina al proponer criterios revisables. Al confirmarlos, WasiMaki busca servicios y prestadores registrados según las reglas de la 002. El cliente puede usar directamente la búsqueda tradicional en cualquier momento. [Backlog](../../docs/05-gestion/02-backlog-y-sprints.md) · [MVP y evolución](../../docs/05-gestion/06-mvp-y-evolucion.md)

## Clarifications

### Session 2026-12-07

- Q: ¿Quién podrá solicitar una interpretación de IA en WasiMaki? → A: D-701. Solo las cuentas con sesión vigente y perfil cliente habilitado, incluidas las que también tienen perfil prestador. La asistencia reutiliza la autenticación y la autorización de WasiMaki y aplica controles de consumo por cuenta. La búsqueda tradicional conserva su acceso público sin exigir inicio de sesión.
- Q: ¿Qué debe hacer WasiMaki si detecta datos personales en la descripción o no puede determinar con seguridad que el texto esté libre de ellos? → A: D-703. El servidor bloquea el envío a Gemini si detecta datos personales o la revisión de privacidad es dudosa. Se pide al cliente que elimine la información y vuelva a solicitar la interpretación. El texto original y los datos detectados quedan fuera de los registros operativos. La búsqueda tradicional sigue disponible. La detección automática tiene alcance limitado y se comprueba con casos ficticios claros y dudosos.
- Q: ¿Qué filtros podrá sugerir la IA en la primera entrega, antes de que el cliente confirme la búsqueda? → A: D-702, criterios y confirmación. La IA sugiere solo categorías, subcategorías o especialidades existentes y activas. El backend las valida contra el catálogo vigente. Si hay varias interpretaciones, muestra hasta tres alternativas válidas para elegir una por consulta. El cliente puede corregir la descripción, elige manualmente distrito y disponibilidad declarada y confirma antes de buscar en los registros de WasiMaki. Una descripción insuficiente o una propuesta sin clasificaciones válidas permite corregir el texto o continuar por filtros.
- Q: ¿Qué límites de consumo quieres aprobar para la demo de WasiMaki? → A: D-704. Demostración acotada con topes configurables de 3 solicitudes por minuto y 15 en 24 h por cuenta, 150 globales en 24 h y corte al alcanzar 3 000 intentos o US$2 de consumo estimado. Una llamada por solicitud explícita, sin reintentos automáticos, con límite de 500 caracteres, 1 024 tokens de entrada, 256 de salida incluido el razonamiento y 5 s de espera al proveedor. La alternativa manual se presenta en un máximo de 8 s. Se pausa durante al menos 60 s tras tres fallos técnicos consecutivos o un HTTP 429. Se respetan las esperas mayores indicadas por Gemini y se verifica la cuota efectiva del proyecto sin activar automáticamente el nivel de pago.
- Q: ¿Qué conjunto de casos ficticios y qué umbrales de acierto quieres exigir para aceptar el modelo en la demostración? → A: D-705. Evaluar 30 casos ficticios, con al menos 18 aciertos en las 20 descripciones claras y 9 tratamientos correctos en los 10 casos restantes, en cada una de dos ejecuciones independientes con la misma configuración de Gemini. El conjunto, el catálogo de referencia y las expectativas se revisan antes de evaluar. Las ejecuciones reales se hacen fuera de CI y consumen la cuota de D-704. En CI se usan simulaciones y se exige que pasen todas las pruebas automatizadas de los cuatro controles obligatorios de SC-707. La aprobación abarca los criterios de evaluación.

### Session 2026-12-10

- Q: ¿Cómo debe identificar el modelo las clasificaciones oficiales, si el resolvedor exige el nombre exacto y el catálogo no cabe en 1 024 tokens (impedimento I-4)? → A: **Decisión I-4, opción A**, aprobada por el PO con controles de tamaño y consumo.
  - El intérprete recibe una **lista cerrada** con los nombres oficiales del catálogo vigente y solo puede proponer valores de ella. La lista viaja como `enum` del esquema de salida.
  - Si el catálogo completo no cabe, se aplica una **selección progresiva por categorías**: todas las categorías y grupos completos de subcategorías mientras quepan. En esos grupos se conserva la identificación exacta.
  - El backend descarta lo que no figura en la lista enviada y resuelve el resto contra los identificadores oficiales vigentes.
  - Sin una clasificación válida se pide aclaración o se ofrece la búsqueda manual.
  - Ninguna categoría, subcategoría ni prestador puede inventarse.
  - Evidencia: [decisión I-4](evidencia/preintegracion/decision-i4.md).
- Q: ¿Justifican las mediciones ampliar el límite de entrada de D-704? → A: **Enmienda D-704a**.
  - La lista del catálogo de referencia (85 clasificaciones) ocupa 3 764 caracteres. Con la aproximación oficial de Google (~4 caracteres por token) son unos 941 tokens, de modo que no cabe en 1 024 junto con las instrucciones.
  - El límite de entrada pasa a **2 048 tokens** totales, incluidos instrucciones, esquema y lista cerrada.
  - **Sin cambios:** la salida de 256 tokens, los límites de solicitudes (3/min, 15/24 h por cuenta, 150/24 h global), los tiempos (5 s al proveedor, 8 s para la alternativa manual) y el corte de 3 000 intentos o US$2.
  - La reserva estimada por intento pasa de 640 000 a **896 000 nanodólares**. Con ella, el corte de US$2 llega primero: el intento 2 232 es el último admitido.
  - El modo real sigue bloqueado hasta que una calibración autorizada acredite la cota (T047).
- Q: ¿Qué modelo se evalúa y con qué coste de referencia? → A: **`gemini-3.5-flash-lite`** (decisión del PO del 2026-12-10). Sustituye a `gemini-3.1-flash-lite`, que se retira como pronto el 7 de mayo de 2027.
  - Es estable, sin fecha de retiro anunciada. Está listado en Interactions API `v1` y admite salida estructurada y los niveles de pensamiento `minimal`, `low`, `medium` y `high`; el pensamiento no se puede desactivar.
  - Precios del nivel de pago: US$0,30 por millón de tokens de entrada y US$2,50 por millón de salida, pensamiento incluido. Son gratuitos en el nivel gratuito.
  - **D-704a revisada:** la reserva por intento pasa a **1 254 400 nanodólares**. El corte de US$2 llega en el intento **1 594**.
  - Sin cambios: 2 048 tokens de entrada, 256 de salida y los demás límites.
  - El PO autorizó la fase 1 de calibración: hasta 90 solicitudes a `countTokens`, con datos ficticios y sin cargos. **No** autorizó interacciones reales.
  - Evidencia: [modelo y calibración](evidencia/preintegracion/modelo-y-calibracion.md).
- Q: ¿Son compatibles los límites con las cuotas del proyecto? → A: El PO verificó en AI Studio (`Default Gemini Project`, nivel gratuito, sin facturación) las cuotas de `gemini-3.5-flash-lite`: **15 RPM, 250 000 TPM y 500 RPD**. Se añade un **tope global de 10 solicitudes por minuto**. Se mantienen 3/min y 15/24 h por cuenta y 150/24 h globales. Evidencia: [cuotas](evidencia/preintegracion/cuotas.md).

### Session 2026-12-12

- Q: ¿Se acepta Gemini con D-705? → A: Sí, para la demostración. El PO autorizó 60 interacciones con datos ficticios en un entorno local aislado. Resultados: 20/20 y 9/10, y 19/20 y 9/10. SC-707 está cumplido (T052–T053, [evaluación D-705](evidencia/evaluacion-d705.md)).
- Q: ¿Cómo se cierra la 007? → A: **D-706, cierre académico.** Se da por terminado el alcance académico: simuladores, más Gemini verificado solo en el entorno aislado. La atención a personas reales con Gemini queda **diferida**: T049 para el uso real, T051 pública, T054, T067 y T068. Ninguna se marca como implementada. Detalle en el [cierre académico](evidencia/cierre-academico.md).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Orientar una búsqueda con palabras cotidianas (Priority: P1)

Como cliente, quiero explicar qué trabajo necesito y reconocer qué criterios se aplicarán, aunque desconozca el nombre técnico del servicio.

**Prueba independiente.** Con clasificaciones activas y oferta ficticia de construcción, reparación y mantenimiento, pedir una interpretación, revisar los criterios y comprobar que al aplicarlos se obtiene la misma oferta que usando los filtros tradicionales equivalentes. «Quiero levantar un muro de ladrillo», «Necesito reparar una fuga de agua debajo del lavadero de mi cocina» y «Hay que dar mantenimiento a la instalación eléctrica» son ejemplos de casos claros. La clasificación esperada de cada ejemplo se comprueba contra el catálogo antes de incluirlo en la evaluación D-705.

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| CA-IA-01 | Un catálogo de prueba con las tres clasificaciones activas, servicios visibles y prestadores registrados. | El cliente pide una interpretación para cada texto del caso claro y revisa la clasificación propuesta. | El asistente propone la clasificación esperada. La oferta se consulta solo al confirmar. Los resultados corresponden a los filtros confirmados e incluyen únicamente registros visibles bajo las reglas de la 002. |
| CA-IA-02 | Una descripción admite varias interpretaciones razonables o combina trabajos de distintas especialidades. El catálogo de prueba contiene más de tres clasificaciones relacionadas y el proveedor simulado ofrece alternativas válidas. | El cliente pide ayuda y elige una alternativa. | Se muestran las alternativas válidas de la propuesta hasta un máximo de tres, con nombres del catálogo. Se puede escoger una por consulta o corregir la descripción. La selección queda pendiente hasta que el cliente confirma. |
| CA-IA-03 | La frase «Necesito que vengan a reparar» carece del objeto de la reparación, o la necesidad descrita no se puede asociar a ninguna clasificación válida. | El cliente pide ayuda. | El sistema solicita el detalle que falta o indica que no pudo proponer una clasificación válida. El cliente puede corregir la descripción o pasar a los filtros manuales. |
| CA-IA-04 | Hay una propuesta validada. La descripción menciona un distrito y una preferencia de disponibilidad. | El cliente corrige la descripción y solicita otra interpretación, o ajusta directamente los filtros. | El asistente deja al cliente la selección de distrito y disponibilidad declarada. La consulta usa una alternativa vigente y solo los filtros que el cliente eligió o conservó y confirmó. |
| CA-IA-05 | Una respuesta de prueba incluye una clasificación inexistente o inactiva, o una subcategoría con su padre inactivo. | El servidor revisa los criterios sugeridos. | Excluye cada referencia inválida y muestra únicamente clasificaciones vigentes con sus nombres de catálogo. Si no queda una alternativa válida, indica que no hay sugerencia utilizable y ofrece corregir el texto o usar los filtros. |
| CA-IA-06 | Una categoría sugerida se desactiva después de la revisión y antes de confirmar. | El cliente intenta aplicar la propuesta. | Se informa que el criterio dejó de estar disponible y se pide revisarlo. No se ejecuta la propuesta obsoleta ni se amplía la búsqueda por omisión. |
| CA-IA-07 | Los criterios confirmados son válidos y la consulta devuelve cero coincidencias. | El cliente aplica la búsqueda. | Ve un mensaje de falta de resultados y puede ajustar los filtros que aplicó. No se inventa oferta ni se relajan los filtros automáticamente. |
| CA-IA-08 | Hay una interpretación pendiente y puede cambiar la descripción, el modo de búsqueda o la cuenta activa. | La respuesta llega después de otro gesto, de volver a los filtros manuales, de cerrar sesión o de cambiar de cuenta. | La respuesta anterior no reemplaza el estado vigente ni se aplica a la búsqueda. El cierre o cambio de cuenta invalida el gesto y la propuesta anterior y conserva la búsqueda manual. |

### User Story 2 - Continuar con la búsqueda tradicional si la asistencia falla (Priority: P1)

Como cliente, quiero mantener una forma de buscar si el asistente demora, alcanza su límite o no logra interpretar mi necesidad.

**Prueba independiente.** Ejecutar la búsqueda tradicional con la asistencia deshabilitada. Repetir con un proveedor simulado que no responde y verificar el tiempo desde la petición de asistencia hasta que se muestra el aviso y los filtros se pueden usar.

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| CA-IA-09 | El proveedor simulado devuelve un error o no responde en 5 s. | El cliente solicita una interpretación. | Se limita la espera del proveedor a 5 s y se ofrece la alternativa manual con un aviso en un máximo de 8 s desde la petición. Los filtros elegidos siguen utilizables. El intento enviado se contabiliza y la solicitud termina sin reintento automático. |
| CA-IA-10 | La asistencia está deshabilitada, indisponible o la persona decide omitirla. | La persona usa las categorías y los filtros de la búsqueda tradicional. | Puede buscar, paginar y abrir detalles públicos con las mismas reglas de la 002. La consulta no envía texto al proveedor. |
| CA-IA-11 | Se preparan casos de prueba al borde de cada tope por cuenta, global, acumulado y de consumo estimado. | Se solicitan interpretaciones simultáneas desde una o varias sesiones de una cuenta y desde cuentas distintas. Se repite con intentos fallidos. | Antes de cada envío se aplican todos los topes y se corta al alcanzar primero el máximo de intentos o el presupuesto estimado. Los intentos enviados, incluidos los fallidos, cuentan una vez. Las solicitudes bloqueadas no llegan a Gemini y el aviso ofrece continuar por filtros. |
| CA-IA-12 | Se simulan tres fallos técnicos consecutivos y, en otra prueba, un HTTP 429 con una espera mayor de 60 s. Otra solicitud tiene una reserva previa y aún no se ha despachado. | Se reanuda esa solicitud tras activar la pausa y se pide asistencia durante la pausa y después de que venza. | Los fallos consecutivos activan una pausa de al menos 60 s. HTTP 429 activa la pausa desde la primera respuesta y se respeta la espera mayor indicada. No se inician llamadas durante la pausa, incluso con reservas previas. Los filtros siguen disponibles. Al vencer, se comprueba la recuperación con una nueva solicitud explícita elegible. |

### User Story 3 - Usar la asistencia con privacidad y accesibilidad (Priority: P1)

Como cliente, quiero saber qué información puedo introducir y poder revisar el resultado y recuperarme de un error desde el dispositivo que uso.

**Prueba independiente.** Inspeccionar el envío a un proveedor simulado y los registros con datos ficticios reconocibles. Recorrer la búsqueda asistida y manual a 360, 768 y 1366 px, incluidos los estados de error y la revisión de criterios con teclado y lector de pantalla.

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| CA-IA-13 | Hay descripciones ficticias con nombres completos, teléfonos, direcciones exactas, correos o datos de documentos de identidad, y otras con indicios parciales o ambiguos que hacen dudosa la revisión. Hay una versión corregida apta para enviar. | El cliente solicita la interpretación desde la interfaz y se repite la validación enviando la entrada directamente al backend. Luego el cliente corrige el texto y vuelve a solicitar la interpretación. | Cada entrada detectada o dudosa genera cero llamadas al proveedor. Se indica qué tipos de información retirar, sin repetir sus valores, y siguen disponibles la edición y los filtros. Al validar la versión corregida, el proveedor recibe solo la descripción mínima. Los registros omiten el texto y los datos detectados. |
| CA-IA-14 | El texto incluye instrucciones ajenas a la búsqueda o el proveedor simula una salida con formato incorrecto, tamaño excesivo, filtros ajenos al contrato de IA, acciones, enlaces o supuestos datos de oferta. | El servidor recibe el texto y evalúa el resultado, si lo hay. | Solo una interpretación conforme puede ofrecer criterios. Una salida malformada o insegura se descarta sin ejecutarla ni mostrarla. La oferta proviene del catálogo de WasiMaki y excluye categorías, prestadores, servicios, precios, disponibilidad, certificaciones o valoraciones sin respaldo. El cliente puede volver a los filtros. |
| CA-IA-15 | Se prueban la interpretación, la selección de una alternativa, la edición de filtros, la confirmación, la corrección, el error y la búsqueda manual en celular, tableta y computadora. | Una persona opera los controles con teclado y comprueba los estados con un lector de pantalla. | Los campos tienen etiquetas, el foco es visible y lógico, los mensajes son perceptibles y el recorrido se completa sin textos cortados, superposición de controles ni desplazamiento horizontal general. |
| CA-IA-16 | Se prueba una entrada vacía, solo espacios, con tipo inválido, de más de 500 caracteres o cuya entrada total excede el límite de tokens de entrada (2 048 desde D-704a; antes, 1 024). | El servidor recibe la solicitud, incluso si se omitió la validación del navegador. | Rechaza la entrada antes de llamar al proveedor, explica cómo corregirla y deja disponible la búsqueda tradicional. |
| CA-IA-17 | La credencial de prueba y las respuestas de error del proveedor contienen valores ficticios identificables. | Se ejecutan interpretaciones y se inspeccionan el navegador, los registros y los artefactos de pruebas. | La credencial solo se usa en el backend. Los mensajes públicos y los registros de WasiMaki omiten la credencial, los cuerpos de la interacción y los detalles internos del proveedor. |
| CA-IA-18 | Hay un visitante, una cuenta con perfil cliente, una cuenta con ambos perfiles, una cuenta sin perfil cliente y una cuenta cliente con sesión expirada. | Cada actor intenta solicitar la asistencia y usar la búsqueda manual. | Con sesión vigente, solo la cuenta con perfil cliente y la cuenta con ambos perfiles pueden usar la asistencia. El servidor rechaza los demás intentos antes de invocar al proveedor. Cualquier persona puede usar la búsqueda tradicional sin iniciar sesión. |
| CA-IA-19 | Hay dos adaptadores de prueba que cumplen el mismo contrato y una regresión de búsqueda y contratación definida. | Se sustituye el adaptador de interpretación y se repiten las verificaciones. | Se conservan los resultados de las pruebas de contrato y regresión sin cambios en entidades ni casos de uso de búsqueda y contratación. |

### Edge Cases

- Una clasificación activa puede carecer de oferta. Se distingue una interpretación válida sin coincidencias de una interpretación inválida o indeterminada.
- La búsqueda por categoría padre conserva las reglas de las subcategorías efectivamente activas. Los servicios pausados o retirados siguen fuera de la oferta visible.
- El distrito y la disponibilidad declarada se seleccionan con los filtros existentes. Una página vacía con coincidencias en otras páginas conserva el tratamiento de la 002.
- Si la descripción combina trabajos de distintas especialidades, cada consulta asistida usa solo una de las alternativas confirmadas. Si el usuario cambia de texto mientras la asistencia está pendiente, solo se puede confirmar la propuesta vigente.
- Un dato reconocible por su formato o contexto se bloquea. Un dato fragmentado, una referencia ambigua o una falla de la validación que impida descartar un dato personal también bloquean el envío y requieren corrección.

## Requirements *(mandatory)*

### Functional Requirements

| ID | Requisito | Escenarios |
| --- | --- | --- |
| FR-701 | Ofrecer en el recorrido de búsqueda una opción voluntaria para describir en texto una necesidad de construcción, reparación o mantenimiento y solicitar su interpretación. | CA-IA-01, CA-IA-03, CA-IA-10 |
| FR-702 | La IA propone únicamente categorías, subcategorías o especialidades existentes y efectivamente activas, relacionadas con la necesidad descrita. Cada alternativa contiene un criterio de clasificación. Los nombres visibles se toman del catálogo. La selección de distrito y disponibilidad declarada es manual. | CA-IA-01, CA-IA-02, CA-IA-04, CA-IA-05 |
| FR-703 | Mostrar la propuesta para que el cliente pueda corregir su descripción, solicitar una nueva interpretación, elegir una alternativa por consulta y modificar o quitar filtros. La selección queda pendiente hasta que el cliente confirma los criterios de forma explícita. Si descarta las sugerencias, puede continuar con los filtros manuales. | CA-IA-01, CA-IA-02, CA-IA-04, CA-IA-08 |
| FR-704 | Validar en el servidor cada sugerencia contra el catálogo vigente antes de mostrarla y volver a comprobar la vigencia de la clasificación seleccionada antes de aplicarla. Una clasificación inexistente o inactiva, incluida la inactividad heredada del padre, queda excluida. Si la alternativa revisada deja de ser válida, se solicita una nueva revisión. Una categoría principal sugerida con el criterio `especialidad` se aplica como `categoria`, de modo que incluye sus subcategorías; una subcategoría conserva el criterio sugerido. Solo cambia el tipo de criterio, nunca el catálogo (T066, decisión del PO del 2026-12-11). | CA-IA-05, CA-IA-06 |
| FR-705 | Cuando existan varias interpretaciones razonables o trabajos de distintas especialidades, mostrar hasta tres alternativas válidas. Si falta un dato para orientar la búsqueda, pedir al cliente ese detalle. Si no hay una clasificación válida, informar que la asistencia no pudo sugerirla y ofrecer la corrección del texto o la búsqueda manual. | CA-IA-02, CA-IA-03, CA-IA-05 |
| FR-706 | Aplicar los criterios confirmados mediante la búsqueda de la 002. Los servicios y prestadores, su visibilidad y sus datos públicos provienen únicamente de los registros de WasiMaki. Se conservan los filtros, la paginación y las reglas de detalle y elegibilidad vigentes. | CA-IA-01, CA-IA-07, CA-IA-10, CA-IA-14 |
| FR-707 | Informar cuando una consulta válida tiene cero coincidencias y permitir ajustar los filtros aplicados, que se conservan hasta que el cliente los cambie. | CA-IA-07 |
| FR-708 | Mantener disponible y pública la búsqueda tradicional, sin depender de que la asistencia esté habilitada, tenga capacidad o responda. El cliente puede usarla mientras espera una interpretación. | CA-IA-09, CA-IA-10, CA-IA-11, CA-IA-12, CA-IA-18 |
| FR-709 | Comunicar de forma comprensible si falta información, si se rechazó la entrada, si el asistente no puede interpretar, si alcanzó un límite, si está indisponible o si la búsqueda no halló resultados. El mensaje indica si procede corregir el texto o continuar con filtros. | CA-IA-02, CA-IA-03, CA-IA-07, CA-IA-09, CA-IA-11, CA-IA-14, CA-IA-16, CA-IA-17 |
| FR-710 | Reutilizar la autenticación y la autorización existentes de WasiMaki. Antes de invocar al proveedor, el servidor debe comprobar que la cuenta tiene sesión vigente y perfil cliente habilitado. Las cuentas que también tienen perfil prestador cumplen la regla por su perfil cliente. Cualquier persona puede usar la búsqueda tradicional sin iniciar sesión. | CA-IA-18 |
| FR-711 | Informar antes del envío que la asistencia usa un proveedor externo. Ante un bloqueo de privacidad, indicar al cliente que retire nombres completos, teléfonos, direcciones exactas, correos electrónicos o datos de documentos de identidad, sin repetir lo detectado. Permitirle corregir la descripción y volver a solicitar la interpretación o continuar por filtros. | CA-IA-13, CA-IA-15 |

### Non-Functional Requirements

| ID | Requisito | Verificación prevista |
| --- | --- | --- |
| NFR-701 | Validar en el servidor el tipo, contenido y tamaño de la entrada y los campos, valores y tamaño de la salida. Solo se aceptan propuestas conformes al contrato de interpretación y a las clasificaciones vigentes del catálogo. Distrito y disponibilidad declarada quedan fuera de la salida admitida del proveedor. | CA-IA-05, CA-IA-06, CA-IA-13, CA-IA-14, CA-IA-16 |
| NFR-702 | Tratar la descripción y la respuesta del proveedor como datos no confiables. Las instrucciones incrustadas carecen de autoridad para alterar reglas, iniciar búsquedas, acceder a datos, usar herramientas o realizar acciones. La interfaz representa estados y criterios validados por WasiMaki. | CA-IA-14 |
| NFR-703 | Validar la privacidad en el backend antes de cada llamada, incluso cuando se omitan los controles del navegador. Autorizar solo la descripción mínima del trabajo. Se excluyen datos personales, identidad y contexto privados de la cuenta y adjuntos. Si se detectan datos personales, hay indicios dudosos o la validación no concluye, bloquear la llamada y pedir al cliente que corrija el texto. La detección tiene alcance limitado y se verifica con ejemplos ficticios claros y dudosos. RC14 y las reglas de privacidad aplican a cualquier modalidad. | CA-IA-13, CA-IA-17 |
| NFR-704 | Custodiar las credenciales de IA solo en la configuración del servidor, fuera del navegador, los registros, el repositorio y GitHub. Las respuestas de error públicas omiten el contenido y los detalles internos del proveedor. Registrar métricas de intentos, resultado, duración y consumo estimado sin información personal. Los registros omiten descripciones originales, fragmentos detectados como datos personales y cuerpos de las interacciones. | CA-IA-11, CA-IA-13, CA-IA-17 |
| NFR-705 | Aplicar los topes configurables de la demostración en el servidor antes de invocar al proveedor, incluso con solicitudes concurrentes. Una cuenta comparte sus límites entre sesiones. Contabilizar cada intento enviado aunque falle. Al alcanzar un límite, bloquear nuevas llamadas que lo excederían, mostrar un mensaje comprensible y mantener los filtros manuales. | CA-IA-09, CA-IA-11, CA-IA-16 |
| NFR-706 | Limitar a 5 s la espera de Gemini y ofrecer el aviso con la alternativa manual en un máximo de 8 s desde que se solicita la asistencia. Admitir una sola llamada por solicitud explícita, sin reintentos automáticos. Tras tres fallos técnicos consecutivos o un HTTP 429, pausar las llamadas durante al menos 60 s y respetar una espera mayor indicada por el proveedor. Comprobar la recuperación con una nueva solicitud explícita elegible tras la pausa. | CA-IA-09, CA-IA-10, CA-IA-12, CA-IA-14, PR08 |
| NFR-707 | Integrar la asistencia en la interfaz web actual, con terminología consistente, operación por teclado, mensajes perceptibles y diseño adaptable a 360, 768 y 1366 px. Mantener el contraste y los patrones de accesibilidad de WasiMaki. | CA-IA-15, referencia EQ-07 |
| NFR-708 | Integrar Google Gemini API mediante un adaptador independiente y un contrato de interpretación ajeno al proveedor. La sustitución se verifica con otro adaptador de prueba, conservando las entidades y casos de uso de búsqueda y contratación. | CA-IA-19, PR05, EQ-05 |
| NFR-709 | Verificar cada escenario con datos identificados como ficticios. En CI se simulan las respuestas correctas, ambiguas e inválidas y las fallas externas. La evaluación de Gemini se ejecuta fuera de CI, cuando se autorice, según D-705 y SC-707. | CA-IA-01 a CA-IA-19, PR05, PR08, SC-707 |

**Límites aprobados para la demostración (D-704).**

- Por cuenta, 3 solicitudes por minuto y 15 en una ventana de 24 h. Para todo el entorno de demostración, **10 solicitudes por minuto** (añadido el 2026-12-10, por debajo de las 15 RPM verificadas del proyecto) y 150 en una ventana de 24 h.
- Corte preventivo al alcanzar primero 3 000 intentos acumulados durante la demostración o US$2 de consumo estimado. El corte también impide un nuevo envío que excedería el tope. El importe es un control interno estimado. La facturación efectiva depende de Google.
- Hasta 500 caracteres por descripción, **2 048 tokens totales de entrada** (enmienda D-704a del 2026-12-10; antes, 1 024), incluidos las instrucciones, el esquema y la lista cerrada del catálogo, y 256 tokens de salida, incluido el razonamiento facturable.
- Reserva estimada por intento: 1 254 400 nanodólares de referencia, es decir, 2 048 × US$0,30/M + 256 × US$2,50/M con `gemini-3.5-flash-lite`. El corte de US$2 llega en el intento 1 594. Antes eran 896 000 (D-704a con `gemini-3.1-flash-lite`) y 640 000 (D-704).
- Verificar las cuotas efectivas del proyecto antes de integrar Gemini y respetar las que sean más restrictivas. La asistencia y sus controles de consumo no habilitan automáticamente el nivel de pago.

La 007 se integra en el monolito modular, respeta la propiedad de los datos de la 002 y usa sus operaciones públicas. Para el diseño posterior quedan identificadas la operación de interpretación que ya figura en la documentación de la API, las convenciones REST/OpenAPI bajo `/api/v1`, los nombres en español y `camelCase` y el formato uniforme de errores `codigo`, `mensaje` y `detalles`. La presentación web conserva la separación entre pantallas, casos de uso y adaptadores. [Constitución](../../.specify/memory/constitution.md) · [Arquitectura inicial](../../docs/02-arquitectura-software/arquitectura-inicial.md) · [Convenciones REST](../../docs/02-arquitectura-software/api-rest.md) · [Contrato de 002](../002-prestadores-y-catalogo/contracts/README.md)

### Key Entities *(include if feature involves data)*

- **Descripción de la necesidad.** Texto que el cliente puede corregir. Solo su versión mínima apta para la interpretación puede salir de WasiMaki.
- **Propuesta de interpretación.** Resultado revisable asociado a la descripción vigente. Incluye un estado y, cuando procede, hasta tres clasificaciones alternativas respaldadas por el catálogo.
- **Criterios confirmados.** Una clasificación seleccionada para esa consulta asistida y los filtros que el cliente eligió o conservó. Se aplican tras su confirmación explícita.
- **Resultados del catálogo.** Servicios y prestadores registrados y visibles bajo las reglas de la 002, con sus datos públicos y paginación.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-701** Los tres casos claros de construcción, reparación y mantenimiento del conjunto ficticio permiten identificar la clasificación esperada, revisarla y obtener las mismas coincidencias que con los filtros manuales equivalentes. El 100 % de las búsquedas asistidas de la matriz exige confirmación.
- **SC-702** En los casos de aceptación se muestran como máximo tres alternativas y se aplica como máximo una por consulta asistida. Cero criterios sugeridos fuera del conjunto autorizado, inventados, inactivos u obsoletos se aplican. El 100 % de consultas válidas con cero coincidencias informa el vacío y permite ajustar los filtros.
- **SC-703** En el 100 % de las simulaciones de error o falta de respuesta, la espera al proveedor no supera 5 s y se presenta el aviso con la alternativa manual utilizable en un máximo de 8 s desde que se pide asistencia. Las consultas manuales de la matriz conservan sus resultados y paginación durante la falla.
- **SC-704** Cero llamadas al proveedor con entradas detectadas o dudosas y cero descripciones originales o datos personales ficticios en los registros inspeccionados. Cero credenciales de prueba aparecen en el navegador, los registros o los artefactos inspeccionados. En pruebas simultáneas, el 100 % de los intentos enviados se contabiliza y hay cero llamadas que excedan un tope, durante la pausa o una vez aplicado el corte.
- **SC-705** El 100 % de los recorridos de aceptación de interfaz se completa a 360, 768 y 1366 px, en la matriz de navegadores del proyecto, con los controles, los mensajes y los criterios de accesibilidad de CA-IA-15.
- **SC-706** Al sustituir el intérprete por un segundo simulador, el 100 % de las verificaciones de contrato y las regresiones aplicables de búsqueda y contratación mantienen su resultado esperado.
- **SC-707** Cada una de dos ejecuciones independientes con Gemini debe lograr al menos 18 clasificaciones correctas de 20 descripciones claras y 9 tratamientos correctos de 10 casos ambiguos, incompletos, con varios trabajos o sin clasificación aplicable. Para aceptar el modelo también debe aprobarse el 100 % de las pruebas automatizadas de privacidad, validación del catálogo, confirmación explícita y continuidad de la búsqueda manual.

**Protocolo de evaluación del modelo (D-705).**

1. Preparar 30 casos ficticios con expresiones cotidianas de Ayacucho y sin datos personales reales. Cubrir construcción, reparación y mantenimiento. Revisar y fijar antes de ejecutar la versión del conjunto, el catálogo de referencia y la expectativa por caso. Las clasificaciones esperadas deben corresponder a categorías, subcategorías o especialidades existentes y efectivamente activas en el catálogo real de WasiMaki. Los datos de oferta usados para reproducir los casos son ficticios.
2. Puntuar un caso claro como correcto cuando arroja la clasificación activa definida para ese caso. Para los demás casos, acordar previamente qué alternativas válidas son pertinentes, qué detalle falta o cuándo procede informar que no existe una clasificación aplicable. La evaluación usa estos criterios para decidir si el tratamiento fue correcto.
3. Una vez autorizadas, realizar dos ejecuciones independientes con el mismo conjunto y la misma configuración de Gemini, fuera de CI. Cada intento cuenta dentro de los topes de D-704. Comparar cada ejecución por separado con SC-707.
4. Conservar evidencia de cada ejecución con la fecha, el identificador y la configuración del modelo, las versiones del conjunto y del catálogo de referencia, y el resultado por caso. Las expectativas originales se preservan. Si una ejecución queda por debajo de un umbral, el modelo sigue pendiente de aceptación hasta analizar y corregir las causas y repetir la evaluación con los criterios fijados.

Estas verificaciones están previstas para la 007. La sustitución del adaptador en EQ-05 y el comportamiento del modelo en D-705 requieren evidencias propias. [EQ-05, EQ-07 y EQ-08](../../docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md) · [Estrategia de pruebas](../../docs/05-gestion/04-pruebas.md)

## Assumptions

- La 002 suministra el catálogo, su fuente de verdad y la búsqueda base. Se conserva la cobertura de Ayacucho, Carmen Alto, San Juan Bautista, Jesús Nazareno y Andrés Avelino Cáceres Dorregaray. La calificación depende de la 011 y las verificaciones de la 012. La disponibilidad visible sigue siendo la declarada por el prestador. [Especificación de 002](../002-prestadores-y-catalogo/spec.md) · [MVP y evolución](../../docs/05-gestion/06-mvp-y-evolucion.md)
- La interacción se plantea como una descripción editable dentro de la búsqueda web. La revisión de criterios es temporal para el recorrido. El historial de conversaciones queda fuera de esta entrega.
- El Product Owner indicó Google Gemini API como proveedor inicial y Gemini 3.1 Flash-Lite como modelo candidato. El 2026-12-10 lo sustituyó por `gemini-3.5-flash-lite` (ver Session 2026-12-10); los datos siguientes del 3.1 se conservan como historial. La verificación documental del 2026-12-07 identificó la versión estable `gemini-3.1-flash-lite` y a Perú entre las regiones admitidas. La tarifa estándar de pago publicada para texto es de US$ 0,25 de entrada y US$ 1,50 de salida por millón de tokens. Los límites de modelo publicados son 1 048 576 tokens de entrada y 65 536 de salida. Las cuotas efectivas dependen del proyecto y su nivel de servicio. Estos valores sirven de referencia y se verifican para el proyecto antes de implementar. [Modelo](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite) · [Regiones](https://aistudio.google.com/docs/available-regions) · [Precios](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite) · [Cuotas](https://aistudio.google.com/docs/rate-limits)
- Google advierte que los servicios gratuitos pueden usar las entradas y salidas para mejorar sus productos y restringe el envío de información personal a esa modalidad. Los servicios de pago tienen condiciones distintas y contemplan el registro por un periodo limitado. WasiMaki exige excluir datos personales del envío en cualquier modalidad. La consulta documental no confirma la cuota del proyecto ni aprueba un tratamiento de datos reales. [Condiciones de Gemini API](https://aistudio.google.com/docs/terms) · [Seguridad y privacidad del proyecto](../../docs/02-arquitectura-software/seguridad-y-privacidad.md)
- Para activar la asistencia con usuarios reales siguen pendientes la verificación y la aprobación de las condiciones de tratamiento aplicables al proyecto. También queda por definir el plazo de retención de los metadatos mínimos del diagnóstico, sujeto a NFR-704 y RC14.
- D-705 aprueba únicamente los criterios de evaluación. Las llamadas a Gemini, los gastos, la instalación de dependencias y la implementación requieren autorización aparte.

## Cierre académico (D-706)

| Categoría | Contenido |
| --- | --- |
| **Terminado** | US1, US2 y US3 con simuladores. Catálogo y lista cerrada, confirmación explícita, búsqueda manual, privacidad D-703, cuotas y presupuesto D-704/D-704a, retención D4, adaptador sustituible, accesibilidad (CA-IA-15 mediante EXC-007-01), integración real con Gemini en el entorno aislado y SC-707. |
| **Diferido para uso real** (no implementado ni habilitado) | Conexión de Gemini en la aplicación (T051 pública). Mecanismo de mayoría de edad (T067, solo diseñado). Supresión al eliminar cuentas (T068, depende de la 001). D3, C1, fecha de borrado de la demostración, 90 días de métricas en Azure y las seis observaciones de C7 (T054). Dictamen favorable (T049). |
| **Fuera del alcance académico** | Cualquier uso de Gemini por personas reales, la facturación y los cambios en Azure. |

Evidencia y criterios: [cierre académico](evidencia/cierre-academico.md).

## Fuera de alcance

- Búsqueda web o de prestadores externos, cotizaciones automáticas, diagnóstico técnico de la obra y reserva de disponibilidad.
- Creación de solicitudes, selección de prestadores o contratación por la IA, nuevas categorías, cambios a las reglas de visibilidad e incorporación de calificaciones o verificaciones pendientes.
- Audio, imágenes, adjuntos, geolocalización y conversaciones persistentes.
- Cambios retroactivos en decisiones, evidencias o tareas pendientes del MVP y cambios de datos, credenciales o infraestructura de Azure.

## Trazabilidad

| Necesidad | Calidad | Decisiones y responsabilidad | Verificación prevista |
| --- | --- | --- | --- |
| HU06 → RF11 | AC05 / EQ-05 | DA06 → ADR-007 y ADR-008. Catálogo y búsqueda con adaptador de interpretación sustituible. | PR05, CA-IA-19. PR12 conserva su carácter de prueba de arquitectura del proyecto. |
| HU06 → RF11 | AC08 / EQ-08 | DA05 → ADR-007 y ADR-008. Búsqueda por filtros disponible ante fallas de asistencia. | PR08, CA-IA-09 a CA-IA-12. |
| HU06 → RF11, con HU05 → RF09 y RF10 como base | AC04 / EQ-04, privacidad y adaptabilidad | DA03 y DA10 → ADR-004, ADR-006 y ADR-008. Catálogo valida los criterios, conserva las consultas públicas y minimiza el envío externo. | PR04 / CA-IA-18 con evidencia en T031 para ambas operaciones. CA-IA-01, CA-IA-05 a CA-IA-07, CA-IA-10, CA-IA-13 a CA-IA-17. Referencia EQ-07 para la matriz de dispositivos. |
| HU06 → RF11 | Precisión y comportamiento de la interpretación | ADR-008 y D-705. Evaluación con clasificaciones del catálogo vigente y necesidades ficticias de Ayacucho. | SC-707 y escenarios CA-IA-01 a CA-IA-05. |

### Matriz de permisos de PR04 / EQ-04 (CA-IA-18, T031)

| Operación | Visitante o sesión vencida | Sesión vigente sin perfil cliente | Sesión vigente con perfil cliente, incluido doble perfil |
| --- | --- | --- | --- |
| `POST /api/v1/busquedas/interpretacion` | 401 y cero llamadas al intérprete | 403 y cero llamadas al intérprete | Continúa a la validación de entrada, privacidad y consumo. |
| `POST /api/v1/busquedas/confirmacion` | 401 y ninguna consulta asistida | 403 y ninguna consulta asistida | Continúa a la revalidación del criterio y búsqueda, sin invocar al intérprete. |

T031 comprueba ambas operaciones con origen y cuerpos válidos y verifica la continuidad de los GET públicos de 002 con todos los actores.

[Historias de usuario](../../docs/01-analisis-de-sistema/02-historias-de-usuario.md) · [Requisitos funcionales](../../docs/01-analisis-de-sistema/03-requisitos-funcionales.md) · [ADR](../../docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) · [Trazabilidad del proyecto](../../docs/trazabilidad.md)

## Enmienda INC-007-05 · equivalencia de búsqueda (2026-12-14)

RF09, CA-BUS-01/02, CA-IA-01/05/06/07/10 y FR-706. Al confirmar una alternativa vigente, la misma selección debe devolver los mismos identificadores públicos, orden y total que la pantalla manual. La raíz conserva la regla de categoría de la 002. Para una subcategoría, Servicios exige esa clasificación exacta y Prestadores la especialidad declarada, aun sin publicaciones en ella. El filtro sugerido puede ser `categoria` o `especialidad`. La jerarquía oficial decide su aplicación. Se conserva la selección al cambiar de pestaña y se vuelve a la primera página. Se mantienen el distrito y la disponibilidad, incluido el valor falso. Un resultado vacío sigue vacío y una clasificación obsoleta se rechaza.

La comprobación compara ambos recorridos con expectativas calculadas a partir de las clasificaciones de cada servicio y las declaraciones de cada perfil, sin derivarlas del parámetro sugerido.
