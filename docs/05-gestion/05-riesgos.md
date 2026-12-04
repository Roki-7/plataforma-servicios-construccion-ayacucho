# Matriz de riesgos

Probabilidad e impacto: Alta (A), Media (M) o Baja (B).

| ID | Riesgo | Prob. | Impacto | Mitigación | Tipo de respuesta |
|---|---|---|---|---|---|
| R01 | Dos clientes o dos pestañas aceptan cotizaciones a la vez y se crean dos contrataciones activas | M | A | Transacción, índice único parcial, versión esperada e idempotencia (ADR-005) | Reducido por diseño; se verifica con PR09 |
| R02 | Un usuario consulta o modifica información de otro | M | A | Permisos por rol y participación en cada caso de uso (ADR-006) | Requiere pruebas: PR04 |
| R03 | El proveedor de IA falla o cambia sus condiciones | M | M | Adaptador reemplazable, tiempo límite de 8 s y búsqueda por filtros (ADR-007, ADR-008) | Reducido por diseño; PR05 y PR08 |
| R04 | El proveedor de notificaciones falla | M | M | Avisos pendientes con reintentos; la operación no se deshace (ADR-009) | Reducido por diseño; PR15 |
| R05 | Las búsquedas se vuelven lentas al crecer los datos | M | M | Índices, paginación y caché (ADR-010) | Requiere monitoreo: PR01 |
| R06 | Prestadores con poca experiencia digital no completan su perfil | A | M | Formularios cortos, ayuda contextual y plan de adopción ([08](08-adopcion-y-capacitacion.md)) | Requiere validación con usuarios |
| R07 | Filtración de credenciales de proveedores | B | A | Variables de entorno, `.env` ignorado por Git y revisión antes de cada pull request (RC09) | Reducido por diseño |
| R08 | Incumplir la Ley N.º 29733 al tratar datos personales | B | A | Consentimiento, datos mínimos y perfil público sin datos privados (RC14) | Reducido por diseño |
| R09 | El tiempo del curso no alcanza para todas las funcionalidades | A | M | Priorización MoSCoW y líneas de corte ([02](02-backlog-y-sprints.md#3-líneas-de-corte)) | Plan de contingencia |
| R10 | El asistente de IA genera código que no respeta la arquitectura | M | M | Constitución, pruebas de arquitectura (PR12) y revisión de cada pull request | Requiere pruebas y revisión |
| R11 | Un desacuerdo entre cliente y prestador sobre pagos directos | M | M | Registro de pagos declarados y confirmados, con historial (RC10) | Reducido por diseño; la plataforma no procesa dinero |
| R12 | **Problema operativo independiente de la 002.** La limpieza física del portafolio (`LimpiezaPortafolio`) no está conectada a ningún proceso ni comando: solo la instancian las pruebas. Los objetos de portafolio retirados o caducados siguen existiendo físicamente hasta que alguien ejecute esa limpieza | M | M | La 003 cableó la suya propia (proceso periódico y comandos `solicitudes:limpiar:003` y `solicitudes:verificar:003`) y **no modifica la 002**. Decisión del Product Owner: conectar la limpieza del portafolio en una tarea propia de la 002 o asumir el riesgo | **Abierto: decisión del Product Owner.** No se corrige dentro de la 003 |
| R13 | **Retención física temporal de fotografías de solicitudes (003, P2).** Si el monolito está detenido, los objetos vencidos permanecen en el almacenamiento hasta que el proceso de limpieza (cada 300 s, con control a los 900 s) se reanude. No hay borrado físico automático a las 24 horas | M | B | Los objetos son inaccesibles desde la API desde la caducidad lógica (24 h) y no hay enlaces públicos ni firmados; `solicitudes:verificar:003` detecta el retraso (`specs/003-solicitudes-y-cotizaciones/operacion.md`) | Riesgo residual aceptado a decidir por el Product Owner |
| R14 | **Respaldo y restauración de la 003 solo ensayados con datos ficticios.** OP-301 a OP-304 se ejercitaron en local (bases y prefijos descartables y una restauración de la instancia de validación a un destino nuevo), pero no se ejecutan en la integración continua ni se han probado con datos reales, otro servidor, réplicas ni volúmenes grandes | M | A | La 003 **no se usa con datos reales** hasta que el Product Owner acepte la evidencia (OP-307); designar al responsable operativo y repetir el ensayo en la infraestructura de despliegue | **Abierto: requisito previo al uso con datos reales** |
| R15 | **Sin entrega de avisos en la 004.** Un prestador al que un cliente elige puede no enterarse a tiempo y dejar vencer la selección (24 h como máximo). | M | M | «Mis contrataciones» con plazo y acciones destacados, estado en «Mis cotizaciones» y avisos registrados (no entregados). Aceptado hasta la 006 | **Cerrado por la 006** (avisos entregados por correo y bandeja, fusionada en el PR n.º 9); conserva el registro histórico de la 004 |
| R16 | **Respaldo selectivo sin las tablas de la 004.** El respaldo y la restauración de la 003 no incluyen contrataciones, términos, transiciones ni avisos de contratación; solo los cubre el respaldo completo de la base. | B | M | Declarado; se comprobó que las migraciones no rompen la restauración de la 003 | **Aceptado** (R-004-03) |
| R17 | **Desacuerdo prolongado sin cierre automático (005).** Si el cliente nunca da su conformidad ni resuelve las observaciones, la contratación queda en `CIERRE_SOLICITADO` indefinidamente: el Product Owner decidió no cerrar por silencio. | M | M | Estado, observaciones y acciones visibles para ambos; consulta indexada de cierres pendientes por antigüedad (`cierresSolicitados`, medida en 20 ms con 120 contrataciones) para que 011 y 012 resuelvan el desacuerdo. | **Aceptado** (decisión del PO; se resuelve en 011 y 012) |
| R18 | **Sin entrega de avisos de cierre y observaciones (005).** El cliente o el prestador pueden no enterarse de un cierre solicitado, una observación o su respuesta hasta abrir la aplicación. | M | M | El estado y las acciones permitidas se ven en «Mis contrataciones» y en el detalle; los cuatro avisos se registran con solo identificadores (no se afirma que se enviaron). | **Aceptado** (la entrega es de la 006) |
| R19 | **Verificación parcial de la 005.** La CI de GitHub Actions de la 005 está escrita pero no ejecutada, no se ejecuta Playwright en CI y no hay prueba manual en celular real; las pruebas de la 001 y la 002 que necesitan su propia infraestructura no se ejecutaron en esta máquina. | M | M | Pruebas de integración, de contrato, de arquitectura y de interfaz ejecutadas en local con PostgreSQL real; límites declarados en `specs/005-finalizacion-conformidad/implementation-status.md`. | **Declarado** (para decisión del PO) |

| R20 | **Saturación del pool de PostgreSQL.** Cada proceso de la API usa un pool de 6 conexiones con 1,5 s de espera; con más peticiones simultáneas que conexiones, la API responde 503 `DEPENDENCIA_NO_DISPONIBLE`. Se observó en pruebas locales en paralelo; no se ha medido con carga real | M | M | Fallo rápido y controlado por diseño; pool y espera configurables (`DB_POOL_MAX`, `DB_CONNECT_TIMEOUT_MS`, mismos valores por defecto); regla de dimensionamiento en `10-requisitos-previos-al-despliegue.md` §2. Falta medir con k6 en el entorno real | Reducido; **requiere medición antes de abrir al público** |

## Riesgos reducidos por diseño frente a riesgos que requieren pruebas o monitoreo

- **Reducidos por diseño:** R01, R03, R04, R07, R08 y R11. La arquitectura ya incluye la solución; las pruebas confirman que funciona.
- **Requieren pruebas o monitoreo continuo:** R02, R05, R06 y R10. Dependen de la implementación y del uso real.
- **Operativos de la 002 a la 005, para decisión del Product Owner:** R12 a R19.
- **Riesgo del proyecto:** R09, que se gestiona con el backlog y las líneas de corte.

---

[Índice del proyecto](../../README.md)
