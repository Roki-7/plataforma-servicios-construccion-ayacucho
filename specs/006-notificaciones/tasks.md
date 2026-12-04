# Tareas — 006 Notificaciones

**Rama:** `006-notificaciones` · **Especificación:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Modelo:** [data-model.md](data-model.md) · **Contrato:** [contracts/openapi.json](contracts/openapi.json)

Formato: `- [ ] TNNN [P] [USn] (ETIQUETA) Acción. **Cierre.** criterio verificable. **Dep.** tareas previas.` `[P]` = puede ir en paralelo con otras `[P]` de la misma fase. Etiquetas: `(006)` trabajo nuevo; `(EXT)` cambio mínimo en 001–005 que no debilita sus pruebas; `(DOC)` documentación; `(OPS)` flujos y verificación operativa.

**Estado (2026-12-03, al cierre de la implementación):** 67 de 74 tareas verificadas con evidencia; 7 abiertas (T032, T050, T053, T054, T055, T057 y T067, cada una con su motivo; ver `implementation-status.md` y `excepciones.md`). Total: las 72 aprobadas más T073 y T074, que materializan la corrección H1 (recuperación automática, EQ-08) ordenada por el Product Owner al aprobar.

**Puerta previa (no es una tarea de código):** la implementación no empieza hasta que el Product Owner apruebe `spec.md`, `plan.md` y este archivo.

## Fase 1 — Migración y reglas de datos (bloquea todo lo demás)

- [x] T001 [US3] (006) Migración `1796000000012` de Notificaciones (`infraestructura/migraciones/avisos-entrega.ts`): ocho columnas, cuatro restricciones, tres índices nuevos y disparador `avisos_negocio_proteger`, tal como en `data-model.md` §1. **Cierre.** aplica sobre una base con avisos de 003, 004 y 005 sin modificar ninguna fila existente (todas `NO_APLICA`, no leídas). **Dep.** puerta previa.
- [x] T002 [US3] (006) `down` de la migración: falla con mensaje claro si existe algún `leido_en` o una entrega distinta de `NO_APLICA`; si no, deja la tabla como en la 005. **Cierre.** prueba de reversión sobre base vacía y sobre base con datos nuevos. **Dep.** T001.
- [x] T003 [US3] (006) Registrar la migración en `composicion/migraciones-003.ts`. **Cierre.** `aplicarMigraciones003` sobre una base vacía deja 29 migraciones, en orden. **Dep.** T001.
- [x] T004 [P] [US4] (006) Pruebas de migración con PostgreSQL real: cada `CHECK` de coherencia (estado × fechas × motivo), `prioridad` solo en `SELECCION_RECIBIDA`, tipos sin correo solo `NO_APLICA`, `DELETE` rechazado, identidad inmutable, `leido_en` no revertible, todas las transiciones permitidas y prohibidas, reencolado `FALLIDO → PENDIENTE` con intentos en 0. **Cierre.** matriz completa de transiciones comprobada. **Dep.** T003.
- [x] T005 [P] [US1] (006) Pruebas de índices: el plan de ejecución de la lista, del contador y de la cola usa los índices parciales con 1 000 avisos por cuenta y 5 000 pendientes (SC-601). **Cierre.** `EXPLAIN` sin recorrido secuencial en las tres consultas. **Dep.** T003.
- [x] T006 (EXT) Ajustar las tres pruebas que dependen del número de migraciones: `contratacion/migraciones.spec.ts` (8 → 9 reversiones y `DISABLE TRIGGER USER` alrededor de su `DELETE FROM avisos_negocio`, como ya hace con otras tablas), `seguimiento/migraciones-reversion.spec.ts` (4 → 5 reversiones; la primera negativa pasa a ser la de la 006 y la de observaciones se conserva) y `solicitudes-cotizaciones/migraciones-003.spec.ts` (11 → 12). **Cierre.** las tres siguen comprobando lo mismo que antes, más la nueva reversión; ninguna aserción se elimina. **Dep.** T003.

