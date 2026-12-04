# Excepciones, desviaciones y diferimientos — 006

Estado al cierre de la implementación (2026-12-03). Este archivo registra lo que **no** salió exactamente como se especificó, los cambios hechos a pruebas y configuración de funcionalidades anteriores, y lo que queda diferido. **Ninguna aserción anterior se eliminó ni se debilitó**: los cambios son aditivos o refuerzan la comprobación. Nadie ha aprobado todavía estas excepciones; las decide el Product Owner.

## Desviaciones respecto de la especificación

| Id | Qué cambió | Motivo | Estado |
|---|---|---|---|
| X-01 | La **sonda no incrementa `recuperaciones`**; solo la liberación lo hace (antes `spec.md` C2 y US4-10 decían que cada recuperación contaba). | Con el proveedor caído se envía una sonda cada 240 s; si cada sonda consumiera una de las 3 recuperaciones, un aviso quedaría sin recuperación automática en 12 minutos de caída. | `spec.md` ya actualizada. Requiere aprobación. |
| X-02 | Las **pruebas de accesibilidad automatizadas** (T049) no usan axe-core, sino la auditoría propia del proyecto (`auditar`: nombres accesibles y contraste) más el recorrido por teclado (`recorrerConTeclado`) y las medidas de 44 px y desbordamiento. | Es el mismo instrumento de las funcionalidades 003 a 005; no se añadió una dependencia nueva. | Requiere aprobación. |
| X-03 | En **WebKit** la prueba de la campana no comprueba el indicador de foco por teclado. | WebKit excluye los enlaces del orden de Tab (convención de Safari) y Playwright no ofrece Opción+Tab. El indicador sí se comprueba en Chromium y Firefox con la misma hoja de estilos. | Limitación del navegador. |
| X-04 | **Defecto corregido durante la validación:** «requieren tu respuesta» consultaba el plazo de los 100 contratos que vencen primero; un prestador con más de 100 selecciones abiertas dejaba de ver las nuevas. Ahora parte de los 100 avisos de selección más recientes. | Hallado por los e2e en Firefox y WebKit. | Corregido, con prueba unitaria. |
| X-05 | **Defensa añadida en el frontend:** el destino de un aviso solo se acepta si es una ruta interna (`^/(?!/)[a-z0-9/-]*$`); si no, lleva a `/avisos`. | La matriz de seguridad (S9, T046) lo exigía y no estaba implementado en el cliente. | Corregido, con 2 pruebas. |
| X-06 | La regla `modulos-006-exponen-solo-api-publica` tenía `api-publica\.` dentro de una cadena JavaScript y perdía la barra (aceptaba cualquier carácter). | Error al escribirla. | Corregida; el código real la sigue cumpliendo. |

## Cambios en pruebas, configuración y flujos anteriores (EXT, D4)

| Archivo | Cambio | Por qué |
|---|---|---|
| `test/integration/solicitudes-cotizaciones/migraciones-003.spec.ts` | 11 → 12 migraciones aplicadas y reaplicadas | La 006 añade la migración `1796000000012` |
| `test/integration/solicitudes-cotizaciones/avisos-negocio.spec.ts` | La lista exacta de columnas de `avisos_negocio` incluye las nueve de la 006 | La 006 añade lectura y entrega; sigue sin admitir texto libre, correo ni datos personales |
| `test/integration/solicitudes-cotizaciones/diferimientos-e1-e2.spec.ts` | La lista de columnas admitidas incluye las de la 006, y la prohibición de columnas de entrega o lectura pasa a ser una lista exacta (`entrega_correo`, `enviado_en`, `intentos_entrega`, `leido_en`, `motivo_entrega`) | Igual |
| `test/integration/contratacion/migraciones.spec.ts` | 8 → 9 reversiones; antes se desactiva el disparador de usuario y se normalizan los avisos | La 006 se niega a revertirse con lectura o entrega registradas |
| `test/integration/contratacion/arranque-completo-004.spec.ts`, `test/soporte/contratacion/escenarios.ts` | Recuento de migraciones; opción nueva `worker` (por omisión `false`) | Montaje común de la 006 |
| `test/integration/seguimiento/migraciones-reversion.spec.ts`, `arranque-completo-005.spec.ts` | `normalizarAvisos`, 012 revertida primero, 5 reversiones, lista con la 012; recuento de operaciones | Igual |
| `test/unit/seguimiento/aislamiento-ci.spec.ts` | 28 → 29 migraciones | Igual |
| `.github/workflows/contratacion.yml`, `finalizacion.yml` | Esperan 29 migraciones | Igual |
| `tecnologia/scripts/validar-001-ci.sh` | Excluye las suites cuya ruta contiene `notificaciones` | La 001 no debe ejecutar pruebas de la 006 |
| `tecnologia/dependency-cruiser.cjs` | Regla `dominio-sin-detalles` con `pathNot` para el dominio de Notificaciones; regla nueva `modulos-006-exponen-solo-api-publica` | El dominio de Notificaciones usa su propio dominio; ningún otro módulo conoce internos de Notificaciones |
| `test/architecture/dependencias.spec.ts` | Caso de sensibilidad de la regla nueva y su nombre en la lista | T040 |
| `tecnologia/frontend/playwright.003.config.ts`, `test/unit/solicitudes-cotizaciones/ejecutor-e2e-003.test.ts` | Se admite `evidencia/006` y el patrón `**/notificaciones/**/*.spec.ts` | Los e2e de la 006 comparten ejecutor y entorno |
| `tecnologia/frontend/src/composicion/App.tsx`, `BarraLateral.tsx` | Ruta `/avisos`, campana en la barra superior | Integración mínima de la 006 |

No se alteraron los productores de avisos de la 003, la 004 ni la 005.

## Diferimientos y pendientes

| Id | Tema | Destino |
|---|---|---|
| D-601 | E2E de navegador con SMTP caído (T054) | **Resuelto** el 3 de diciembre de 2026 (Chromium, 1366 px, opt-in); PR15 verificada en local |
| D-602 | Respaldo y restauración con avisos (T057) | **Resuelto** el 3 de diciembre de 2026 (`respaldo-restauracion-006.spec.ts`) |
| D-603 | Revisión visual manual a 360, 768 y 1366 px (T050) y en celular real | Pendiente de una persona; las capturas automáticas están en `tecnologia/.local/evidencia/006/e2e` |
| D-604 | E2E de sesión vencida y de destino ya no accesible (parte de T053) | Pendiente; sí hay e2e de error con reintento, vacío, paginación y cierre de sesión |
| D-605 | Correo real por cada uno de los 11 tipos contra Mailpit (T032) | Parcial: un tipo con Mailpit real; el catálogo y las plantillas de los 13 tipos se prueban en unitarias |
| D-606 | Política de retención de 18 meses | Decisión futura del Product Owner |
| D-607 | CI de GitHub Actions de la 006 | Escrita (`notificaciones.yml`) y no ejecutada |
| D-608 | Contrato e integración de la 001 y la 002 | **Resuelto** el 3 de diciembre de 2026: 001 contrato 126/126 e integración 129/129; 002 contrato 76/76 e integración 165/165 (sin las suites `:infra`) |
