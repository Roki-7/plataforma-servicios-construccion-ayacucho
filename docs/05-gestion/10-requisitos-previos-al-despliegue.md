# Requisitos previos al despliegue público del MVP

> **Estado al 3 de diciembre de 2026.** Decisión del Product Owner: **por ahora no se desplegará WasiMaki en Internet**. La elección de nube, dominio, SMTP y demás proveedores se hará al preparar el despliegue público. **Ninguno de los requisitos D1–D11 está resuelto**; este documento los registra como requisitos pendientes de publicación, con su prioridad. No se ha desplegado nada, no se han usado datos reales y no se ha contratado ningún servicio. Se apoya en `05-riesgos.md`, `04-pruebas.md`, `seguridad-y-privacidad.md` y en la evidencia de las funcionalidades 001–006.

## 1. Qué impide hoy un despliegue público

| # | Requisito | Situación verificada | Decisión / acción |
|---|---|---|---|
| D1 | **Entorno y proveedor de nube** | `04-modelo-c4/05-despliegue.md` dice «entorno propuesto; el proveedor se elegirá al implementar». Hay 6 flujos de CI, **ninguno de despliegue** | PO: elegir proveedor y región. Después: definir el flujo de entrega (imagen Docker única, ADR-001) |
| D2 | **Copias de seguridad y recuperación** | El respaldo es un volcado completo de PostgreSQL más el inventario de objetos (002 y 003); se ensayó **solo con datos ficticios y en local** (R14). T057 añade la prueba de restauración con avisos. **No hay definidos objetivo de pérdida máxima de datos ni de tiempo de recuperación**, ni frecuencia, ni lugar fuera del servidor | PO: fijar esos dos objetivos y la frecuencia. Después: programar el respaldo, cifrarlo con clave fuera del repositorio y ensayar una restauración completa en un servidor distinto |
| D3 | **Correo real** | Hoy el correo lo recibe Mailpit y nunca sale a Internet. En producción hace falta un proveedor SMTP y autenticar el dominio remitente. Un solo proveedor es un riesgo ya declarado | PO: elegir proveedor. Las credenciales van como secretos del servidor |
| D4 | **Cuentas administrativas** | No hay rol administrador; el permiso RF39 se concede con un procedimiento firmado y auditado, **aprobado como mecanismo** por el Product Owner. Las condiciones previas **C1 a C5** (dos responsables, custodia de la clave, segundo factor, máximo de dos titulares y revisión trimestral) **no están verificadas**; el procedimiento no se declara operativo | Ver `02-arquitectura-software/cuentas-administrativas.md` §2.1 |
| D5 | **Protección de datos (Ley 29733, RC14)** | Hay consentimiento y política versionada (`001-v1`), perfil público sin datos privados y minimización. **No hay revisión legal** del texto de privacidad ni procedimiento operativo de derechos de las personas. La retención de 18 meses **no está implementada** (D-606) | PO: encargar la revisión legal y decidir la política de retención. No usar datos reales antes |
| D6 | **Datos reales** | OP-307 sin aceptar; todo el desarrollo y las pruebas usan datos ficticios | PO: aceptar o rechazar OP-307 por escrito |
| D7 | **Certificados, dominio y secretos** | Las pruebas usan una CA local de 30 días. Faltan dominio, certificado público, gestión y rotación de secretos | Operación, con el proveedor de D1 |
| D8 | **Validaciones humanas pendientes** | T050 (006), T071 (004), T055 de la 005, PR06/PR07 (003) y SC-04 (002): **sin ejecutar o parciales**. Nada de esto se da por aprobado | PO: seguir `09-guia-validaciones-humanas.md`, o aceptar por escrito cada excepción |
| D9 | **Dimensionamiento de PostgreSQL** | Ver §2. Las metas EQ se midieron solo en una máquina local de validación | Medir con k6 en el entorno real antes de abrir al público |
| D10 | **Limpieza física del portafolio (R12)** | `LimpiezaPortafolio` de la 002 no está conectada a ningún proceso; solo la instancian las pruebas | PO: decidir si se conecta (una tarea pequeña) o se acepta el riesgo |
| D11 | **Observabilidad** | Existen `/salud`, `avisos:estado` y `avisos:reencolar`. En el repositorio no encontré un plan de monitoreo ni de alertas | PO + operación: qué se vigila y a quién se avisa |