## Fase 2 — Dominio, catálogo y puertos

- [x] T007 [US1] (006) Catálogo de avisos (`dominio/catalogo-avisos.ts`): por tipo, familia, título, mensaje, ruta de destino, correo y prioridad. **Cierre.** prueba unitaria: exactamente los 13 tipos de `tiposAvisoNegocio`, 11 con correo, uno con prioridad, textos de ≤ 120 y ≤ 300 caracteres. **Dep.** puerta previa.
- [x] T008 [P] [US6] (006) Prueba de privacidad del catálogo y de las plantillas con datos centinela: ningún texto contiene `@`, dígitos de teléfono, `S/`, ni palabras de datos de negocio; los textos no interpolan nada excepto el enlace. **Cierre.** pasa con los 13 tipos. **Dep.** T007.
- [x] T009 [US3] (006) Plantillas de correo (`dominio/plantillas-correo.ts`): general y con plazo, asunto fijo, texto plano, enlace `{PUBLIC_URL}/avisos`, pie «aviso automático, no respondas». **Cierre.** pruebas unitarias del texto exacto, sin interpolaciones salvo el enlace, y rechazo de un origen que no coincida con `PUBLIC_URL`. **Dep.** T007.
- [x] T010 [US4] (006) Reglas de entrega (`dominio/reglas-entrega.ts`): espera `min(300, 2^(n+1))`, tope de 8 intentos, motivos, decisión de omitir. **Cierre.** pruebas unitarias de la tabla de esperas (4, 8, 16, 32, 64, 128, 256) y de los motivos. **Dep.** T007.
- [x] T011 [US1] (006) Cursor (`aplicacion/cursor.ts`): codificación y validación base64url de `(creadoEn, id)`. **Cierre.** pruebas unitarias: ida y vuelta, rechazo de relleno, longitud, tipos y fechas inválidas sin reflejar el valor. **Dep.** puerta previa.
- [x] T012 [US3] (006) Puertos en `aplicacion/puertos/` y `api-publica.ts`: `RepositorioAvisos`, `DirectorioDeCorreos`, `PlazosDeRespuesta`. **Cierre.** compila; `dependency-cruiser` sin ciclos. **Dep.** T007.

## Fase 3 — Registro con entrega y operaciones de la bandeja

