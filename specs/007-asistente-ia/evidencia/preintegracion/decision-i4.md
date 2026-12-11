# Decisión I-4 · Lista cerrada de clasificaciones y enmienda D-704a

**Fecha** · 2026-12-10 · **Decisión del PO** · Opción A, aprobada con controles de tamaño y consumo · **Estado** · Implementada y verificada con simuladores. Sin llamadas reales.

## 1. Medición del catálogo

**Fuente.** Catálogo de referencia de D-705 (`corpus-d705.json`, manifiesto `catalogo-construccion-ayacucho` 0.1.0):

- 85 clasificaciones: 14 categorías y 71 subcategorías.
- Sin homónimos.
- Nombre medio de 41,3 caracteres; el más largo tiene 87.

**Medición.** Hecha con el adaptador real (`gemini-interactions-007.ts`), sin red. Google no publica un tokenizador local, así que se dan tres valores:

- **Estimación** con la aproximación oficial de unos 4 caracteres por token ([Tokens](https://aistudio.google.com/docs/tokens)).
- **Estimación pesimista** con 3 caracteres por token.
- **Cota demostrable** por bytes UTF-8 (ver [cota-tokens.md](cota-tokens.md)).

| Parte de la solicitud | Caracteres | ~4 c/token | 3 c/token | Cota por bytes |
| --- | --- | --- | --- | --- |
| Instrucciones | 500 | 125 | 167 | 655 |
| Esqueleto del esquema (sin lista) | 432 | 108 | 144 | 433 |
| Lista cerrada: 85 nombres (`enum`) | 3 764 | 941 | 1 255 | 4 633 |
| Lista cerrada: solo 14 categorías | 547 | 137 | 183 | 665 |
| Texto más largo del corpus D-705 | 81 | 21 | 27 | 110 |
| Texto máximo admitido (500 caracteres) | 500 | 125 | 167 | 701 |
| Envoltura del turno (reserva) | — | 64 | 64 | 64 |
| **Total: lista completa + texto del corpus** | | **1 259** | **1 656** | 5 978 |
| **Total: lista completa + 500 caracteres** | | **1 363** | **1 796** | 6 569 |

**Conclusiones.**

1. Con 1 024 tokens la lista no cabe en ningún escenario: ni siquiera con la estimación oficial, porque la lista sola ya suma unos 941 tokens.
2. Con **2 048 tokens** cabe la lista completa con cualquier texto admitido:
   - con la estimación oficial, con un margen de unos 685 tokens;
   - con la pesimista, con unos 252.
3. La cota por bytes es una garantía, no una estimación, y exagera mucho:
   - Sin calibrar, el catálogo completo no cabe ni en 2 048.
   - La selección progresiva se reduce entonces a las 14 categorías (cota de 1 939 con el texto del corpus).
   - Para enviar la lista completa con garantía hace falta la calibración autorizada de T047.

## 2. Enmienda D-704a (formal)

| Parámetro | Antes | Ahora |
| --- | --- | --- |
| Tokens de entrada totales (instrucciones, esquema, lista y texto) | 1 024 | **2 048** |
| Tokens de salida, razonamiento incluido | 256 | 256, sin cambios |
| Solicitudes: 3/min y 15/24 h por cuenta; 150/24 h globales | — | Sin cambios |
| Espera al proveedor y alternativa manual | 5 s y 8 s | Sin cambios |
| Corte de la demostración | 3 000 intentos o US$2 | Sin cambios |
| Reserva estimada por intento | 640 000 nanodólares | 896 000 (2 048 × 0,25 + 256 × 1,50 µUS$, `gemini-3.1-flash-lite`). **Revisada a 1 254 400** (2 048 × 0,30 + 256 × 2,50 µUS$) al elegir `gemini-3.5-flash-lite` |
| Intentos hasta el corte económico | 3 000 (el tope de intentos llegaba primero) | 2 232 con el 3.1. **1 594** con el 3.5: US$2 llega primero |

**Justificación.** La medición del apartado 1 muestra que la lista cerrada no cabe en 1 024. 2 048 es el menor valor redondo que admite la lista completa con el texto máximo, incluso con la estimación pesimista.

La ampliación aumenta solo la reserva estimada. El presupuesto de US$2 se conserva: se alcanza con menos intentos.

En el nivel gratuito del proveedor el coste facturado es 0. La reserva es un control interno de referencia.

## 3. Implementación

| Pieza | Archivo | Comportamiento |
| --- | --- | --- |
| Límite único | `aplicacion/validar-descripcion-asistida.ts` | `limiteEntradaTokens007 = 2048`. Se valida primero forma y privacidad (`validarTextoAsistido`) y después la cota. |
| Puerto | `aplicacion/puertos/asistencia-ia.ts` | `CandidataVocabulario007` contiene nombre y padre oficiales, sin identificadores. El intérprete recibe `control.vocabulario`, y `cotaEntrada(texto, vocabulario)` mide la lista. |
| Selección | `aplicacion/vocabulario-asistido-007.ts` | Envía el catálogo completo si cabe. Si no, las categorías y grupos completos de subcategorías, de menor a mayor coste, mientras quepan. Si no cabe ninguna lista, devuelve `null`. |
| Caso de uso | `aplicacion/interpretar-busqueda.ts` | Lee el catálogo vigente **antes de admitir**. Sin una lista apta responde 503 (o 422 si el texto es la causa), sin reservar ni llamar. Descarta lo que no esté en la lista enviada y resuelve el resto contra los identificadores oficiales vigentes. Sin clasificación válida responde `SIN_CLASIFICACION`, con un mensaje que invita a corregir o usar los filtros; con una necesidad poco clara, `ACLARACION_NECESARIA`. |
| Adaptador | `infraestructura/asistente-ia/gemini-interactions-007.ts` | `enum` dinámico en `nombre`; ya no pide `padre`. Un homónimo se etiqueta como «Nombre (Padre)» y se traduce al nombre y padre oficiales. Sin lista no envía nada. Rechaza un `total_input_tokens` mayor que 2 048. |
| Cota | `infraestructura/asistente-ia/cota-tokens-gemini-007.ts` | Se compone de base, envoltura, una entrada por etiqueta y texto. La calibración por etiqueta se liga a la huella de las instrucciones y del esqueleto. Una etiqueta sin calibrar usa la cota por bytes. |
| Reserva | `persistencia/admision-asistencia-007.ts` y `metricas-asistencia-007.ts` | 1 254 400 nanodólares (`gemini-3.5-flash-lite`) |
| Composición | `composicion/oferta-007.ts` | El mismo `CatalogoVigentePostgres` sirve para el vocabulario y para el resolvedor. 001–006 no cambian. |

## 4. Verificación con simuladores (2026-12-10, Node 24.15)

| Suite | Resultado |
| --- | --- |
| Unidad backend `asistente-ia` | **129/129**, incluidas `vocabulario-cerrado` 16/16 y `cota-tokens-gemini` 15/15 |
| Contrato: `gemini-interactions` | **30/30**, con `enum`, homónimos, etiquetas desconocidas, catálogo que no cabe y 429 |
| Contrato: resto de `asistente-ia` | 41/41 |
| Integración `vocabulario-cerrado`, PostgreSQL aislado | **9/9**: lista igual a las 8 vigentes, catálogo cambiante, homónimo, inactiva descartada, aclaración, error, 6 solicitudes concurrentes → 3 envíos y 2 688 000, corte económico en el intento 2 232, rechazo por privacidad sin consumo |
| Integración: resto de `asistente-ia` | admisión 9 · arranque 6 · catálogo 15 · cuotas 22 · privacidad 29 · sustitución 12, todas aprobadas |
| Arquitectura | 11/11 |
| `tsc` y `eslint` | Sin errores |
| Mutaciones (I-4) | 6 de 6 detectadas: sin filtro de lista, sin vocabulario al intérprete, `enum` abierto, etiqueta sin traducir, reserva antigua, sin selección progresiva |

**Observaciones de entorno.**

- `privacidad-y-salida` terminó una vez con 0xC0000409, el cierre de Node 24 en Windows ya registrado. Repetida sola, pasó 29/29.
- `contratacion-por-adaptador` necesita el entorno de la 003 y su autorización de T040. No se ejecutó.

## 5. Propuesta de cierre de T044, T045, T047 y T049

Nada de esto se ha ejecutado: requiere autorización expresa.

### Decisión previa del PO: el modelo

**Resuelta el 2026-12-10:** `gemini-3.5-flash-lite`. Ver [modelo-y-calibracion.md](modelo-y-calibracion.md).

- `gemini-3.1-flash-lite` tiene como retiro más temprano el 7 de mayo de 2027.
- `gemini-3.5-flash-lite` es su sustituto y no tiene fecha de retiro anunciada.
- La calibración y D-705 dependen del modelo: hay que elegirlo antes de calibrar.

### T044 · Cuotas (sin llamadas)

1. En AI Studio, proyecto correcto, abrir <https://aistudio.google.com/rate-limit> y completar la tabla de [cuotas.md](cuotas.md):
   - tipo de cuenta;
   - nivel;
   - facturación vinculada: **no**;
   - RPM, TPM y RPD del modelo elegido.
2. **Criterios de cierre:**
   - RPD del proyecto ≥ 150 y RPM ≥ 3; si no, se reducen `diaGlobal` y `minutoCuenta`;
   - TPM del proyecto ≥ 2 048 × RPM; si no, se reduce la concurrencia global.
   - Cada ajuste se registra.

### T045 y T047 · Lote único de calibración autorizada

Requiere la clave restringida de T046, inyectada solo en una consola local de validación, nunca en el repositorio ni en la CI.

| Paso | Llamadas | Coste |
| --- | --- | --- |
| a. `countTokens` de cada una de las 85 etiquetas y de los textos de prueba | 85 + ~5 | Según la [página de facturación](https://aistudio.google.com/docs/billing), no se facturan ni consumen cuota de inferencia |
| b. `POST /v1/interactions` con texto sintético: lista completa, solo categorías y texto de 500 caracteres. Comprueba la disponibilidad de `v1` y del modelo, la necesidad de `Api-Revision` y el uso real (`usage.total_input_tokens`). | **≤ 5** | Cuentan en D-704. Reserva de 896 000 nanodólares cada una (≤ US$0,0045 de referencia; US$0 en el nivel gratuito) |
| c. Calcular `tokensBase` = uso real − Σ etiquetas − texto, más un 10 % de margen. Fijar `margenPorEntrada` con el mayor desvío observado. Registrar `CalibracionVocabulario007` con la huella `439c6303…5800`. | 0 | — |
| d. Comprobar que la cota calibrada es **≥ el uso real** en las 5 llamadas. Si alguna lo supera, se amplía el margen o se registra que no queda acreditada. | 0 | — |

**Criterios de cierre:**

- T045: las llamadas devuelven `completed` con `v1`, y queda registrado si `Api-Revision` es necesaria.
- T047: `cotaAcreditada(catálogo vigente) === true`, la verificación d. sale favorable y la evidencia está en [cota-tokens.md](cota-tokens.md).

### T049 · Dictamen favorable, con todas estas condiciones

1. T044, T045 y T047 cerradas según los criterios anteriores.
2. T046 y T048 ya cerradas.
3. I-4 resuelta (este documento).
4. Gemini seguiría deshabilitado hasta la autorización de integración de T051.
5. I-5, la audiencia de usuarios reales, no bloquea D-705 con corpus sintético; sí bloquea a usuarios reales (T054).
