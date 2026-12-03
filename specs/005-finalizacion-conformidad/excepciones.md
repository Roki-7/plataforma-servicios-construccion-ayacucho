# Excepciones y diferimientos — 005

Estado al cierre de la implementación: **no hay excepciones de alcance**; los únicos cambios en pruebas anteriores son los autorizados por D4 y están listados abajo. Este archivo registra los diferimientos de alcance y, durante la implementación, cada cambio autorizado por D4 en pruebas de la 004 y anteriores y cada criterio no satisfecho.

## Diferimientos (de `spec.md`)

| Id | Tema | Destino |
|---|---|---|
| D-501 | Pagos, avances y `EN_EJECUCION` | 010 |
| D-502 | Retirar la solicitud de cierre, reabrir observaciones, cancelar una finalizada | 011 (si se aprueba) |
| D-503 | Resolución de desacuerdos, disputas, cancelación e intervención de soporte | 011 y 012 |
| D-504 | Entrega de avisos (correo, panel) | 006 |
| D-505 | Acuerdo descargable, calificaciones y reputación | 009 y posteriores |
| D-506 | Archivos adjuntos en observaciones | Posterior |

## Nota para 011 y 012 (D3)

La 005 no impone cierre por silencio ni plazos de conformidad. Una contratación en `CIERRE_SOLICITADO` con una observación `ABIERTA` sin atender, o sin respuesta del cliente, **queda así indefinidamente**. Es identificable con la consulta indexada de T010 (fecha de la solicitud de cierre desde el historial inmutable y conteo de observaciones por estado) y por `SeguimientoApi` (solo lectura). Decidir qué hacer con ella es de 011 y 012.

## Cambios autorizados en pruebas anteriores (D4)

Cada fila es un cambio real hecho en T043/T044. Todos son aditivos: ninguna aserción se debilitó ni se eliminó; las que fijaban «la última migración es la 007», «`CONFIRMADA` es terminal», «cinco estados» o «solo tres/nueve tipos de aviso» pasaron a describir el estado real tras la 005.

| Archivo (bajo `tecnologia/backend/test/`) | Motivo | Comprobación |
|---|---|---|
| `integration/contratacion/migraciones.spec.ts` | El orden registrado ahora incluye cuatro migraciones más y la reversión debe deshacer también las de la 005 | El orden de las siete primeras se comprueba igual (`slice(0, 7)`); la reversión deshace ocho y reaplica ocho y el número de tablas vuelve al inicial |
| `integration/solicitudes-cotizaciones/migraciones-003.spec.ts` | Mismo motivo: 11 migraciones y la tabla `seguimiento_observaciones` | Orden de las siete primeras intacto; idempotencia (segunda aplicación = 0) y reversión completa de 11 |
| `integration/solicitudes-cotizaciones/avisos-negocio.spec.ts` y `diferimientos-e1-e2.spec.ts` | La 005 añade la columna `observacion_id` y cuatro tipos de aviso | Siguen exigiendo solo identificadores (ninguna columna de texto) y estado `REGISTRADO`; el recuento de tipos pasa de 9 a 13 |
| `integration/solicitudes-cotizaciones/frontera-004.spec.ts` | `ApiSolicitudes` gana `registrarCompletada` y la solicitud admite `COMPLETADA` | Se mantiene la lista cerrada de operaciones y que no existe `EN_EJECUCION` |
| `integration/contratacion/arranque-completo-004.spec.ts` | `COMPOSICION=oferta-005` pasa a ser un valor válido | Sigue rechazando valores desconocidos (ahora `oferta-006`) y aceptando `oferta-004`; la composición de la 004 no cambia |
| `unit/contratacion/dominio.spec.ts` | `CONFIRMADA` deja de ser terminal y hay siete estados | La matriz de transiciones se amplía; las prohibidas de la 004 siguen prohibidas |
| `unit/solicitudes-cotizaciones/errores-bd.spec.ts` | `ESTADO_INCOMPATIBLE` solo figura en el contrato de la 005 | Se mantiene la correspondencia error de base de datos ↔ código |
| `architecture/solicitudes-cotizaciones.spec.ts` | Seguimiento consume la `api-publica` de Solicitudes | Se añade `seguimiento: ['solicitudes']` a la lista cerrada de consumidores; el resto no cambia |
| `soporte/contratacion/escenarios.ts` | El ayudante de montaje admite, de forma opcional, la composición de 71 operaciones y el límite de observaciones | Sin la opción nueva monta la composición de la 004 como antes; las pruebas de la 004 no cambian |
| `frontend/test/unit/solicitudes-cotizaciones/ejecutor-e2e-003.test.ts` y `playwright.003.config.ts` | Selección por nombre de ruta de las suites de la 005 | La 003 conserva su selección |
| Contratos `specs/003…`/`specs/004…/contracts/openapi.json` y espejos | Enumeraciones aditivas de estado (`COMPLETADA`, `CIERRE_SOLICITADO`, `FINALIZADA`) | Ninguna ruta ni esquema existente se elimina |

## Escenario 10 de US2: resuelto por el Product Owner (opción A, 2026-12-03)

**Escenario 10 de US2 (`spec.md`) frente a lo implementado.** El escenario dice que un texto con marcas HTML «se guarda y se devuelve como texto plano y la interfaz lo muestra escapado». La implementación **lo rechaza con 400 `DATOS_INVALIDOS`**, porque reutiliza la regla de texto plano de toda la plataforma (`compartido/dominio/texto-plano.ts`: sin marcado ni caracteres de control), igual que 002 y 003. Las pruebas actuales comprueban el rechazo (`observaciones.spec.ts`, `dominio.spec.ts`, `aplicacion-api.test.ts` y el e2e de validación); `quickstart.md` repite la expectativa antigua. Ninguna prueba comprueba «se guarda y se muestra escapado».

- **Impacto de seguridad:** ninguno adverso; el rechazo es más estricto que lo especificado y la interfaz además escapa el texto (React).
- **Impacto funcional:** se rechaza un `<` seguido de una letra, `/`, `!` o `?` (regla `<s*[a-zA-Z/!?]`); un `<` seguido de un número o un espacio y un número se admite.
- **Decisión del Product Owner (2026-12-03): opción A.** Se mantiene el rechazo con 400. Se corrigieron el escenario 10 de `spec.md`, `plan.md`, `research.md`, `quickstart.md`, `evidencia/equivalencia-quickstart.md` y la trazabilidad; no se tocó código ni se debilitó ninguna prueba. La opción B (guardar y mostrar escapado) queda descartada.

## Pendientes históricos de la 004

T071, PR15, D-01 y los demás pendientes de la 004 **no se modifican ni se declaran resueltos** por la 005 (FR-524).

## Criterios no satisfechos

Ninguno. Limitaciones declaradas (no son criterios incumplidos): la integración continua de la 005 está escrita pero no se ha ejecutado en GitHub Actions; Playwright no corre en CI; no hubo prueba manual en un celular físico; las suites de contrato e integración de la 001 y la 002 necesitan su propia infraestructura (puertos 54329, 54330 y 3910), que no estaba levantada, y no se ejecutaron; y la base de validación integrada (`ayacucho-003-validacion`) fue migrada a 28 migraciones (aditivas, con respaldo previo) y contiene datos de las pruebas de interfaz.