- [x] T013 [US3] (006) Adaptar `AvisosNegocioPostgres.registrar` para fijar `entrega_correo`, `proximo_intento_en` y `prioridad` desde el catálogo, sin cambiar su firma. **Cierre.** pruebas de integración: un lote mixto deja `PENDIENTE` en 11 tipos, `NO_APLICA` en 2 y prioridad 1 solo en `SELECCION_RECIBIDA`; repetir el hecho no duplica. **Dep.** T003, T007.
- [x] T014 [P] [US3] (006) Prueba de atomicidad: una falla inyectada tras registrar los avisos de una contratación, de una cotización y de una finalización revierte avisos y tareas de entrega. **Cierre.** cero filas tras la falla. **Dep.** T013.
- [x] T015 [US1] (006) Repositorio de avisos (`infraestructura/repositorio-avisos.ts`): lista por cursor y filtro, contador acotado, lectura con `COALESCE`, avisos prioritarios, siempre con `cuenta_destinatario_id` y por el contexto de transacción. **Cierre.** pruebas de integración del repositorio con dos cuentas. **Dep.** T003, T011.
- [x] T016 [US1] (006) Caso de uso `listarAvisos`: filtro, límite, cursor, enriquecimiento con `requiereRespuesta` en lote. **Cierre.** escenarios 1 a 7 de US1. **Dep.** T012, T015.
- [x] T017 [US5] (006) Caso de uso `resumirAvisos`. **Cierre.** escenarios 3 a 5 de US5. **Dep.** T012, T015.
- [x] T018 [US2] (006) Caso de uso `marcarLeido` con idempotencia (`ejecutar002`), reintento acotado y 404 idéntico. **Cierre.** escenarios 1 a 7 de US2. **Dep.** T012, T015.
- [x] T019 [P] [US1] (EXT) Operación pública en Usuarios y Acceso `correoDeCuenta(cuentaId)`, solo lectura, sin exponer el repositorio. **Cierre.** prueba de integración: devuelve el correo de una cuenta y `null` si no existe; la prueba de arquitectura confirma que solo se usa desde la composición. **Dep.** puerta previa.
- [x] T020 [P] [US5] (EXT) Operación pública en Contrataciones `plazosAbiertosParaPrestador(cuentaId, contratacionIds)`: `fecha_limite` solo de contrataciones `EN_CONFIRMACION` del prestador y con plazo abierto. **Cierre.** pruebas de integración: abierta, vencida, resuelta, ajena y vacía. **Dep.** puerta previa.
- [x] T021 [US1] (006) Controlador (`presentacion/avisos.controller.ts`) y DTO validados con `forbidNonWhitelisted` para las tres rutas; `Cache-Control: no-store`; orden de rutas (`/avisos/resumen` antes de `/avisos/:id`). **Cierre.** pruebas de contrato y de borde: 400 sin reflejar el valor, 401, 403 de origen. **Dep.** T016–T018.
- [x] T022 [P] [US6] (006) Pruebas de permisos y privacidad de las tres rutas con datos centinela y tres cuentas (destinataria, otra con rol equivalente, sin sesión): ningún dato ajeno ni sensible en cuerpos, cabeceras ni bitácoras. **Cierre.** pasan; mismo 404 para ajeno e inexistente. **Dep.** T021.
- [x] T023 [P] [US2] (006) Prueba de concurrencia de lectura: dos marcados simultáneos y marcado frente a una entrega; la fecha de lectura es la primera y la entrega no cambia. **Cierre.** pasa 20 repeticiones. **Dep.** T021.

## Fase 4 — Proceso de envío y SMTP

- [x] T024 [P] [US4] (EXT) Ampliar `EnvioCorreo` y `SmtpNodemailer` con `messageId` y `cabeceras` opcionales (`Auto-Submitted: auto-generated`). **Cierre.** pruebas unitarias: sin ellos, `messageId` sigue siendo `<id@seguridad.invalid>` y los correos de la 001 no cambian; con ellos, se usan. **Dep.** puerta previa.
- [x] T025 [US4] (006) `WorkerAvisosNegocio` (`infraestructura/worker-avisos-negocio.ts`): reclamo con una sola sentencia y `SKIP LOCKED`, orden por prioridad, arrendamiento de 60 s, ficha de intento, lote secuencial de 5, suspensión de 30 s tras 3 fallos, cierre ordenado. **Cierre.** pruebas unitarias con dobles: orden, ficha, suspensión, detención. **Dep.** T010, T012, T013.
- [x] T026 [US4] (006) Resultado del envío: `ENVIADO`, reintento con espera, `FALLIDO` en el intento 8, `OMITIDO(SIN_CORREO)` y `OMITIDO(PLAZO_VENCIDO)`; escritura condicionada a la ficha. **Cierre.** escenarios 1 a 7 de US3 y 2, 3, 4 de US4. **Dep.** T025.
- [x] T027 [US4] (006) Cierre de arrendamientos vencidos con intentos agotados como `FALLIDO(ENTREGA_NO_CONFIRMADA)` y reenvío con el mismo `Message-ID` si quedan intentos. **Cierre.** escenario 5 de US4. **Dep.** T026.
- [x] T028 [P] [US4] (006) Prueba sin conexión retenida: SMTP simulado que tarda 20 s; mientras tanto el pool (de 6) sigue atendiendo consultas y no hay transacciones abiertas en `pg_stat_activity`. **Cierre.** escenario 7 de US4 y SC-604. **Dep.** T026.
- [x] T029 [P] [US4] (006) Prueba de concurrencia de dos procesos con 200 avisos: cada aviso se envía una vez y ninguno se pierde. **Cierre.** escenario 6 de US4. **Dep.** T026.
- [x] T030 [P] [US4] (006) Prueba PR15 de extremo a extremo con SMTP real (Mailpit) y con fallas simuladas: la operación de negocio termina normal, el aviso queda en la bandeja, se reintenta y se envía al restablecerse el servicio sin duplicar efectos de negocio, para una contratación (004), una cotización (003) y una finalización (005). **Cierre.** escenarios 1 y 2 de US4; evidencia guardada. **Dep.** T026, T021.
- [x] T031 [P] [US5] (006) Prueba de prioridad: `SELECCION_RECIBIDA` se envía antes que 50 avisos normales anteriores; con plazo vencido se omite. **Cierre.** escenarios 1 y 2 de US5. **Dep.** T026, T020.
- [ ] T032 [P] [US3] (006) Prueba con Mailpit: cuerpo exacto, asunto, remitente, enlace y ausencia de datos centinela en cada uno de los 11 tipos; ninguno para `SOLICITUD_CAMBIADA` y `SOLICITUD_CERRADA`; sin duplicados por destinatario. **Cierre.** escenarios 2 a 7 de US3. **Dep.** T026, T019. **Estado: abierta.** Parcial: un tipo contra Mailpit real; los 13 tipos en unitarias (D-605).
- [x] T033 [P] [US3] (006) Prueba de que los avisos anteriores a la 006 no se envían y de que los correos de seguridad de la 001 siguen funcionando con su propio proceso (`avisos_pendientes` intacta). **Cierre.** escenario 4 de US3 y FR-614. **Dep.** T026.
- [x] T034 [US4] (006) Respaldo manual: procedimientos operativos `avisos:reencolar` y `avisos:estado` (`scripts/reencolar-avisos.ts`, `estado-avisos.ts`): reencola solo `FALLIDO` y cuenta por estado sin imprimir correos ni identificadores personales. **Cierre.** escenario 8 de US4; la salida pasa la prueba de datos centinela. **Dep.** T026.

