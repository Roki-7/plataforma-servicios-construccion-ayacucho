# Specification Quality Checklist: 003 — Solicitudes y cotizaciones

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-11-26
**Updated**: 2026-11-26 (tras la revisión de calidad)
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs) — **con salvedad**, ver Notas
- [x] Focused on user value and business needs
- [ ] Written for non-technical stakeholders — **parcial; no se declara cumplido**, ver Notas
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [ ] Feature meets measurable outcomes defined in Success Criteria — **parcial; no se declara cumplido** (SC-302 y SC-304 pendientes), ver «Estado de verificación»
- [x] No implementation details leak into specification — **con la misma salvedad**, ver Notas

## Notes

**Reevaluación honesta (2026-11-26).** Es una autoevaluación del asistente y no sustituye la revisión del Product Owner.

- **Detalles de implementación.** Se retiraron los mecanismos técnicos (transacciones, bloqueos, interbloqueos, disparadores, reloj de la base de datos, nombres de tecnologías). Se verificó con una búsqueda y no aparecen. **Salvedad:** se mantienen los códigos de error estables y los estados HTTP de la sección «Respuestas de error observables» y de los escenarios. Son contrato observable que exige la constitución VII y tiene precedente en la 002, pero técnicamente son «APIs». Si el Product Owner prefiere una especificación sin ellos, deben moverse al plan.
- **Valor para el negocio.** Se añadió un «Resumen funcional (lenguaje llano)» al inicio de la especificación (para qué sirve, qué hace cada persona, qué protege y qué no hace todavía) y las cuatro historias de usuario describen el valor. Con eso se marca cumplido.
- **No técnicos.** El resumen en lenguaje llano y las historias de usuario son legibles sin contexto técnico. El resto de la especificación es denso (identificadores, versiones de control y de trabajo, títulos de acceso, códigos de error) y está pensado para el Product Owner y el equipo. Por eso la casilla **no se marca**: sería afirmar algo que no es cierto para todo el documento.
- **«Feature meets measurable outcomes».** Significa que SC-301 a SC-306 están definidos y son verificables. **No acredita su cumplimiento: no hay mediciones ni evidencia de ejecución.**
- **Cobertura verificada al actualizar.** 48 requisitos `FR-301` a `FR-348`, 6 criterios `SC-301` a `SC-306` y 109 escenarios `CA-…` únicos, sin colisión con la 001 ni la 002 en `specs/`, `docs/`, README ni `tecnologia/`. Cada requisito tiene al menos un escenario según el mapa de verificación. `CA-VER-07` (editar un borrador no crea versiones) se apoya en FR-307 y FR-308. SC-302, SC-303, SC-304 y SC-306 son evidencias de calidad (PR06, PR01, PR07, PR12) y no necesitan escenario `CA`.
- **Numeración.** `FR-347` y `FR-348` se añadieron después de `FR-346` y están ubicados en su sección temática. No se renumeró para conservar las referencias aprobadas (FR-307, FR-309 y otras).
- **Alineación con códigos existentes.** `DATOS_INVALIDOS` (400), `VERSION_DESACTUALIZADA`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `RECURSO_NO_DISPONIBLE`, `DEPENDENCIA_NO_DISPONIBLE`, `IMAGEN_FORMATO_NO_ADMITIDO` y `ARCHIVO_DEMASIADO_GRANDE` ya existen en el código de la 001 o la 002 y se reutilizan. Los demás códigos de la tabla son nuevos.
- **Parámetros de diseño** (2 000 y 500 caracteres, 1 000 por mensaje, 20 mensajes, 10 cotizaciones, «9 o más dígitos» para teléfonos) están documentados como tales y podrán ajustarse con la carga y las pruebas reales.
- **Pendientes que corresponden al plan, no a la especificación:** el diseño técnico, el procedimiento y la frecuencia de limpieza física, el control de objetos pendientes, las operaciones del contrato y los criterios de carga. FR-322 solo se verifica cuando el plan los fije.
- Los diferimientos E1 (ampliado) y E2 y sus riesgos están en la sección *Diferimientos aprobados* de la especificación. Las notificaciones no se declaran completas.

## Estado de verificación (2 de diciembre de 2026)

Consolidación de T114. Estados: APROBADA (ejecutada y cumple), EJECUTADA (ejecutada, sin evaluación independiente), PENDIENTE (no ejecutada) o FALLIDA. «Local» = ejecutada en el equipo de desarrollo; la CI remota se indica aparte. Detalle y evidencia en `implementation-status.md`.

