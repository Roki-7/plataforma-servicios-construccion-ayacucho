# Plan de implementación — 007 Asistente de Inteligencia Artificial

**Rama** · `007-asistente-ia` · **Fecha** · 2026-12-07 · **Estado (2026-12-12)** · Cierre académico D-706. La activación para personas reales queda diferida ([cierre académico](evidencia/cierre-academico.md)).

**Entrada** · [Especificación y decisiones aprobadas D-701 a D-705](spec.md) · [Lista de calidad](checklists/requirements.md)

## Resumen

HU06 y RF11 incorporan a `/buscar` una asistencia opcional para clientes autenticados. La funcionalidad vive en Catálogo y búsqueda. Un adaptador backend interpreta una descripción apta y propone términos. WasiMaki los traduce a clasificaciones vigentes, ofrece hasta tres alternativas y reutiliza la búsqueda de 002 tras la confirmación. La búsqueda manual es pública y sigue disponible ante cualquier fallo de asistencia.

El diseño incluye una extensión optativa `oferta-007` sobre la composición completa de 006 y dos operaciones. La primera prepara la propuesta y, solo si los controles se satisfacen, invoca el intérprete. La segunda valida el criterio y consulta la oferta con el mismo contexto transaccional. El candidato es `gemini-3.5-flash-lite` (decisión del PO del 2026-12-10; antes, Gemini 3.1 Flash-Lite). Su habilitación real queda sujeta a las comprobaciones y autorizaciones de [investigación](research.md).

## Contexto técnico

| Área | Decisión |
| --- | --- |
| Lenguaje y ejecución | TypeScript 6, Node.js 24 LTS según los manifiestos del repositorio. Monolito NestJS y web React + Vite. Cliente HTTPS nativo del servidor para el adaptador candidato. |
| Persistencia | PostgreSQL y el patrón existente de unidad de trabajo. Registros aditivos de admisión, idempotencia y pausa de la 007. Redis conserva su responsabilidad de caché en 002. |
| Contrato | OpenAPI 3.1.0 bajo `/api/v1`. Bearer opaco de 001, validación estricta con el middleware existente, y representaciones y filtros de búsqueda de 002. |
| Plataforma | Backend Linux y web responsive a 360, 768 y 1366 px. La validación usa entornos descartables aislados. La ejecución en Azure existente queda para una fase autorizada. |
| Verificación | Jest, Supertest, Vitest, Playwright y dependency-cruiser que ya usa el repositorio. PostgreSQL real aislado para concurrencia y transacciones. Simuladores en CI. |
| Límites de operación | 3/min y 15/24 h por cuenta, 10/min y 150/24 h globales (cuotas del proyecto: 15 RPM, 250 000 TPM y 500 RPD), 3 000 intentos o US$2 estimados por demostración. Entrada de hasta 500 caracteres y 2 048 tokens totales con la lista cerrada del catálogo (D-704a, 2026-12-10; antes 1 024), salida de hasta 256 tokens con razonamiento. |
| Latencia | Máximo de 5 s en la llamada externa y de 8 s desde el gesto hasta el aviso con filtros utilizables ante falla. Se verifica en PR08 con dependencias simuladas. |

## Verificación de la constitución

| Principios | Comprobación preliminar y después del diseño |
| --- | --- |
| I, II y XII | Catálogo y búsqueda mantiene la propiedad de clasificaciones y consultas. La 007 es una funcionalidad del mismo monolito. La orquestación vive en Aplicación y el proveedor y la persistencia en Infraestructura. Las dependencias apuntan a los puertos del negocio. |
| III, V y VIII | La asistencia y la confirmación consultan oferta. Las transacciones, estados, avisos, pagos directos e invariantes de las funcionalidades de negocio mantienen sus propios flujos. El control operativo 007 se coordina en transacciones locales independientes. |
| IV y VII | Se reutiliza la autorización 001 y el servidor revalida perfil y criterios. La descripción se verifica localmente antes de salir. El contrato usa JSON en español, paginación compatible, errores estables, `Origin` e idempotencia en la operación que consume cuota. |
| VI | Contrato de interpretación independiente, tiempo límite, pausa, recuperación compartida y alternativa manual. PR05 prueba la sustitución y PR08 mide la degradación. |
| IX, X y XI | Los 19 escenarios se vinculan a verificaciones con datos ficticios. Se conserva el stack existente. D-705 exige evidencia separada, y la trazabilidad se actualiza al implementar. |

