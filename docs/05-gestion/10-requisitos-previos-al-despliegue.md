# Requisitos previos al despliegue público del MVP

> **Estado al 5 de diciembre de 2026.** El destino indicado es Azure con `wasimaki-ayacucho.com`. La arquitectura de §4 es una propuesta de despliegue. Quedan por confirmar la suscripción, la región, el control del DNS y el presupuesto. D1–D11 siguen pendientes de verificación o de decisión antes de abrir a usuarios reales.

## 1. Qué impide hoy un despliegue público

| # | Requisito | Situación verificada | Decisión / acción |
|---|---|---|---|
| D1 | **Entorno y proveedor de nube** | Azure es el destino indicado. El repositorio tiene seis flujos de CI y carece de un flujo de entrega a producción. | Confirmar suscripción, región, presupuesto, red e identidades. Preparar el entorno de preproducción de §4. |
| D2 | **Copias de seguridad y recuperación** | El respaldo es un volcado completo de PostgreSQL más el inventario de objetos (002 y 003); se ensayó **solo con datos ficticios y en local** (R14). T057 añade la prueba de restauración con avisos. **No hay definidos objetivo de pérdida máxima de datos ni de tiempo de recuperación**, ni frecuencia, ni lugar fuera del servidor | PO: fijar esos dos objetivos y la frecuencia. Después: programar el respaldo, cifrarlo con clave fuera del repositorio y ensayar una restauración completa en un servidor distinto |
| D3 | **Correo real** | Hoy el correo lo recibe Mailpit y nunca sale a Internet. En producción hace falta un proveedor SMTP y autenticar el dominio remitente. Un solo proveedor es un riesgo ya declarado | PO: elegir proveedor. Las credenciales van como secretos del servidor |
| D4 | **Cuentas administrativas** | No hay rol administrador; el permiso RF39 se concede con un procedimiento firmado y auditado, **aprobado como mecanismo** por el Product Owner. Las condiciones previas **C1 a C5** (dos responsables, custodia de la clave, segundo factor, máximo de dos titulares y revisión trimestral) **no están verificadas**; el procedimiento no se declara operativo | Ver `02-arquitectura-software/cuentas-administrativas.md` §2.1 |
| D5 | **Protección de datos (Ley 29733, RC14)** | Hay consentimiento y política versionada (`001-v1`), perfil público sin datos privados y minimización. **No hay revisión legal** del texto de privacidad ni procedimiento operativo de derechos de las personas. La retención de 18 meses **no está implementada** (D-606) | PO: encargar la revisión legal y decidir la política de retención. No usar datos reales antes |
| D6 | **Datos reales** | OP-307 sin aceptar; todo el desarrollo y las pruebas usan datos ficticios | PO: aceptar o rechazar OP-307 por escrito |
| D7 | **Certificados, dominio y secretos** | La validación usa una CA local. `wasimaki-ayacucho.com` es el nombre previsto. | Confirmar custodia del registrador y del DNS, validar TLS y configurar el almacenamiento y la rotación de secretos. |
| D8 | **Validaciones humanas pendientes** | 002 SC-04, 003 PR06/PR07 manual y T116, 004 T071, 005 T053/T055 y 006 T058. T050 tiene revisión declarada a 390/768/1366 px y conserva reservas para 360 px, bandeja y campana, capturas y celular físico. | Aplicar los criterios de cada tarea y las condiciones ya aprobadas para las verificaciones diferidas de 003. [Guía de validaciones humanas](09-guia-validaciones-humanas.md). |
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

## 4. Ruta de preparación para Azure

