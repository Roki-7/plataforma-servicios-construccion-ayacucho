# Plan de implementación — 006 Notificaciones

**Rama:** `006-notificaciones` · **Especificación:** [spec.md](spec.md) · **Fecha:** diciembre de 2026

## Resumen

Una migración aditiva agrega lectura y entrega a `avisos_negocio`. El registro de avisos (ya existente) fija el estado de entrega inicial en la misma transacción del hecho de negocio. Un proceso periódico propio del módulo Notificaciones envía por SMTP fuera de transacción, con los reintentos de la 001. Tres operaciones REST (lista, resumen, marcar leído) y una campana con la pantalla `/avisos` en el frontend. Sin tablas, servicios ni infraestructura nuevos. Los productores de 003 a 005 no cambian.

## Decisiones del Product Owner incorporadas

D1 a D10 y las condiciones técnicas (ver `spec.md`). Clarificaciones C1 a C9 resueltas en la especificación.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| Lenguaje y plataforma | TypeScript en Node 24; NestJS, TypeORM, PostgreSQL 18; Redis y Garage sin usos nuevos |
| Frontend | React y Vite; Vitest y Playwright (matriz de 9 proyectos) |
| API | OpenAPI 3.1 bajo `/api/v1`; 3 operaciones nuevas, 74 en total |
| Persistencia | Sin tablas nuevas; 9 columnas, 5 restricciones, 4 índices nuevos y un disparador en `avisos_negocio`; migración `1796000000012` (29 en total) |
| Correo | `SmtpNodemailer` existente con `messageId` y cabeceras opcionales; Mailpit en desarrollo y CI (SMTP 1027, HTTP 8027 en el entorno integrado) |
| Entorno de pruebas | Entorno integrado `ayacucho-003-validacion` y bases descartables; sin contenedores nuevos |
| Rendimiento | p95 < 500 ms con 1 000 avisos por cuenta (SC-601); lote de 5 secuencial; arrendamiento de 60 s |
| Restricciones | Pool de 6 conexiones: ninguna conexión se retiene durante el SMTP; límite de cuerpo 64 KiB |

## Verificación de la constitución

| Principio | Cumplimiento |
|---|---|
| I Monolito modular, un dueño por dato | Notificaciones es dueña de `avisos_negocio` y de su entrega. Usuarios y Contrataciones aportan una operación pública estrecha cada uno, conectada por puertos en la composición: sin ciclos |
| II Arquitectura limpia | Catálogo y reglas en dominio; casos de uso con puertos; TypeORM y SMTP en infraestructura; controlador delgado |
| III Integridad de contratos | `CHECK` de coherencia, disparador de protección, sin `DELETE`, lectura inmutable una vez fijada |
| IV Seguridad por identidad, rol y participación | Cada consulta filtra por la cuenta autenticada; ajeno = inexistente; origen y sesión en la mutación; destino valida participación |
| V Avisos mediante bandeja de salida | El aviso y su tarea de envío nacen en la misma transacción; envío posterior con intentos registrados y reintentos controlados |
| VI Proveedores reemplazables | SMTP detrás de `TransporteCorreo`, con tiempos límite de 8 s y suspensión tras fallos repetidos |
| VII REST y OpenAPI | `contracts/openapi.json` con espejo e igualdad probada |
| VIII Idempotencia y concurrencia | `Idempotency-Key` en el marcado; `SKIP LOCKED`, arrendamiento y ficha de intento en el envío |
| IX Pruebas por escenario | PR15 con PostgreSQL y SMTP reales; unitarias, contrato, integración, permisos, concurrencia, arquitectura, regresión, frontend y Playwright |
| X Calidad de frontend | Sin pantallas provisionales; 360, 768 y 1366 px; teclado y lector de pantalla |
| XI Trazabilidad | `evidencia/trazabilidad.md` con FR → código → pruebas |
| XII Simplicidad | Sin tabla nueva, sin cola, sin tiempo real, sin preferencias; un proceso periódico |

## Estructura prevista

```
tecnologia/backend/src/
  modulos/notificaciones/
    api-publica.ts                       # + puertos DirectorioDeCorreos y PlazosDeRespuesta, catálogo exportado
    dominio/{catalogo-avisos,plantillas-correo,reglas-entrega,errores}.ts
    aplicacion/{listar-avisos,resumir-avisos,marcar-leido,cursor}.ts
    aplicacion/puertos/{repositorio-avisos,directorio-correos,plazos-respuesta}.ts
    infraestructura/{migraciones/avisos-entrega.ts, avisos-negocio.ts (registro con entrega),
                     repositorio-avisos.ts, worker-avisos-negocio.ts, smtp.ts (messageId opcional)}
    presentacion/avisos.controller.ts
  modulos/usuarios-acceso/api-publica.ts       # + correoDeCuenta(cuentaId) (solo lectura)
  modulos/contrataciones/api-publica.ts        # + plazosAbiertosParaPrestador(cuentaId, ids)
  composicion/{oferta-006, notificaciones-006, app.module, migraciones-003, main}.ts
  scripts/{reencolar-avisos, estado-avisos}.ts
tecnologia/backend/test/{unit,contract,integration,architecture}/notificaciones/
tecnologia/frontend/src/features/notificaciones/   # campana, página /avisos, aviso, bloque de respuesta pendiente
tecnologia/frontend/test/{unit/notificaciones,e2e/notificaciones}/
.github/workflows/notificaciones.yml
```