La revisión del diseño conserva las reglas de 001–006 y no requiere enmiendas arquitectónicas. La comprobación documental no acredita pruebas de comportamiento. La integración y la activación de Gemini tienen condiciones explícitas más adelante. [Constitución 1.0.1](../../.specify/memory/constitution.md) · [Arquitectura](../../docs/02-arquitectura-software/arquitectura-inicial.md) · [ADR-007 y ADR-008](../../docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)

## Estructura del proyecto

### Artefactos de la funcionalidad

- [Investigación](research.md) documenta las decisiones, alternativas y comprobaciones del proveedor.
- [Modelo de datos](data-model.md) describe los estados transitorios y los registros operativos.
- [Contrato HTTP](contracts/openapi.json) y [puertos y convenciones](contracts/README.md) fijan la interfaz prevista.
- [Guía de validación](quickstart.md) describe los escenarios reproducibles después de implementar.

### Ubicación prevista del código

```text
tecnologia/
├── backend/
│   ├── contracts/asistente-ia.openapi.json
│   ├── src/
│   │   ├── composicion/                         registro optativo de oferta-007
│   │   └── modulos/catalogo/
│   │       ├── dominio/                         reglas de selección y consumo
│   │       ├── aplicacion/                      interpretación, confirmación y puertos
│   │       ├── infraestructura/                 adaptador de Gemini y persistencia
│   │       └── presentacion/                    controladores de las dos operaciones
│   └── test/                                    unit, contract, integration, architecture
└── frontend/
    ├── src/features/prestadores-catalogo/        panel y caso de uso de asistencia en /buscar
    └── test/                                    unit y e2e de asistente-ia
```

Son destinos del diseño. La composición se conecta en la raíz existente, con modos deshabilitado, simulado y Gemini. El modo real se habilita solo tras comprobar los requisitos operativos. El contrato normativo de la 007 vive en `specs/` y el espejo se incorporará durante la implementación autorizada.

## Flujos y decisiones de diseño

1. **Acceso y envío.** La UI consulta el perfil con la integración existente y ofrece la asistencia cuando corresponda. La autorización efectiva siempre la decide el servidor con `UsuariosAcceso.exigir` y perfil cliente habilitado. La cuenta con los dos perfiles participa como cliente. Cada gesto explícito lleva una clave idempotente y un borrador vigente. La UI y el adaptador omiten reintentos automáticos, incluso ante fallas de red o de sesión.
2. **Validez y privacidad.** Rechazar cuerpos desconocidos, Unicode inválido y texto vacío o fuera del límite. Evaluar localmente el texto exacto que se enviaría, con bloqueo ante datos personales, indicios dudosos o validación inconclusa. La corrección queda a cargo del cliente. Solo sale la descripción mínima más la envoltura fija de interpretación y se exige una cota de entrada demostrable. Credencial restringida del servidor, endpoint fijo, cabecera, redirecciones rechazadas y mensajes y métricas controlados.
3. **Consumo y recuperación.** La admisión en PostgreSQL confirma la reserva antes de enviar. La misma cuenta comparte su cuota entre sesiones y réplicas. La activación de la pausa y el inicio del despacho se serializan con la fila de demostración. Se descarta una reserva que quedó pendiente de despacho al cambiar la generación. El bloqueo se libera antes de esperar la respuesta externa. Mantener la reserva ante un resultado incierto y no repetir la intención. Después de tres fallos técnicos consecutivos o un HTTP 429, impedir nuevos despachos durante al menos 60 s o la espera mayor indicada. Tras la pausa, la siguiente solicitud elegible puede comprobar la recuperación. La indisponibilidad de este control mantiene la vía manual.
4. **Interpretación y confirmación.** *Decisión I-4, opción A (2026-12-10).* Antes de admitir, la Aplicación lee el catálogo vigente y elige el vocabulario cerrado con `seleccionarVocabulario007`: el catálogo completo o, si no cabe, la selección progresiva por categorías. Con esta lista, el adaptador construye el `enum` del esquema. Si ninguna lista cabe, se responde 503 sin reservar cuota y la búsqueda manual sigue disponible. Lo que no figure en la lista enviada se descarta. El adaptador devuelve nombres candidatos acotados y estados. Catálogo resuelve por nombre normalizado y jerarquía oficial y muestra solo referencias vigentes. Mantener distrito y disponibilidad declarada como selecciones manuales. Ante datos insuficientes, devolver un mensaje controlado para completar o continuar con filtros. Al confirmar y paginar la consulta asistida, comprobar actividad efectiva y ejecutar la consulta oficial de 002 en el mismo contexto PostgreSQL, bajo bloqueo compartido. Rechazar vigencia perdida antes de buscar. La ruta pública y su caché permanecen independientes.
5. **Tiempo y accesibilidad.** Aplicar un presupuesto backend de diseño de hasta 7 s para dejar margen a la interfaz. Propagar la cancelación y asignar plazos acotados a conexión, bloqueos, validación y cierre. Acotar la espera externa al menor valor entre 5 s y el plazo restante que preserve margen para responder. El navegador conserva los filtros utilizables, aplica su propio plazo de 8 s desde el gesto y descarta resultados de gestos invalidados, incluso al cerrar sesión o cambiar de cuenta. Etiquetar los controles, anunciar el estado y permitir revisión y confirmación con teclado y lector de pantalla.

