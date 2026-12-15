# Contratos de diseño — 007 Asistente de Inteligencia Artificial

[OpenAPI 3.1.0](openapi.json) · [Plan](../plan.md) · [Modelo de datos](../data-model.md)

Las dos operaciones se incorporan solo en la composición `oferta-007`, del mismo origen HTTPS, bajo `/api/v1`. Comparten el Bearer opaco, la comprobación de `Origin`, los errores de WasiMaki y `Cache-Control: no-store`. El servidor exige sesión vigente y perfil cliente habilitado, aunque la interfaz ya haya comprobado el perfil. La búsqueda manual sigue usando los GET públicos de 002.

| Operación | Entrada y efecto | Respuestas principales |
| --- | --- | --- |
| `POST /busquedas/interpretacion` | Texto de hasta 500 caracteres y `Idempotency-Key` para el gesto explícito, generado por la interfaz. Autoriza, valida privacidad y consumo y realiza como máximo una llamada al proveedor. Resuelve las clasificaciones en WasiMaki. | 200 con 1–3 alternativas válidas, una solicitud de detalle o un aviso de que no hay clasificación aplicable. 422 para corrección de privacidad o límite total de entrada. 429 para cuota local o corte económico. 503 para pausa, indisponibilidad, timeout o resultado inválido. |
| `POST /busquedas/confirmacion` | Tipo de resultado, un criterio elegido, filtros manuales y paginación. Validación efectiva y lectura en el mismo contexto y bloqueo de revisión. La misma operación sirve para cambiar página con la alternativa aplicada. | 200 con la página de servicios o prestadores de 002 dentro del tipo indicado. 409 `CLASIFICACION_NO_VIGENTE` cuando la alternativa dejó de estar activa, sin buscar con el criterio obsoleto. |

El cliente no envía cuenta, permiso, token de Gemini ni versión de catálogo del proveedor. La consulta de confirmación es de solo lectura. No incorpora `Idempotency-Key`, ni modifica estado de negocio o presupuesto. La presunción temporal es la elección explícita de la interfaz, no un permiso nuevo sobre la oferta pública. Si el cliente quita la clasificación asistida, vuelve al flujo manual de 002.

## Idempotencia y errores

La interpretación usa la clave por demostración y cuenta, antes de todo envío. El servidor valida identidad, privacidad y forma, y compara las huellas locales. Una misma clave en curso, en conflicto, sin resultado recuperable o con una propuesta ya obsoleta devuelve un 409 seguro. Un resultado reproducible se devuelve con la autorización y vigencia verificadas y sin reservar ni llamar otra vez. La API comunica un bloqueo temporal de cuota local mediante 429 y `Retry-After` solo cuando un plazo fiable lo permita. El presupuesto agotado no anuncia un reinicio automático. HTTP 429 recibido de Gemini activa la pausa y se traduce en indisponibilidad de la asistencia. Ninguna respuesta pública incorpora datos sin validar del proveedor.

## Puertos internos previstos

- **Interpretar necesidad.** Puerto de salida de Aplicación. Entrada limitada al texto elegible y al plazo restante. Devuelve resultado semántico estructurado o un fallo técnico controlado, con metadatos mínimos de consumo. Gemini y los simuladores suministran implementaciones intercambiables.
- **Admitir y cerrar intento.** Puerto operativo de consumo, idempotencia y circuito. Recibe la cuenta del servidor y las huellas locales. Reserva en una transacción corta y devuelve admisión, resultado idempotente o motivo seguro de bloqueo. La persistencia captura el resultado normalizado de WasiMaki.
- **Resolver y buscar en Catálogo.** Interfaces públicas de identidad, clasificación y revisión existentes. La consulta confirmada propaga el contexto transaccional a la implementación oficial de búsqueda de 002. Las reglas de oferta y las páginas se mantienen compartidas.

La salida JSON del proveedor es privada al adaptador. Solo admite descriptores breves de clasificación y estados de interpretación. El servidor asigna identificadores, nombres visibles y mensajes de WasiMaki. Las claves técnicas de acceso al proveedor se gestionan únicamente en infraestructura.

## Compatibilidad OpenAPI

El documento contiene referencias locales, comparte las definiciones equivalentes de seguridad y parámetros, y reutiliza los esquemas de distrito y páginas de 002. La composición ejecutable futura debe empaquetar el contrato como extensión separada y mantener la correspondencia exacta entre router y OpenAPI. Los inventarios previos deben permanecer iguales. Esta fase conserva el artefacto de diseño únicamente bajo `specs/007-asistente-ia/`.

## Semántica de la confirmación · INC-007-05

El cliente conserva el par original `filtro` y `clasificacionId` de la propuesta. El contrato HTTP 007 admite ambos valores del filtro. Tras validar la entrada y comprobar la vigencia de la clasificación y de su padre, el servidor adapta el criterio a los parámetros existentes de la 002.

| Nivel vigente | Servicios | Prestadores |
|---|---|---|
| Raíz | `categoria` con la raíz | `categoria` con la raíz |
| Subcategoría | `categoria` con el ID de la hija | `especialidad` con el ID de la hija |

Los GET de 002 mantienen su contrato. Una clasificación que pierde vigencia produce 409. Una búsqueda válida sin oferta devuelve 200, lista vacía y total cero.