Nombres de ruta de prueba: contienen `notificaciones` y ninguna de las palabras de los otros flujos (`prestadores-catalogo`, `solicitudes-cotizaciones`, `contratacion`, `seguimiento`).

## Flujos principales

**Registro (transacción del hecho de negocio).** El productor llama a `AvisosNegocioApi.registrar` como hoy. Para cada aviso, el catálogo fija `entrega_correo` (`PENDIENTE` o `NO_APLICA`) y `prioridad`. La clave lógica evita duplicados.

**Envío (proceso periódico, cada 1 s, lote de 5).**
1. Cierra como `FALLIDO` los `ENVIANDO` con arrendamiento vencido e intentos agotados.
2. Reclama un aviso con una sola sentencia (`FOR UPDATE SKIP LOCKED`, orden `prioridad DESC, proximo_intento_en`): pasa a `ENVIANDO`, `intentos_entrega + 1`, `lease_hasta = ahora + 60 s`. Sin transacción abierta después.
3. Si es prioritario, consulta `PlazosDeRespuesta`; plazo vencido ⇒ `OMITIDO(PLAZO_VENCIDO)`.
4. Resuelve la dirección con `DirectorioDeCorreos`; sin dirección ⇒ `OMITIDO(SIN_CORREO)`.
5. Compone el texto (plantilla general o con plazo) y envía con `Message-ID` estable.
6. Éxito ⇒ `ENVIADO`. Fallo ⇒ `PENDIENTE` con espera `min(300, 2^(n+1))` s o `FALLIDO` en el intento 8. La escritura exige que `intentos_entrega` siga siendo el del reclamo.
7. Tres fallos seguidos ⇒ suspensión de 30 s.

**Recuperación automática (H1/EQ-08).** En cada paso, con límite de frecuencia: (a) si hubo un envío exitoso en los últimos 60 s, libera hasta 100 `FALLIDO` recuperables (transitorios, de 24 h, `recuperaciones < 3`) a `PENDIENTE` con intentos en 0, como máximo cada 10 s; (b) si no, cada 240 s devuelve **uno** con `intentos_entrega = 7` (un solo envío restante). Ambas con `FOR UPDATE SKIP LOCKED`. Un envío exitoso de la sonda activa la liberación del resto.

**Bandeja.** `GET /avisos` consulta por `(cuenta, creado_en, id)` con cursor; para los `SELECCION_RECIBIDA` de la página llama a `PlazosDeRespuesta` en lote y agrega `requiereRespuesta`. `GET /avisos/resumen` cuenta los no leídos con el índice parcial y lista los prioritarios. `PATCH` marca leído con `UPDATE … SET leido_en = COALESCE(leido_en, clock_timestamp()) WHERE id = $1 AND cuenta_destinatario_id = $2`.

## Pantallas

- **Campana** en la navegación (barra lateral y barra superior en 360 px): contador accesible («3 avisos sin leer»), «99+» desde 100, enlace a `/avisos`; consulta el resumen al montar, al recuperar el foco y cada 60 s con la pestaña visible.
- **`/avisos`**: bloque «Requieren tu respuesta» con título, plazo y enlace; filtro «Todos / Sin leer»; lista con título, mensaje, fecha relativa y absoluta, marca visible de no leído (texto y forma, no solo color); «Cargar más»; estados de carga, vacío («No tienes avisos») y error con «Reintentar»; abrir un aviso lo marca como leído y navega.
- Responsiva a 360, 768 y 1366 px; teclado completo; `aria-live` cortés para el contador; textos escapados.

## Estrategia de pruebas

Unitarias (catálogo, plantillas, reglas de entrega, cursor, contador), contrato (OpenAPI, espejo, 74 operaciones), integración con PostgreSQL y Mailpit reales (migración, registro, lectura, permisos, entrega, reintentos con SMTP simulado, concurrencia, duplicados, privacidad con datos centinela, PR15), arquitectura (sin ciclos, sin acceso a tablas ajenas), regresión de 001 a 005, frontend (Vitest) y Playwright (9 proyectos). CI propia que selecciona por nombre de ruta.

## Riesgos principales

Ver `trazabilidad-y-riesgos.md`. Los más relevantes: columnas nuevas que rompan pruebas de 003 a 005 que leen `avisos_negocio` con `SELECT *`; el disparador que impide `DELETE` frente a pruebas que limpian filas; reenvíos por confirmación perdida; agotamiento del pool; entregabilidad en producción.
