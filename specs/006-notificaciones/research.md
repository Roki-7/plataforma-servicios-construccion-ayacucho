# Investigación y decisiones técnicas — 006 Notificaciones

| # | Tema | Decisión | Alternativas descartadas |
|---|---|---|---|
| R1 | Dónde viven bandeja y cola de correo | En `avisos_negocio`: columnas de lectura y entrega. Un solo registro por aviso, creado en la transacción del hecho de negocio por `registrar`, que ya existe | Tabla `entregas_aviso` aparte: más migraciones, más uniones y dos escrituras por aviso sin ganancia real. Reutilizar `avisos_pendientes`: mezcla seguridad (cifrado AEAD, vencimientos de 15 min) con negocio y contradice FR-614 |
| R2 | Lectura y entrega | Columnas independientes (`leido_en`, `entrega_correo`); la heredada `estado = 'REGISTRADO'` queda intacta | Reutilizar `estado`: obligaría a relajar el `CHECK` de 003 y mezcla dos conceptos |
| R3 | Contenido del correo | Texto plano, asunto fijo y dos plantillas, sin datos de negocio; la dirección se resuelve al enviar y nunca se guarda en el aviso | Guardar el cuerpo cifrado como la 001: innecesario si el cuerpo no tiene datos; HTML: superficie de inyección y de seguimiento sin beneficio |
| R4 | Proceso de envío | Clase propia `WorkerAvisosNegocio` con el patrón de `WorkerCorreo` (intervalo de 1 s, lote de 5, `SKIP LOCKED`, arrendamiento, suspensión tras 3 fallos). Reclama con una sola sentencia `UPDATE … WHERE id = (SELECT … FOR UPDATE SKIP LOCKED)` sin transacción abierta | Compartir `WorkerCorreo`: acopla seguridad con negocio. Cola externa o Redis: prohibido (Constitución XII y condiciones del PO) |
| R5 | Arrendamiento | 60 s por intento (3 fases de 8 s de SMTP + base de datos caben con holgura). El resultado se escribe con el contador de intentos como ficha, para que un proceso rezagado no pise a quien reclamó después | 30 s de la 001: margen estrecho para tres fases de 8 s |
| R6 | Reintentos (D8) | 8 intentos, espera `min(300, 2^(n+1))` s: 4, 8, 16, 32, 64, 128, 256 → `FALLIDO` tras ≈ 8,5 min. Cumple «nuevo intento en ≤ 5 min» de EQ-08 para caídas más cortas; la recuperación automática (R15) cubre las más largas | Reintento infinito: riesgo de correos viejos e inaccionables. Cambiar los 8 intentos: contradice D8 |
| R7 | Duplicados (D9) | `Message-ID` estable `<avisoId@host de PUBLIC_URL>`; idempotencia por clave lógica al registrar; reclamo con arrendamiento. Una confirmación perdida produce, como máximo, un reenvío con el mismo identificador | Afirmar entrega única: imposible sin soporte del proveedor (EQ-08) |
| R8 | Dependencias entre módulos | Puertos `DirectorioDeCorreos` y `PlazosDeRespuesta` en Notificaciones, implementados en `composicion/`. Usuarios y Contrataciones ya importan Notificaciones; importar en sentido contrario crearía ciclos que dependency-cruiser prohíbe | Que Notificaciones importe esos módulos |
| R9 | Prioridad operativa | Columna `prioridad` fijada por el catálogo al registrar; la cola ordena por `prioridad DESC`; el correo se omite si el plazo venció; la bandeja calcula `venceEn` en lectura mediante `PlazosDeRespuesta` | Copiar `fecha_limite` al aviso: obligaría a cambiar el productor de la 004 |
| R10 | Paginación | Cursor opaco `(creado_en, id)` en base64url validado; orden descendente; sin `OFFSET` | `OFFSET`: costoso y se desplaza con avisos nuevos |
| R11 | Contador | `GET /avisos/resumen` con `count` sobre el índice parcial de no leídos, acotado a 1 000 (se muestra «99+» en la interfaz) | Incluirlo en cada lista: obliga a pedir una página solo para el contador |
| R12 | Actualización en pantalla | Consulta del resumen al montar, al volver a enfocar la ventana y cada 60 s con la pestaña visible; sin WebSocket (D10) | SSE, WebSocket: fuera de alcance |
| R13 | Transporte | `SmtpNodemailer` con una ampliación aditiva: `EnvioCorreo` admite `messageId` y cabeceras opcionales (`Auto-Submitted: auto-generated`); sin ellas, el comportamiento de la 001 es idéntico | Segundo transporte: duplicación |
| R14 | Enlaces | Ruta fija `/avisos` sobre `PUBLIC_URL` (ya validado como origen HTTPS) | Enlaces profundos con identificadores en el correo: exponen más sin necesidad; la bandeja ya lleva al recurso |
| R15 | Recuperación de `FALLIDO` (H1) | **Automática y acotada**: sonda de un solo envío cada 240 s (aviso devuelto con un intento restante), liberación de ≤ 100 avisos cada 10 s tras un envío exitoso, ventana de 24 h, tope de 3 recuperaciones, solo causas transitorias. Respaldo manual: `avisos:reencolar` y `avisos:estado` | Reintento infinito o periódico de todos los `FALLIDO`: satura al proveedor; depender solo del script: incumple la instrucción del PO |
| R16 | Pool de conexiones | El proceso usa una conexión por sentencia, liberada antes del SMTP; el pool es de 6 y el lote es secuencial | Lotes concurrentes: riesgo de agotar el pool (síntoma visto en la 005) |
| R17 | CI | Flujo propio con Mailpit del entorno integrado (SMTP 1027, HTTP 8027); sin Playwright ni k6 | Reutilizar el flujo de la 005: mezcla infraestructuras |

## Hallazgos de la lectura del código

- `AvisosNegocioPostgres.registrar` ya es la única vía de escritura; añadirle el estado de entrega inicial no toca a los productores.
- `avisos_negocio` tiene hoy el `CHECK (estado = 'REGISTRADO')` y claves lógicas por tres formas; la 006 no las cambia.
- `SmtpNodemailer` fija `messageId` a `<id@seguridad.invalid>`: el de negocio necesita otro dominio y el mismo identificador en cada reintento.
- `ResumenDeContratacion` no trae el plazo (`fecha_limite`): se necesita una operación pública nueva y estrecha en Contrataciones.
- La API pública de Usuarios no expone el correo por cuenta: se necesita una operación nueva y estrecha.
- Contradicción de tiempos (C2): documentada y acotada en `spec.md`.