## Fase 5 — Composición y contrato

- [x] T035 [US1] (006) `composicion/oferta-006.ts` y `notificaciones-006.ts`: registra controlador, repositorio, casos de uso y adaptadores de los dos puertos; arranca y detiene el proceso de envío junto con el de la 001 y respeta la opción `worker: false` que usan las pruebas (así ningún proceso cambia avisos durante las pruebas de 003 a 005). **Cierre.** la aplicación arranca con 74 operaciones y el orden de rutas esperado; con `worker: false` no se inicia ningún proceso de envío. **Dep.** T019, T020, T021, T026.
- [x] T036 (EXT) Ajustar las pruebas de composición que cuentan 71 operaciones (`seguimiento/composicion-contratos`, `arranque-completo-005` y el soporte de escenarios) para esperar 74 y comprobar además las tres rutas nuevas. **Cierre.** las comprobaciones previas se conservan y se añade la de 74. **Dep.** T035.
- [x] T037 [US1] (006) Espejo ejecutable del contrato en `tecnologia/backend/contracts/` y prueba de igualdad con `specs/006-notificaciones/contracts/openapi.json` y con las rutas reales. **Cierre.** prueba de contrato verde; ninguna ruta o `operationId` sobra ni falta. **Dep.** T035.
- [x] T038 [P] [US1] (006) Pruebas de contrato de respuestas con esquemas reales (`additionalProperties: false`, enlaces `^/[a-z0-9/-]+$`, ausencia de campos de entrega). **Cierre.** pasan con datos de los 13 tipos. **Dep.** T037.
- [x] T039 [P] (006) Prueba de arquitectura (`test/architecture/notificaciones.spec.ts`): Notificaciones no importa a Usuarios, Contrataciones ni Seguimiento; los puertos solo se implementan en la composición; nadie fuera de Notificaciones toca `avisos_negocio`. **Cierre.** pasa; los ciclos se detectan. **Dep.** T035.
- [x] T040 (EXT) Ampliar las pruebas de arquitectura existentes (`dependencias.spec.ts`) con la regla de 006 sin quitar ninguna. **Cierre.** pasan todas. **Dep.** T039.

