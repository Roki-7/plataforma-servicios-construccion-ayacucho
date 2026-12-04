# Equivalencia del quickstart · 006 Notificaciones

**El quickstart no se ejecutó a mano.** Este documento muestra qué prueba automática cubre cada paso y cuáles quedan sin cubrir. Se propone al Product Owner aprobar por escrito esta equivalencia o ejecutar él el recorrido (en especial las secciones 5 y 7).

| Quickstart | Cobertura automática | Falta |
|---|---|---|
| **1. Preparar** (29 migraciones, Mailpit, cuentas) | `migracion.spec.ts` (29 migraciones, la última `1796000000012`); las suites montan Mailpit y las cuentas ficticias | Vaciar Mailpit a mano |
| **2. Bandeja** (campana con contador, aviso genérico sin datos de la contraparte, abrir y marcar leído, filtro «Sin leer») | E2E `notificaciones.spec.ts` (prestador y cliente, 9 proyectos); `bandeja.spec.ts` (privacidad, lista, filtro, contador, lectura) | — |
| **3. Correo** (un correo genérico por aviso, `SOLICITUD_CAMBIADA` y `SOLICITUD_CERRADA` sin correo, flujo completo) | E2E (correo en Mailpit sin precio, nombres ni identificadores); `entrega.spec.ts` (Mailpit real, `Message-ID`, cabeceras); `catalogo-avisos.spec.ts` (los 11 tipos con correo y los 2 sin él) | Correo real de cada uno de los 11 tipos contra Mailpit (D-605) |
| **4. Aviso con plazo** (bloque «Requieren tu respuesta» con fecha límite, deja de destacarse al confirmar o vencer) | E2E (bloque con plazo y «Responder»); `bandeja.spec.ts` (el aviso deja de destacarse al confirmar y al vencer el plazo); `entrega.spec.ts` (prioridad y `PLAZO_VENCIDO`) | — |
| **5. Falla de SMTP** (contratación normal, aviso visible, recuperación en < 5 min, `avisos:estado`) | `pr15.spec.ts` (SMTP caído durante selección, cotización y cierre: el aviso se ve, se reintenta y llega a Mailpit sin duplicados); `recuperacion-eq08.spec.ts` (reloj inyectado, primer envío ≤ 300 s, tope de 3, ventana de 24 h); `avisos:estado` y `avisos:reencolar` ejecutados en simulacro | **E2E de navegador con SMTP caído (T054)**: no se detuvo el contenedor de Mailpit real |
| **6. Permisos** (404 de un aviso ajeno, 401 sin sesión, `PATCH` con `leido: false` → 400) | `bandeja.spec.ts` (ajeno = inexistente, sin sesión, origen, cuerpo no válido) | — |
| **7. Pantallas** (360, 768 y 1366 px, teclado, foco, contador anunciado) | E2E `accesibilidad.spec.ts` (nombres, contraste, teclado, 44 px, zoom al 200 %, sin desbordamiento) y capturas en `tecnologia/.local/evidencia/006/e2e/capturas`; Vitest (el contador se anuncia en una región `status`) | Revisión visual de una persona y celular real (T050, D-603); el foco por teclado de la campana en WebKit (X-03) |
| **8. Suites** | Resultados en `implementation-status.md` | — |