| Criterio | Estado | Evidencia |
|---|---|---|
| SC-301 · escenarios de aceptación y matriz PR04 | **APROBADA** (local; PR04 también en CI n.º 10) | Cuatro historias, 109 escenarios CA y 320 celdas de seguridad |
| SC-302 · usabilidad con cinco participantes (PR06) | **PENDIENTE (no verificado con participantes reales)** | Protocolo redactado, sin sesiones; EXC-003-02 aprobada (2 de diciembre de 2026) |
| SC-303 · p95 ≤ 2 s y < 1 % de errores (PR01, CP-305) | **APROBADA** (local; la CI no ejecuta k6) | T106: p95 de 48 a 144 ms, 0 % de errores |
| SC-304 · recorridos en celular, tableta y computadora (PR07) | **PARCIAL** | Automatizada APROBADA (126 pruebas, 9 proyectos); **manual en celular real PENDIENTE**; EXC-003-01 aprobada (2 de diciembre de 2026) |
| SC-305 · carga simultánea de archivos y cotizaciones | **APROBADA** (local) | `archivos-solicitud`, `concurrencia` y `errores-concurrencia` |
| SC-306 · regla de dependencia (PR12) | **APROBADA** | `solicitudes-cotizaciones.spec.ts` de arquitectura |
| CP-301 a CP-304, CP-306 | **APROBADA** (local) | Oportunidades, listados y paginación, presupuesto constante de sentencias |
| CP-305 | **APROBADA** (local) | T106 |
| CP-307 y CP-310 | **APROBADA** (local) | T093: aislamiento del almacenamiento y regresión de 001 y 002 |
| CP-308 | **APROBADA** (local; CI sin evidencia de la última versión) | 58 operaciones (T088) |
| CP-309 | **APROBADA** | Fila de HU10 corregida (T112) |
| OP-301 a OP-304 | **APROBADA** (local) | T096 a T100 |
| OP-305 y OP-306 | **APROBADA** (local) | Limpieza idempotente y `verificar` (Fase 3) |
| OP-307 | **PENDIENTE de aceptación del Product Owner** | La evidencia existe en local; la 003 no se usa con datos reales |
| E1 y E2 | **APROBADA** | `diferimientos-e1-e2.spec.ts` y `frontera-004.spec.ts`: RF13 parcial, RF18 parcial, sin entrega de avisos ni contratación |
| PR12 | **APROBADA** | T092 |
| Ejecución del flujo de CI de T094 sobre el commit final | **APROBADA** para `5d512fb` (cinco trabajos; comunicada por el Product Owner) | `implementation-status.md` §29 |

**Escenarios de aceptación (CA) por familia.** Un recuento por lectura del 2 de diciembre de 2026 comprobó que **los 109 identificadores** (105 `CA-XXX-NN` más `CA-RF17-01` a `04`) aparecen citados en el nombre o el cuerpo de pruebas del repositorio (backend y frontend); no es una matriz automática CA → resultado, y la ejecución de las suites asociadas fue aprobada en local.

| Familia | Escenarios | Estado | Suites principales |
|---|---|---|---|
| CA-SOL, CA-BOR, CA-VER, CA-CIE, CA-DAT | 10, 10, 7, 4, 8 | APROBADA (local) | `ciclo-solicitudes`, `validacion-solicitud`, `datos-personales`, `versionado-solicitud` |
| CA-ARC | 13 | APROBADA (local) | `archivos-solicitud`, `limpieza-solicitudes`, `aislamiento-almacenamiento` |
| CA-PRI, CA-HIS | 8, 3 | APROBADA (local) | `seguridad-solicitudes`, `seguridad-end-to-end` |
| CA-OPO, CA-CMP | 3, 8 | APROBADA (local) | `oportunidades`, `solicitudes-prestador` |
| CA-COT, CA-RF17 | 12, 4 | APROBADA (local) | `ciclo-cotizaciones`, `aclaraciones-comparacion` |
| CA-ACL | 4 | APROBADA (local) | `aclaraciones-comparacion` |
| CA-CON, CA-ERR | 6, 3 | APROBADA (local) | `concurrencia`, `errores-concurrencia` |
| CA-AVI, CA-FRO | 4, 1 | APROBADA (local) | `avisos-negocio`, `diferimientos-e1-e2`, `frontera-004` |
| CA-SEG | 1 | APROBADA (local y CI n.º 10) | `seguridad-end-to-end` |

Lo que **no** se ha ejecutado y no se presenta como probado: PR06 (sesión con participantes), PR07 manual en celular real, la prueba académica de 2 000 usuarios, el respaldo y la restauración en la infraestructura de despliegue o con datos reales, La CI de GitHub Actions aprobó el commit `5d512fb`. La revisión del Product Owner contra la especificación y la constitución y el pull request fusionado (T116) siguen pendientes; las excepciones EXC-003-01 y EXC-003-02 están **aprobadas** por el Product Owner (2 de diciembre de 2026) en `excepciones.md`.