| Componente | Configuración propuesta y evidencia de aceptación |
|---|---|
| Backend | Ejecutar la imagen Linux existente en Azure Container Apps con ingreso interno, puerto 3000, `NODE_ENV=production` y `COMPOSICION=oferta-006`. Montar el manifiesto de contraseñas aprobado en la ruta de `CATALOGO_MANIFIESTO` y comprobar que la imagen arranca con las 74 operaciones y que el tráfico alcanza `/api/v1/salud`. Empezar con una réplica mínima siempre activa. El envío de avisos, el vencimiento de selecciones y la limpieza de solicitudes arrancan en el mismo monolito. Probar apagado y cambio de revisión con trabajos pendientes antes de escalar. |
| Frontend y proxy | Construir `tecnologia/frontend` con Vite y servir `dist/` desde Caddy en una Container App pública. Conservar el fallback de la SPA y reservar `/api/v1/*` para el backend interno. Ajustar el Caddyfile de producción para resolver el nombre interno del backend y enviar un encabezado `Host` que Azure enrute a esa app. Probar el límite de cuerpo, los errores JSON, las cookies seguras, el origen y CSRF desde el mismo dominio. Fijar `PUBLIC_ORIGIN` y `PUBLIC_URL` en `https://wasimaki-ayacucho.com` para el entorno público. Preproducción utiliza su propio origen HTTPS. [Comunicación interna entre Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/connect-apps). |
| PostgreSQL | Azure Database for PostgreSQL Flexible Server con PostgreSQL 18, red privada y TLS con validación del certificado y del nombre del servidor. Probar el controlador con la `DATABASE_URL` de ese entorno. Separar el rol que aplica DDL del rol de la aplicación y validar permisos del runtime. Reservar conexiones para migración, respaldo y cambios de revisión, además de `réplicas × DB_POOL_MAX`. [PostgreSQL Flexible Server](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/quickstart-create-server) · [Conectividad privada](https://learn.microsoft.com/azure/postgresql/network/concepts-networking-private). |
| Redis | Azure Managed Redis privado con `REDIS_URL` sobre `rediss://` y `REDIS_NAMESPACE` distinto por entorno. Medir la latencia con el presupuesto configurado del cliente. Probar que el catálogo vuelve a PostgreSQL al perder Redis y que la restauración rota el espacio de claves. [Azure Managed Redis](https://learn.microsoft.com/en-us/azure/redis/overview). |
| Objetos | Mantener el adaptador S3 actual y un bucket privado por entorno. Evaluar primero Garage sobre VM privada con almacenamiento persistente y un endpoint HTTPS interno. Validar `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, el acceso por estilo de ruta y las operaciones que usan la API y los respaldos de `usuarios/`, `portafolio/` y `solicitudes/`. Adoptar Azure Blob Storage requeriría un adaptador y ensayos de privacidad, integridad y recuperación. [API de Azure Blob Storage](https://learn.microsoft.com/en-us/rest/api/storageservices/blob-service-rest-api). |
| Correo | Evaluar Azure Communication Services Email por SMTP autenticado con STARTTLS en 587. Configurar `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE=false` (STARTTLS exigido por el adaptador de producción), `SMTP_USER`, `SMTP_PASSWORD` y `SMTP_FROM`. Validar SPF, DKIM y DMARC para el dominio remitente. Comprobar recuperación de cuenta, avisos a buzones de prueba, enlaces HTTPS y actuación ante fallas del proveedor. [SMTP en Azure Communication Services](https://learn.microsoft.com/en-us/azure/communication-services/quickstarts/email/send-email-smtp/smtp-authentication). |
| Secretos | Usar referencias a Azure Key Vault con identidad administrada. Guardar credenciales de base, caché, S3 y SMTP, y los juegos independientes de claves `HMAC_KEYS_JSON` y `AEAD_KEYS_JSON` con sus identificadores activos. Ensayar la rotación y la recuperación de claves necesarias para los datos existentes. Configurar `VALIDATION_MODE=false` y dejar apagado `API_DOCS` en producción. [Secretos de Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/manage-secrets) · [Swagger local](11-documentacion-api-swagger.md). |
| Migraciones | Preparar una ejecución única y serializada en la red privada que reutilice `aplicarMigraciones003` de `migraciones-003.ts`. `db:migrate:003` está limitado a la base local por `entorno-003.ts`, y la imagen de ejecución excluye los scripts de validación. Probar las 29 migraciones en una base vacía, la actualización de una copia previa y una repetición que aplique cero migraciones. Verificar compatibilidad de la revisión anterior con el esquema antes de mover tráfico. |
| Copias y recuperación | Acordar pérdida máxima de datos (RPO), tiempo máximo de recuperación (RTO) y retención. Combinar restauración a un punto en el tiempo de PostgreSQL con un respaldo coordinado de la base completa y los objetos, cifrado y fuera de la instancia. Los scripts 003 actuales usan la base local y ejecutan herramientas dentro de su contenedor PostgreSQL. Preparar el procedimiento para el servidor gestionado y ensayar restauración a un destino nuevo con referencias privadas, hashes, avisos leídos y estados de entrega. Reabrir el tráfico al completar la conciliación. |
| Dominio y TLS | Con autorización y control de DNS confirmados, asignar el dominio raíz a la app pública. Para el certificado administrado directo de Container Apps, usar un registro A en `@` hacia la IP del entorno y un TXT `asuid` con el código de verificación de Azure. Si existe CAA, permitir DigiCert. Verificar HTTPS, renovación y redirección desde HTTP. [Dominio y TLS administrados](https://learn.microsoft.com/en-us/azure/container-apps/custom-domains-managed-certificates). |
| CI/CD y observabilidad | Confirmar los checks del SHA candidato y conservar los informes. Construir las imágenes del backend y del frontend/proxy en Azure Container Registry y promover los mismos digests. Usar GitHub Actions con federación OIDC para publicar las revisiones. Mantener despliegues de preproducción y producción con permisos y aprobaciones separados. Vigilar salud, p95, 503 de PostgreSQL, conexiones, antigüedad y fallas de avisos, restauraciones y TLS. Confirmar cuáles de los comandos de operación pueden ejecutarse desde la red de Azure. [GitHub Actions y Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/github-actions) · [Federación OIDC](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect). |

### Orden de integración y publicación

1. **Funcionamiento e integración.** Preparar el arranque del artefacto integrado, las migraciones y la restauración operativa. Medir el pool en preproducción con datos ficticios y corregir los 503 que se reproduzcan bajo el presupuesto de carga acordado. Resolver con el PO el cableado de la limpieza física del portafolio (R12).
2. **Seguridad.** Validar el origen único, el proxy, la gestión de claves y la privacidad del bucket. Completar T053 de la 005, la revisión y firma de T058 de la 006 y C1–C5 de RF39. Para datos reales, resolver D5 y OP-307 con los responsables.
3. **Contratos y automatización.** Verificar la composición de 74 operaciones en el artefacto candidato. Confirmar los dos 422 históricos de 003 (`cerrarSolicitud003` y `retirarCotizacion003`) con sus consumidores antes de decidir si corresponde ajustar el contrato. Ejecutar la CI del SHA que incluya Swagger y las pruebas locales nuevas. Conservar los resultados históricos de T067 y añadir los ensayos que correspondan al entorno Azure.
4. **Validaciones humanas y documentación.** Completar los recorridos y firmas de D8, priorizando las condiciones de 003 y las comprobaciones pendientes de 004 y 005. Registrar resultados, responsables y excepciones. Actualizar procedimientos de despliegue, recuperación y reversión con lo observado.
5. **Publicación autorizada.** Aprobar el candidato, D1–D11 según sus criterios y el plan de reversión. Confirmar el respaldo restaurable y las migraciones antes de trasladar tráfico. Habilitar DNS y TLS públicos al recibir autorización. Si falla una comprobación, retirar tráfico de la revisión nueva y usar la anterior solo cuando sea compatible con el esquema aplicado. En los demás casos, decidir recuperación con el respaldo ensayado.

---

[Riesgos](05-riesgos.md) · [Índice del proyecto](../../README.md)
