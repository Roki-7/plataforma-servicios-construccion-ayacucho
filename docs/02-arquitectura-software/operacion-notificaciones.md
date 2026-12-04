# Operación de las notificaciones (006)

Guía para quien opera la plataforma. Describe cómo se entregan los avisos por correo, qué hacer cuando el correo falla y qué datos se conservan. Complementa [`api-rest.md`](api-rest.md) y la especificación [`specs/006-notificaciones`](../../specs/006-notificaciones/spec.md).

## Cómo funciona

- Cada hecho de negocio (selección, confirmación, cierre, observación…) registra un **aviso** en la tabla `avisos_negocio` dentro de la misma transacción que el hecho. La tabla es a la vez la **bandeja** de la persona y la **cola** de entrega por correo.
- Leer y entregar son independientes: un aviso es visible en la bandeja aunque el correo falle, y marcarlo como leído no cancela su envío.
- Un proceso de envío propio (en el mismo proceso de la API, sin servicios nuevos) toma los avisos pendientes, resuelve la dirección de correo al enviar y manda un correo **genérico** (asunto fijo, texto plano, enlace a `/avisos`). El correo no lleva nombres, precios, teléfonos ni identificadores.
- Los correos de seguridad de Usuarios y acceso (recuperación de contraseña) usan otra tabla y otro proceso, y no se ven afectados.
- Los avisos anteriores a la 006 se muestran en la bandeja pero **no se envían** por correo.

## Variables de entorno

| Variable | Uso |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_FROM` | Proveedor de correo (ya existentes desde la 001) |
| `SMTP_USER`, `SMTP_PASSWORD` | Credenciales, solo si el proveedor las exige; nunca se escriben en bitácoras |
| `PUBLIC_URL` | Origen HTTPS con el que se arma el enlace del correo |

En el entorno local de validación el correo lo recibe Mailpit (panel en el puerto 8027); nunca sale a Internet.

## Reintentos y recuperación automática

| Situación | Comportamiento |
|---|---|
| Fallo del proveedor | Hasta **8 intentos** con espera `min(300, 2^(n+1))` s (4, 8, 16, 32, 64, 128, 256 s). Tres fallos seguidos suspenden el proceso 30 s. |
| Intento 8 fallido | El aviso queda `FALLIDO` con motivo `SMTP_NO_DISPONIBLE` o `ENTREGA_NO_CONFIRMADA` (causas **transitorias**). |
| Proveedor caído varios minutos | Una **sonda** cada 240 s envía un solo aviso recuperable. Si el proveedor responde, se **liberan hasta 100 avisos cada 10 s**. El primer envío ocurre en ≤ 300 s tras restablecerse (EQ-08), sin acción manual. |
| Límites | Solo avisos de las últimas 24 h, como máximo 3 liberaciones por aviso. Los `OMITIDO` (`SIN_CORREO`, `PLAZO_VENCIDO`) son permanentes y nunca se reintentan. |
| Aviso con plazo vencido | El aviso prioritario (`SELECCION_RECIBIDA`) cuyo plazo ya no está abierto se omite: no tiene sentido pedir una respuesta fuera de plazo. |

## Procedimientos manuales (respaldo)

Se ejecutan desde `tecnologia/backend` contra la base dedicada de validación. Solo imprimen **cantidades**, nunca correos ni identificadores.

```
npm run avisos:estado
npm run avisos:reencolar                      # simulacro: cuenta lo que se volvería a encolar
npm run avisos:reencolar -- --confirmar       # aplica el reencolado
npm run avisos:reencolar -- --horas 48 --limite 500 --confirmar
```

`avisos:reencolar` solo devuelve a `PENDIENTE` los `FALLIDO` transitorios (por omisión de las últimas 24 h, hasta 100). Se usa para los avisos que la recuperación automática ya no cubre (más de 24 h o con las 3 liberaciones agotadas).

## Qué revisar si no llegan correos

1. `npm run avisos:estado`: ¿hay `PENDIENTE` con espera larga? ¿`FALLIDO` con motivo transitorio?
2. ¿Responde el proveedor SMTP (en validación, el contenedor de Mailpit)? Con el proveedor restablecido, la recuperación automática actúa en ≤ 5 min.
3. Si hay `FALLIDO` antiguos, usar `avisos:reencolar` (primero en simulacro).
4. Si hay `OMITIDO / SIN_CORREO`, la cuenta no tiene dirección de correo: no es un fallo de entrega.

## Retención

- `avisos_negocio` **no se borra**: un disparador de PostgreSQL impide el `DELETE` y no hay borrado automático. La fecha de lectura se fija una sola vez.
- El aviso solo guarda identificadores (cuenta, solicitud, contratación); la dirección de correo no se copia y el texto del correo no se guarda.
- Una política de retención de **18 meses** queda como decisión futura del Product Owner; no está implementada.
- La migración `1796000000012` se niega a revertirse si ya hay avisos leídos o con entrega registrada, para no perder ese estado.