### 1.1 Prioridad

| Prioridad | Requisitos | Criterio |
|---|---|---|
| **Bloqueante** (sin esto no se publica) | D1, D2, D3, D4, D5, D6, D7 | Sin entorno, respaldo ensayado, correo real, administración segura, base legal, aceptación de datos reales y certificados/secretos no hay publicación responsable |
| **Alta** (antes de abrir a usuarios reales) | D8, D9, D11 | Validaciones humanas, medición de carga y monitoreo: pueden prepararse en paralelo, pero deben cerrarse o aceptarse por escrito antes de abrir |
| **Media** (puede acordarse con el despliegue) | D10 | Tarea pequeña o riesgo aceptado por decisión escrita |

## 2. Saturación de PostgreSQL

**Qué se observó.** Al ejecutar varias suites en paralelo en la máquina local (menos de 1 GB de memoria libre) aparecieron respuestas `503 DEPENDENCIA_NO_DISPONIBLE` y tiempos agotados en pruebas que pasan solas, en la 003, 004, 005 y 006 y en los E2E de la 001. La 005 ya diagnosticó la causa: **no se obtuvo conexión del pool** (`db.conexion`), no un defecto de la lógica de concurrencia.

**Por qué ocurre.** Cada proceso de la API tiene su propio pool de **6 conexiones** con una espera de **1,5 s** para obtener una (`compartido/infraestructura/postgres/data-source.ts`); el proceso de avisos comparte el pool de su API. Si hay más peticiones simultáneas que conexiones, la 7.ª espera 1,5 s y se responde 503. Es un fallo **rápido y controlado** (la API no se cuelga), pero con carga real sería visible para las personas usuarias.

**Medida mínima aplicada en este ciclo.** El tamaño del pool y la espera son ahora **configurables**, con los **mismos valores por defecto** (nada cambia si no se definen):

| Variable | Defecto | Rango admitido | Efecto |
|---|---|---|---|
| `DB_POOL_MAX` | 6 | 2–50 | Conexiones máximas de cada proceso |
| `DB_CONNECT_TIMEOUT_MS` | 1500 | 500–10000 | Espera para obtener una conexión antes de responder 503 |

Un valor fuera de rango o no entero **hace fallar el arranque** con un mensaje claro. Prueba: `test/unit/pool-postgres.spec.ts` (12 pruebas).

**Regla de dimensionamiento (a confirmar con una medición real).** La suma de `DB_POOL_MAX` de todos los procesos de la API más las conexiones de mantenimiento y respaldo debe quedar por debajo del `max_connections` de PostgreSQL (100 por defecto en una instalación estándar). Ejemplo: 3 procesos × 12 conexiones = 36, con margen amplio. No suba el pool «por si acaso»: más conexiones no dan más rendimiento si el servidor no tiene núcleos y memoria para atenderlas.

**Lo que no se hizo, a propósito.** No se añadió un agrupador de conexiones externo (por ejemplo PgBouncer) ni réplicas de lectura: la Constitución (principio XII) exige una justificación y un ADR antes de añadir infraestructura, y no hay medición que lo respalde todavía.

**Para pruebas locales.** No ejecutar suites pesadas a la vez sobre la misma infraestructura; las de integración ya usan `--maxWorkers=2` o `--runInBand`.

## 3. Lo que puede esperar mientras se desarrolla otro módulo

T032, T053, T054 y T057 de la 006 tienen evidencia local. T067 cerró por D-609 y D-610 con el recuento histórico R1 aceptado con reservas. T050 conserva reservas y T058 requiere firma. La entrega retroactiva de avisos históricos y la aceptación directa de D-01 en la 004 son diferimientos de alcance. [Estado de la 006](../../specs/006-notificaciones/implementation-status.md) · [Acta de T067](../../specs/006-notificaciones/evidencia/cierre-t067.md).

---

[Riesgos](05-riesgos.md) · [Índice del proyecto](../../README.md)