## Compatibilidad 001–006

La composición agrega solo las dos operaciones de 007. Los inventarios acumulados previstos son 17, 40, 58, 65, 71 y 74 para 001–006, y 76 al componer 007. Los contratos preexistentes conservan método, ruta, componentes y representaciones públicas. [Contrato 007](contracts/openapi.json)

En esta fase se comprobó que los seis contratos previos coinciden con sus espejos del backend. El compositor OpenAPI del repositorio aceptó la extensión y confirmó los inventarios indicados sin colisiones. Los esquemas nuevos se compilaron con Ajv y se probaron con entradas y respuestas representativas. La compatibilidad en ejecución queda para la regresión prevista.

| Funcionalidad | Frontera que se conserva | Comprobación prevista al implementar |
| --- | --- | --- |
| 001 Usuarios y acceso | Bearer opaco, renovación y perfiles habilitados. La cuenta procede de la sesión vigente. | Matriz visitante, sesión vencida, cliente, prestador exclusivo y doble perfil. Regresión de sesiones y contratos. |
| 002 Prestadores y catálogo | GET públicos, filtros, visibilidad, paginación y estado efectivo de las clasificaciones. La caché pública sigue bajo 002. | Equivalencia de consulta, cambio de vigencia entre revisión y confirmación, orden y página, especialidad y padre inactivos y proveedor caído. |
| 003 Solicitudes y cotizaciones | La búsqueda asistida precede al flujo existente. 003 sigue verificando su propia elegibilidad y versión. | Composición, consulta de oferta y alta o publicación de solicitud con las validaciones de 003. |
| 004 Contratación | Elegibilidad de cotización, aceptación, autorización, idempotencia e índice de contratación activa. | Regresión de contrato, selección y concurrencia, también al sustituir el intérprete para PR05. |
| 005 Finalización y conformidad | Conformidad y estados de solicitud y contratación coordinados por sus propietarios. | Regresión de composición y transición atómica. |
| 006 Notificaciones | Avisos registrados y entrega externa desacoplada. La disponibilidad de Gemini no participa en la entrega ni en la operación de negocio. | Composición e integración de avisos con la extensión desactivada y con la asistencia degradada. |

## Estrategia de verificación