## Fase 6 — Frontend

- [x] T041 [US1] (006) Modelo y API del frontend (`features/notificaciones/{modelos,infraestructura}`) con validación de la forma de las respuestas y manejo de 401 como el resto. **Cierre.** pruebas unitarias del cliente con respuestas reales del contrato. **Dep.** T037.
- [x] T042 [US1] (006) Lógica de aplicación: carga paginada, filtro, resumen, marcado optimista con reversión, sondeo de 60 s solo con la pestaña visible y al recuperar el foco. **Cierre.** pruebas unitarias con relojes simulados: sin sondeo en pestaña oculta, sin solapar peticiones. **Dep.** T041.
- [x] T043 [US1] (006) Componente de la campana con contador accesible, «99+» desde 100 y enlace a `/avisos`, integrado en `BarraLateral` y en la barra superior de 360 px. **Cierre.** pruebas de componente: nombre accesible, `aria-live` cortés, foco visible, sin desbordes. **Dep.** T042.
- [x] T044 [US1] (006) Pantalla `/avisos`: lista, filtro «Todos / Sin leer», «Cargar más», estados de carga, vacío y error con «Reintentar», marca de no leído por texto y forma, fecha relativa y absoluta. **Cierre.** pruebas de componente de cada estado y de teclado. **Dep.** T042.
- [x] T045 [US5] (006) Bloque «Requieren tu respuesta» con título, plazo y enlace, sobre la lista. **Cierre.** pruebas: aparece solo con avisos prioritarios; no depende solo del color. **Dep.** T044.
- [x] T046 [US2] (006) Abrir un aviso lo marca como leído (mejor esfuerzo) y navega al enlace; los enlaces se validan como rutas internas conocidas. **Cierre.** pruebas: falla del marcado no impide navegar; un enlace inesperado no navega. **Dep.** T044.
- [x] T047 (006) Ruta `/avisos` en `App.tsx` con sesión obligatoria y entrada en la navegación; estilos propios `notificaciones.css`. **Cierre.** pruebas de rutas: sin sesión redirige al acceso; actual marcada. **Dep.** T043, T044.
- [x] T048 [P] [US6] (006) Pruebas unitarias de escape y privacidad: textos con `<script>` simulado se muestran como texto; la interfaz no muestra estados de entrega. **Cierre.** pasan. **Dep.** T044.
- [x] T049 [P] (006) Pruebas de accesibilidad automatizadas (axe) de campana y pantalla en los tres anchos. **Cierre.** sin violaciones A/AA. **Dep.** T047.
- [ ] T050 [P] (006) Revisión manual de diseño a 360, 768 y 1366 px: capturas guardadas en `evidencia/`. **Cierre.** sin desbordes ni contenido oculto; capturas versionadas. **Dep.** T047. **Estado: abierta.** Pendiente de una persona; solo hay capturas automáticas (D-603).

## Fase 7 — Playwright, regresiones y seguridad

