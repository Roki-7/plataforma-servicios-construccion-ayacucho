# T044 · Cuotas activas del proyecto de Google AI Studio

**Estado** · **CERRADA el 2026-12-10** con los valores que el PO verificó personalmente en AI Studio (tabla al final). Claude no tiene acceso al proyecto; los valores son la declaración del PO, sin captura adjunta.

## Lo que acredita la documentación pública (2026-12-10)

Fuentes: [Límites](https://aistudio.google.com/docs/rate-limits) · [Facturación](https://aistudio.google.com/docs/billing) · [Precios](https://aistudio.google.com/docs/pricing)

- **Cómo se miden los límites.**
  - Se miden en RPM, TPM de entrada y RPD, y se aplican **por proyecto, no por clave**.
  - El RPD se reinicia a medianoche del Pacífico.
  - Superar cualquiera de ellos produce un error. Google advierte que no están garantizados.
- **Límites del nivel gratuito.** La página **no publica** RPM, TPM ni RPD para `gemini-3.1-flash-lite` ni para `gemini-3.5-flash-lite` (comprobado de nuevo el 2026-12-10; para el 3.5 solo publica los tokens encolados de Batch de los niveles de pago). Se consultan por proyecto en <https://aistudio.google.com/rate-limit>. Hay cifras en un foro, aportadas por usuarios; no son oficiales y no se usan.
- **Niveles de pago.**
  - Nivel 1: requiere facturación y una recarga previa de US$5.
  - Niveles 2 y 3: según el gasto acumulado.
  - Los ascensos son automáticos.
  - Límite de gasto cada 10 minutos: Nivel 1, US$10; Niveles 2 y 3, US$200.
- **Precios.**
  - Nivel gratuito: entrada y salida gratuitas.
  - Nivel de pago: US$0,25 por millón de tokens de entrada de texto y US$1,50 por millón de salida, razonamiento incluido.
  - Estos precios coinciden con los de research R-703 para `gemini-3.1-flash-lite`.
  - **`gemini-3.5-flash-lite`, el modelo elegido el 2026-12-10** ([página del modelo](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)):
    - nivel gratuito: entrada y salida gratuitas; la caché de contexto no está disponible;
    - nivel de pago estándar: **US$0,30** por millón de tokens de entrada y **US$2,50** por millón de salida, pensamiento incluido. Coinciden con los indicados por el PO;
    - reserva de D-704a revisada: 2 048 × 0,30 + 256 × 2,50 = **1 254,4 µUS$ (1 254 400 nanodólares)** por intento.
- **Facturación.**
  - Las cuentas nuevas empiezan en el nivel gratuito.
  - Pasar al nivel de pago exige vincular facturación y pagar por adelantado o a posteriori. Con saldo prepago en 0, todas las claves fallan con HTTP 402.
  - Desde el 2 de marzo de 2026, los créditos de bienvenida de Google Cloud no sirven para Gemini API.
- **Cuenta institucional.**
  - Según los términos, una cuenta empresarial de Workspace cuenta como **servicio de pago** para AI Studio.
  - El acceso a Gemini API es de pago solo mediante un proyecto de Cloud con facturación activa.
  - **No hay que suponer** que una cuenta institucional sea gratuita, ni que aporte cuota adicional. Una suscripción estudiantil tampoco acredita cuota (R-703).

## Lo que debe registrar el PO

Sin capturar claves y con la facturación desactivada:

| Dato | Valor |
| --- | --- |
| Fecha y hora de la consulta | 2026-12-10, informada por el PO |
| Proyecto (sin identificadores sensibles) | `Default Gemini Project` |
| Tipo de cuenta: personal, Workspace o institucional | No informado. El nivel gratuito sin facturación descarta una cuenta Workspace de pago |
| Nivel informado por AI Studio | **Gratuito** |
| Facturación vinculada (debe ser «no») | **No**: sin facturación configurada |
| Modelo y método | `gemini-3.5-flash-lite` · Interactions `v1` (y `countTokens` `v1beta` para calibrar) |
| RPM, TPM y RPD efectivos de `gemini-3.5-flash-lite` | **15 RPM · 250 000 TPM de entrada · 500 RPD** |
| ¿Figura `gemini-3.5-flash-lite` como disponible en el proyecto? | **Sí** |

**Regla de aplicación.** WasiMaki aplica lo más restrictivo entre D-704 y lo registrado. Si el RPM efectivo fuera menor que 3 por cuenta, o el RPD menor que 150 global, los topes de `LimitesAsistencia007` se reducen antes de T052. Si el TPM fuera menor que 2 048 × RPM, se reduce la concurrencia.

## Compatibilidad de D-704a con las cuotas verificadas

| Cuota del proyecto | Control de WasiMaki | Peor caso | Margen |
| --- | --- | --- | --- |
| 15 RPM | **10 por minuto globales** (nuevo, `minutoGlobal`) y 3 por minuto por cuenta | 10 solicitudes en cualquier ventana de 60 s | 5 RPM |
| 250 000 TPM | 2 048 tokens de entrada por solicitud × 10/min | 20 480 TPM | 8 % de la cuota |
| 500 RPD (día del Pacífico) | 150 en cualquier ventana móvil de 24 h | 300 en un día natural (puede abarcar dos ventanas) | 200 RPD. La calibración, si `countTokens` contara, suma 90: 390 < 500 |
| Nivel gratuito | Reserva interna de 1 254 400 nanodólares por intento; corte en US$2 | Cargo real US$0 | — |

**Implementación del tope global por minuto:**

- Código: `AdmisionAsistenciaPostgres`, `minutoGlobal: 10`. Se cuenta tras el bloqueo de la demostración, igual que los demás topes.
- Las reservas cerradas sin envío no cuentan.
- Respuesta: 429 `LIMITE_ASISTENCIA_ALCANZADO` con una espera calculada ≤ 60 s.
- Pruebas: `cuotas-y-circuito.spec.ts`.
  - 16 cuentas simultáneas en dos réplicas obtienen 10 reservas y 6 esperas ≤ 60 s; el cupo se libera al salir de la ventana.
  - Las reservas sin envío no consumen el tope.
  - Mutaciones detectadas: 2 de 2.
- Las suites funcionales que no prueban cuotas (`catalogo-y-confirmacion`, `interpretacion` y el servidor E2E) ya ampliaban de forma explícita los topes por cuenta y diarios. También amplían `minutoGlobal`.

**Herramienta de calibración.** Separa las solicitudes 6,1 s, así que hace como máximo 10 por minuto. Google no publica el límite propio de `countTokens`, así que se aplica el mismo ritmo.

**Por qué no lo verifica Claude.** Las cuotas solo se ven con la sesión del PO en <https://aistudio.google.com/rate-limit>. En el repositorio y en este equipo no hay clave ni sesión de Google, y la documentación no publica las cifras del nivel gratuito.