| Cobertura | Evidencia prevista |
| --- | --- |
| CA-IA-01 a CA-IA-08 | Unidad de reglas y selección, integración de catálogo real aislado con oferta ficticia, contrato y recorrido web con simulador. Medir consulta idéntica con filtros equivalentes y cero aplicación antes de confirmar. |
| CA-IA-09 a CA-IA-12 | PR08 con reloj y transporte controlables, pruebas simultáneas en PostgreSQL, caída y reinicio, límites por cuenta y globales, reserva de coste, pausa y recuperación. Medir 5 s externos y ≤8 s percibidos desde el gesto. |
| CA-IA-13, CA-IA-14, CA-IA-16 a CA-IA-18 | Validación backend con centinelas ficticios claros y dudosos, ausencias, hallazgos y desbordes. En navegador, comprobar el aviso previo, bloqueo, corrección y nuevo gesto. T031 aporta la evidencia de PR04/EQ-04 para ambos POST. Verificar credenciales, registros, esquemas y ausencia de egress de Gemini en CI. |
| CA-IA-15 | Chromium, Firefox y WebKit a 360/768/1366 px. Recorridos por teclado y verificación de etiquetas, foco, mensajes y lector de pantalla. |
| CA-IA-19 | PR05, segundo adaptador simulado y regresiones de búsqueda y contratación. |
| D-705 / SC-707 | Conjunto fijo de 30 casos ficticios, comparado en dos ejecuciones reales autorizadas fuera de CI. Cada ejecución alcanza como mínimo 18/20 y 9/10. CI verifica con simuladores el 100 % de los controles críticos aprobados. |

[Guía de validación y regresión](quickstart.md) · [Trazabilidad de la especificación](spec.md#trazabilidad)

## Riesgos y condiciones para habilitar

| Riesgo | Control o evidencia requerida |
| --- | --- |
| Cuota menor, revisión incompatible, retiro del modelo o proyecto sin acceso | Verificar en el proyecto de AI Studio el modelo y la revisión aplicables, la cuota efectiva, modalidad de facturación, tipo de clave y disponibilidad. Revalidar los datos al integrar. Evitar que otra clave o una suscripción estudiantil se interpreten como cuota adicional. |
| La cota de 2 048 tokens (D-704a) no puede acreditarse localmente | Exigir una cota válida de la solicitud completa y la compatibilidad de `store:false` y del techo de 256 tokens de salida. Mientras falte esa evidencia, el modo real permanece deshabilitado. |
| Interpretación incorrecta o propuesta sin alternativa válida | Validación local estricta, mensajes controlados, filtrado por catálogo y confirmación. D-705 decide la aceptación del modelo. La clasificación desconocida nunca se aplica. |
| Pérdida de respuesta, retención de conexiones o restauración de una base anterior | Reservas duraderas e idempotencia. Plazos propios de 007, cero conexiones retenidas durante espera externa. Restauraciones requieren comprobar continuidad de los acumulados antes de reactivar. |
| Privacidad o elegibilidad de audiencia insuficientes | Confirmar términos, uso de datos, región y audiencia permitidas antes de envío real. Definir y aprobar la retención de metadatos antes de atender usuarios reales. Aplicar D-703 y probar que no hay tráfico para entradas dudosas. |
| Dependencia de proveedor en pruebas o gasto no autorizado | CI usa simuladores. D-705 real, gastos e implementación requieren autorización separada. Ninguna activación automática de modalidad de pago. |

No hay decisiones de producto que deban reabrirse para este plan. Quedan comprobaciones de integración con el proveedor y una decisión operativa de retención antes de usuarios reales. El diseño puede verificarse con simuladores aun si un requisito de habilitación externa no se cumple.

## Corrección INC-007-05 · RF09 / FR-706

Mantener el contrato HTTP, el criterio original de la propuesta y los predicados SQL públicos. Obtener el nivel junto con la comprobación de actividad bajo el bloqueo compartido de revisión. Aplicar el filtro por tipo de resultado en la confirmación. La pantalla ya traduce los selectores manuales y envía intacta la alternativa asistida. Verificar las rutas HTTP sobre PostgreSQL desechable y el cambio de pestañas en navegador con intérprete simulado. Sin migraciones ni llamadas externas.