- [x] T051 [US1] (006) E2E (`test/e2e/notificaciones`): una contratación genera avisos para ambas partes; la campana muestra el contador; la bandeja los lista; abrir uno lleva al detalle y lo marca leído. **Cierre.** pasa en los 9 proyectos (3 navegadores × 3 anchos). **Dep.** T047.
- [x] T052 [P] [US5] (006) E2E del aviso con plazo: el prestador lo ve destacado con fecha; al confirmar o vencer deja de destacarse. **Cierre.** pasa en los 9 proyectos. **Dep.** T051.
- [ ] T053 [P] [US6] (006) E2E de errores y permisos: sesión vencida, enlace a un recurso ya no accesible (404 del destino), API caída con «Reintentar», lista vacía. **Cierre.** pasa en los 9 proyectos. **Dep.** T051. **Estado: abierta.** Parcial: error con reintento, vacío, paginación y cierre de sesión; falta sesión vencida y destino no accesible (D-604).
- [ ] T054 [P] [US1] (006) E2E con SMTP caído: la contratación se completa y el aviso aparece en la bandeja. **Cierre.** pasa. **Dep.** T051. **Estado: abierta.** Pendiente: no se detuvo Mailpit en un e2e de navegador (D-601). PR15 no se declara cumplida.
- [ ] T055 (EXT) Regresión completa de 001 a 005 con la composición nueva: unitarias, contrato, arquitectura, integración (`test:integration:003`, `:004`, `:005`) y Playwright de 003 a 005. **Cierre.** mismo número de pruebas o más, todas verdes; sin ninguna omitida o debilitada. **Dep.** T036, T040, T051. **Estado: abierta.** Parcial: 003 a 006 verificadas; contrato e integración de 001 y 002 no ejecutables aquí (D-608).
- [x] T056 [P] (006) Prueba de carga ligera de lectura: 1 000 avisos por cuenta y 50 cuentas, p95 < 500 ms de lista y resumen (SC-601). **Cierre.** medición guardada como evidencia local. **Dep.** T035.
- [ ] T057 [P] (006) Prueba de respaldo y restauración: los avisos con lectura y entrega sobreviven a la restauración y la migración 012 se reaplica. **Cierre.** pasa como la de la 005. **Dep.** T035. **Estado: abierta.** Pendiente (D-602).
- [x] T058 (006) Revisión de seguridad y privacidad con la matriz `matriz-seguridad.md`: cada fila con su prueba. **Cierre.** matriz completa sin filas sin evidencia; firma del Product Owner pendiente como en T053 de la 005. **Dep.** T022, T032, T038, T048.

## Fase 8 — CI y documentación

- [x] T059 (006) `.github/workflows/notificaciones.yml`: trabajos `calidad` y `validar-006` con Compose efímero (PostgreSQL, Mailpit, Garage), `29` migraciones esperadas, y las suites de la 006 seleccionadas por `notificaciones`, más regresión de 003, 004 y 005 por sus propios scripts; sin Playwright ni k6; un solo `down -v`. **Cierre.** el flujo corre en GitHub y registra su evidencia como artefactos. **Dep.** T055.
- [x] T060 (006) Scripts `test:integration:006` (`--testPathPatterns notificaciones`) y selección de unitarias, contrato y arquitectura por la misma palabra. **Cierre.** `npm run test:integration:006` ejecuta solo suites de `notificaciones`. **Dep.** T035.
- [x] T061 (EXT) Actualizar los flujos `finalizacion.yml` y `contratacion.yml` (28 → 29 migraciones) y `validar-001-ci.sh` (excluir `notificaciones` de las pruebas de 001, junto con `--exclude "test/unit/notificaciones/**"` y el equivalente del frontend). **Cierre.** cada flujo existente espera 29 y no ejecuta ninguna suite de `notificaciones`. **Dep.** T059, T060.
- [x] T062 [P] (006) Prueba de aislamiento de CI (`test/unit/notificaciones/aislamiento-ci.spec.ts`): el flujo de la 006 es propio, selecciona solo `notificaciones` para sus suites, ningún otro flujo ni script selecciona `notificaciones`, ninguna ruta de prueba de la 006 contiene palabras de otros flujos, espera 29 migraciones y usa una sola vez `down -v`. **Cierre.** pasa. **Dep.** T061.
- [x] T063 [P] (EXT) Ajustar `seguimiento/aislamiento-ci.spec.ts` (28 → 29) conservando todas sus demás comprobaciones. **Cierre.** pasa. **Dep.** T061.
- [x] T064 [P] (DOC) Actualizar `docs/02-arquitectura-software/api-rest.md` (tres rutas y límites), `docs/01-analisis-de-sistema` solo si cambia algún texto, `docs/trazabilidad.md` (HU22), `docs/05-gestion` (backlog y MVP) y `04-pruebas.md` (PR15 solo si hay evidencia). **Cierre.** documentos coherentes con lo implementado, sin afirmar entregas no probadas. **Dep.** T058.
- [x] T065 [P] (DOC) Documento de operación (`docs/` y `quickstart.md`): variables `SMTP_*` y `PUBLIC_URL`, Mailpit, procedimientos `avisos:*`, qué hacer ante `FALLIDO`, política de retención futura (18 meses) y el criterio para elegir el proveedor de producción (SPF, DKIM, DMARC, reputación del dominio). **Cierre.** revisado contra el código. **Dep.** T034.
- [x] T066 [P] (DOC) `evidencia/trazabilidad.md`: FR → código → pruebas → evidencia, y `evidencia/equivalencia-quickstart.md` si el recorrido humano no se realiza. **Cierre.** cada FR con prueba ejecutada y fecha. **Dep.** T055.

## Fase 9 — Cierre

- [ ] T067 (OPS) Evidencia final: resultados de cada suite, 9 proyectos de Playwright, recuentos antes y después de 001–005 y verificación de que no quedan bases temporales. **Cierre.** carpeta `evidencia/` completa. **Dep.** T055–T066. **Estado: abierta.** Parcial: evidencia en `tecnologia/.local/evidencia/006/` y `implementation-status.md`; quedan 80 bases temporales sin verificar ni borrar.
- [x] T068 (OPS) `implementation-status.md` con el estado real de cada tarea, las desviaciones y lo que quedó pendiente. **Cierre.** sin tareas marcadas sin evidencia. **Dep.** T067.
- [x] T069 (DOC) `excepciones.md` con cada desviación respecto de la especificación, su motivo y quién la aprobó. **Cierre.** vacío o completo. **Dep.** T067.
- [x] T070 (DOC) Marcar PR15 como verificada en `04-pruebas.md` y `trazabilidad.md` **solo** si T030, T054 y T074 tienen evidencia; si no, dejarla pendiente con el motivo. **Cierre.** estado coherente con la evidencia. **Dep.** T030, T054.
- [x] T071 (OPS) Descripción del Pull Request en `evidencia/descripcion-pull-request.md` sin atribuciones de coautoría; commits y Pull Request los hace el Product Owner. **Cierre.** archivo listo. **Dep.** T068.
- [x] T072 (OPS) Actualizar `.specify/feature.json` a `specs/006-notificaciones`. **Cierre.** apunta a esta carpeta. **Dep.** puerta previa.

- [x] T073 [US4] (006) Recuperación automática de `FALLIDO` transitorios (sonda cada 240 s con un intento restante, liberación de hasta 100 cada 10 s tras un envío exitoso, ventana 24 h, tope 3, `SKIP LOCKED`), con reloj e intervalos inyectables y la columna `recuperaciones`. **Cierre.** escenarios 9 a 12 de US4. **Dep.** T026, T027.
- [x] T074 [P] [US4] (006) Evidencia automatizada de EQ-08: con reloj inyectado, caída del SMTP mayor a 8,5 min, avisos `FALLIDO`, restablecimiento; el primer envío ocurre en ≤ 300 s, sin acción manual y sin duplicar avisos ni efectos; con el proveedor caído hay una sola sonda por intervalo; los permanentes no se tocan. **Cierre.** prueba verde con medición guardada en `evidencia/`. **Dep.** T073, T030.

## Dependencias entre fases

```
Fase 1 ─┬─> Fase 2 ─> Fase 3 ─┬─> Fase 4 ─> Fase 5 ─┬─> Fase 6 ─> Fase 7 ─> Fase 8 ─> Fase 9
        │                     └─ T019, T020 (EXT)   └─ T035 abre 6, 7 y 8
        └─ T006 (EXT) tras T003
```

Camino crítico: T001 → T003 → T013 → T025 → T026 → T035 → T037 → T041 → T042 → T044 → T047 → T051 → T055 → T059 → T061 → T067.

Resumen por etiqueta: 006: 56 · EXT: 9 · DOC: 5 · OPS: 4 (74). Tareas en paralelo `[P]`: 32.
