---
description: "Tareas de implementación de 007 Asistente de Inteligencia Artificial de WasiMaki"
---

# Tasks: 007 — Asistente de Inteligencia Artificial

**Rama** · `007-asistente-ia`

**Entradas.** [Especificación](spec.md), [plan](plan.md), [investigación](research.md), [modelo de datos](data-model.md), [OpenAPI](contracts/openapi.json), [contratos internos](contracts/README.md), [guía de validación](quickstart.md) y [constitución](../../.specify/memory/constitution.md).

## Formato y alcance de ejecución

Cada tarea identifica su archivo o evidencia de destino, un resultado verificable y sus dependencias. `[P]` indica que puede avanzar junto a otras tareas de archivos distintos una vez satisfechas sus dependencias. `[US1]` a `[US3]` identifican las historias P1 de la especificación. Los destinos nuevos son previstos. Las tareas de pruebas de cada historia se preparan antes de su funcionalidad y se verifica su capacidad de detectar la ausencia o rotura del comportamiento.

Las fases 1 a 6 se diseñan para ejecutarse con simuladores en entornos aislados cuando se autorice implementar. La fase 7 contiene comprobaciones previas al adaptador real. La fase 8 requiere las autorizaciones específicas indicadas. El uso con personas reales queda sujeto a la revisión de privacidad y retención. Las decisiones aprobadas mantienen los contratos de 001–006, la búsqueda manual pública y las 76 operaciones previstas para `oferta-007`.

## Fase 1 — Preparación compartida

- [x] T001 Fijar la línea base contractual en `tecnologia/.local/evidencia/007/contratos-base.json`. Comparar cada contrato 001–006 con su espejo backend, registrar inventarios acumulados 17/40/58/65/71/74 y confirmar que el contrato 007 solo añade interpretación y confirmación hasta 76.
- [x] T002 [P] Preparar una base PostgreSQL desechable y datos ficticios en `tecnologia/backend/test/soporte/asistente-ia/entorno.ts` y `tecnologia/backend/test/soporte/asistente-ia/fixtures.ts`. Verificar aislamiento por ejecución, cinco actores de CA-IA-18, dos sesiones de una cuenta, oferta visible y no visible, categorías homónimas y actividad propia y heredada del padre. Dep. T001.
- [x] T003 [P] Definir el runner de navegador en `tecnologia/frontend/playwright.007.config.ts` y el soporte en `tecnologia/frontend/test/soporte/asistente-ia/entorno.ts`. Usar HTTPS de validación, composición simulada, Chromium, Firefox y WebKit a 360/768/1366 px, y evidencias separadas e inspeccionables sin credenciales, texto original ni cuerpos externos. Dep. T001.

## Fase 2 — Fundamentos para las tres historias

- [x] T004 [P] Escribir pruebas de autorización, entrada y privacidad en `tecnologia/backend/test/unit/asistente-ia/entrada-y-acceso.spec.ts`. Comprobar rechazo antes del adaptador para perfil ausente, sesión vencida, campos no admitidos, entrada vacía, Unicode inválido, más de 500 puntos de código, entrada superior al límite de tokens (1 024; 2 048 desde D-704a) y datos personales claros, dudosos o con comprobación inconclusa. Dep. T002.
- [x] T005 [P] Escribir pruebas de admisión y deduplicación en `tecnologia/backend/test/integration/asistente-ia/admision-postgres.spec.ts`. Comprobar en PostgreSQL aislado los límites de 3/60 s y 15/24 h por cuenta, 150/24 h globales, 3 000 intentos y US$2 estimados, el corte previo al exceso y la unicidad de una intención concurrente. Dep. T002.
- [x] T006 [P] Definir los puertos de interpretación, admisión y confirmación en `tecnologia/backend/src/modulos/catalogo/aplicacion/puertos/asistencia-ia.ts` y el simulador con reloj, latencia, resultados, contador y cota de tokens inyectable en `tecnologia/backend/test/soporte/asistente-ia/interprete-simulado.ts`. Verificar texto elegible y plazo restante, resultados semánticos y técnicos acotados y cero tipos o dependencias de Gemini en Aplicación. La cota simulada no acredita la del modelo real. Dep. T002.
- [x] T007 [P] Conectar autorización de 001 conforme a D-701 en `tecnologia/backend/src/modulos/catalogo/presentacion/autorizacion-asistencia.ts`. Exigir sesión vigente y perfil cliente, incluidos dobles perfiles, mediante `UsuariosAcceso.exigir`. Comprobar 401 y 403 respetando el contrato, cuenta obtenida exclusivamente del servidor y GET manual público. Dep. T004.
- [x] T008 [P] Implementar validación local de entrada conforme a D-703 en `tecnologia/backend/src/modulos/catalogo/aplicacion/validar-descripcion-asistida.ts` y `tecnologia/backend/src/modulos/catalogo/infraestructura/privacidad-descripcion.ts`. Exigir texto plano, Unicode válido y hasta 500 puntos de código, con contenido al recortar espacios, y verificar el mismo texto que saldría del backend. Ante detección, duda o fallo informar corrección sin reflejar valores y hacer cero llamadas. Dep. T004, T006.
- [x] T009 [P] Definir migración y registro de persistencia optativo en `tecnologia/backend/src/modulos/catalogo/infraestructura/migraciones/control-asistencia-007.ts` y `tecnologia/backend/src/composicion/persistencia-007.ts`. Comprobar una fila por demostración, unicidad por demostración, cuenta y huella de clave, índices por demostración y tiempo y por demostración, cuenta y tiempo, y acumulados separados del enlace por cuenta. Excluir texto original y cuerpos externos. Dep. T005.
- [x] T010 Implementar admisión e idempotencia duraderas en `tecnologia/backend/src/modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.ts`. Verificar bloqueo de fila y lectura posterior de ventanas con reloj PostgreSQL, reserva entera previa al despacho, corte por el primer tope e intentos enviados o inciertos contabilizados sin repetición. Usar huellas con separación de dominio tras validar privacidad y reproducir solo resultado canónico con autorización y vigencia verificadas. Conservar deduplicación y acumulados frente a reinicio o resultado vencido. Dep. T005, T006, T008, T009.
- [x] T011 [P] Preparar modos y punto de composición en `tecnologia/backend/src/composicion/configuracion-asistencia-007.ts` y `tecnologia/backend/src/composicion/aplicacion-007.ts`. Dejar deshabilitado como valor seguro, permitir simulador por inyección y mantener inaccesible el adaptador real mientras falten sus comprobaciones. Verificar que 001–006 arrancan sin requerir configuración, migración o clave de 007. Dep. T006, T009.
- [x] T012 Verificar los fundamentos en `tecnologia/.local/evidencia/007/fundamentos.md`. Registrar resultados de entrada, autorización, cuota, idempotencia y modo simulado en el entorno desechable. Comprobar corte preventivo, sesiones compartidas y almacenamiento sin descripciones. Dep. T003, T007, T008, T010, T011.

## Fase 3 — US1 · Orientar una búsqueda con palabras cotidianas (P1)

**Objetivo.** Revisar hasta tres clasificaciones vigentes, elegir una, ajustar manualmente distrito y disponibilidad declarada y consultar la oferta solo al confirmar.

**Prueba independiente.** Con el simulador y oferta ficticia, obtener la misma página que con los filtros manuales equivalentes. Cambiar la clasificación durante la revisión y comprobar 409 sin ejecutar la consulta obsoleta.

### Pruebas

- [x] T013 [P] [US1] Probar el contrato de interpretación en `tecnologia/backend/test/contract/asistente-ia/interpretacion.spec.ts`. Exigir `Origin`, Bearer, `Idempotency-Key` y cuerpo cerrado con límite de transporte de 8192 bytes y descripción de 1–500 caracteres. Cubrir `PROPUESTA` con 1–3 alternativas, `ACLARACION_NECESARIA` y `SIN_CLASIFICACION`. Rechazar campos ajenos y un padre con solo uno de sus dos campos. Comprobar en las respuestas la unicidad por `filtro` y `clasificacionId`, incluso si las sugerencias traen etiquetas distintas. Dep. T012.
- [x] T014 [P] [US1] Probar la confirmación en `tecnologia/backend/test/contract/asistente-ia/confirmacion.spec.ts`. Aceptar solo `servicios` o `prestadores`, un criterio `categoria` o `especialidad` con UUID, distrito válido y disponibilidad declarada booleana opcionales, página inicial 1, tamaño por omisión 20 y máximo 50. Verificar 409 `CLASIFICACION_NO_VIGENTE` y cero llamadas al proveedor al confirmar o paginar. Dep. T012.
- [x] T015 [P] [US1] Probar integridad del catálogo en `tecnologia/backend/test/integration/asistente-ia/catalogo-y-confirmacion.spec.ts`. Cubrir CA-IA-01 a CA-IA-07 con etiquetas oficiales, homónimos, padre inactivo, cambio de vigencia concurrente y equivalencia de ambos tipos y páginas respecto a 002, distinguiendo `total = 0` de página fuera del conjunto. Resolver descriptores equivalentes a una sola alternativa por `filtro` y `clasificacionId`. Dep. T012.
- [x] T016 [P] [US1] Probar el recorrido con simulador en `tecnologia/frontend/test/e2e/asistente-ia/confirmacion.spec.ts`. Verificar CA-IA-01 a CA-IA-08. Incluir casos claros, multitrabajo, texto insuficiente, filtros manuales, confirmación explícita y cero consultas asistidas antes del gesto. Mantener una respuesta en vuelo durante el cierre o cambio de cuenta y comprobar que el gesto y la propuesta previos dejan de ser aplicables y la respuesta tardía se descarta. Dep. T012.

### Implementación prevista

- [x] T017 [US1] Resolver alternativas conforme a D-702 en `tecnologia/backend/src/modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.ts`. Aceptar solo categorías, subcategorías o especialidades, aplicar normalización y jerarquía de 002, descartar inactivas y homónimos ambiguos y devolver hasta tres distintas con identificador oficial, nombre y contexto del padre si existe. Dep. T013, T015.
- [x] T018 [US1] Orquestar interpretación en `tecnologia/backend/src/modulos/catalogo/aplicacion/interpretar-busqueda.ts`. Validar privacidad y cota antes de admitir, comprobar el contrato estricto de salida y descartar salidas truncadas, acciones, enlaces y supuestos datos de oferta. Emitir exclusivamente estados y alternativas de WasiMaki, con deduplicación y sin ejecutar búsquedas. Dep. T010, T013, T017.
- [x] T019 [US1] Implementar confirmación en `tecnologia/backend/src/modulos/catalogo/aplicacion/confirmar-busqueda-asistida.ts` y propagar el contexto a `tecnologia/backend/src/modulos/catalogo/infraestructura/persistencia/consultas-publicas.ts`. Revalidar la actividad efectiva bajo el bloqueo compartido de revisión de oferta y ejecutar los mismos predicados y representadores de 002 en la misma unidad de trabajo. Si la clasificación deja de ser válida, devolver 409 antes de buscar. Dep. T014, T015.
- [x] T020 [US1] Registrar las dos operaciones en `tecnologia/backend/src/modulos/catalogo/presentacion/busquedas-asistidas.controller.ts` y `tecnologia/backend/src/composicion/oferta-007.ts`. Empaquetar el espejo `tecnologia/backend/contracts/asistente-ia.openapi.json` y conectarlo al compositor en `tecnologia/backend/src/composicion/app.module.ts`. Exponer la composición optativa en `tecnologia/backend/src/composicion/main.ts`. Comprobar correspondencia router–OpenAPI, 76 operaciones en `oferta-007` e inventarios previos intactos. Dep. T011, T018, T019.
- [x] T021 [US1] Integrar el panel de la búsqueda existente en `tecnologia/frontend/src/features/prestadores-catalogo/presentacion/BuscarOferta.tsx` y `tecnologia/frontend/src/features/prestadores-catalogo/presentacion/AsistenteBusqueda.tsx`, con cliente en `tecnologia/frontend/src/features/prestadores-catalogo/infraestructura/api-asistencia-007.ts`. Pasar la sesión y el perfil cliente desde `tecnologia/frontend/src/composicion/App.tsx`. Vincular resultado, gesto y borrador a la sesión activa e invalidarlos al cerrar o cambiar de cuenta. Descartar respuestas tardías. Ofrecer una selección por consulta, conservar distrito y disponibilidad manuales y aplicar solo tras confirmar. Dep. T016, T020.
- [x] T022 [US1] Validar US1 en `tecnologia/.local/evidencia/007/us1.md`. Demostrar equivalencia con la vía manual, ausencia de llamada al intérprete durante confirmación y paginación, y descarte de propuestas obsoletas o de respuestas tardías. Dep. T013, T014, T015, T016, T021.

## Fase 4 — US2 · Continuar con la búsqueda tradicional si la asistencia falla (P1)

**Objetivo.** Mantener filtros utilizables ante errores, límites, indisponibilidad y respuestas inválidas, con control compartido de circuitos y tiempos.

**Prueba independiente.** Simular proveedor sin respuesta, agotamiento de cuota y HTTP 429. Conservar la consulta manual equivalente y ofrecer el aviso con filtros utilizables en 8 s como máximo.

### Pruebas

- [x] T023 [P] [US2] Probar estados de degradación en `tecnologia/backend/test/contract/asistente-ia/degradacion.spec.ts`. Comprobar 429 local y `Retry-After` solo ante espera calculable, 503 seguro para pausa, timeout o salida inválida, y continuidad de GET manual. Dep. T020.
- [x] T024 [P] [US2] Probar cuota y circuito compartidos en `tecnologia/backend/test/integration/asistente-ia/cuotas-y-circuito.spec.ts`. Ejecutar casos con sesiones concurrentes de la misma cuenta y cuentas distintas, última reserva válida, reinicio, resultado incierto, HTTP 429 y respuesta tardía tras una generación nueva. Detener un intento después de reservar y antes del despacho, activar la pausa mediante el 429 de otro intento y comprobar, al reanudar el primero, cero nuevos envíos y ninguna reutilización de la clave. Verificar cero envíos que excedan topes o se inicien durante la pausa. Dep. T012.
- [x] T025 [P] [US2] Probar el plazo desde la interfaz en `tecnologia/frontend/test/e2e/asistente-ia/degradacion.spec.ts`. Simular espera, error, límite, modo deshabilitado y respuesta fuera de orden. Medir desde el gesto hasta el aviso y alternativa operable, con cero pérdida de filtros, paginación ni resultados manuales. Dep. T021.

### Implementación prevista

- [x] T026 [US2] Implementar pausa, concesión de recuperación y cierres en `tecnologia/backend/src/modulos/catalogo/infraestructura/persistencia/circuito-asistencia-007.ts`. Serializar la activación de la pausa y el inicio del despacho con la fila de demostración e invalidar reservas pendientes de la generación anterior. Liberar el bloqueo antes de esperar la respuesta. Cubrir tres fallos técnicos consecutivos o el primer 429, mínimo de 60 s o espera válida mayor y un único intento de recuperación por solicitud explícita elegible. Comprobar que respuestas de generaciones anteriores no acortan la pausa y que restaurar una copia no repone cuotas. Dep. T010, T024.
- [x] T027 [US2] Aplicar plazos backend y cancelación en `tecnologia/backend/src/modulos/catalogo/aplicacion/plazos-interpretacion-007.ts` y `tecnologia/backend/src/modulos/catalogo/aplicacion/interpretar-busqueda.ts`. Verificar presupuesto backend de diseño de hasta 7 s, espera externa de hasta 5 s dentro del plazo restante, cero conexiones retenidas durante la llamada, cero despachos expirados y cero reintentos automáticos. Dep. T018, T023, T026.
- [x] T028 [US2] Implementar el aviso de degradación y el plazo desde el gesto en `tecnologia/frontend/src/features/prestadores-catalogo/presentacion/AsistenteBusqueda.tsx`. Verificar filtros operables durante la espera y alternativa accesible en 8 s como máximo. Descartar respuesta tardía y preservar selección, búsqueda y paginación manual. Dep. T021, T025, T027.
- [x] T029 [US2] Preparar la inyección reproducible de demoras, respuestas inválidas, fallo de almacenamiento y pérdidas de respuesta en `tecnologia/backend/test/soporte/asistente-ia/control-proveedor.ts`. Entregar reloj, transporte y contador controlables para la validación de T030. Dep. T024, T027.
- [x] T030 [US2] Ejecutar la validación independiente de US2 y PR08 con los fallos de T029 y conservar mediciones en `tecnologia/.local/evidencia/007/us2-pr08.md`. Comprobar CA-IA-09 a CA-IA-12, conservación de la reserva ante resultado incierto, 5 s externos y ≤8 s medidos desde el gesto en la interfaz hasta el aviso con búsqueda manual utilizable. Dep. T023, T024, T025, T026, T028, T029.

## Fase 5 — US3 · Usar la asistencia con privacidad y accesibilidad (P1)

**Objetivo.** Impedir el envío no apto, aislar credenciales y salida del adaptador, y completar el recorrido con accesibilidad en las resoluciones del proyecto.

**Prueba independiente.** Enviar centinelas ficticios desde la interfaz y directamente al backend, comprobar cero tráfico externo ante rechazo, y completar corrección y confirmación con teclado y lector de pantalla.

### Pruebas

- [x] T031 [P] [US3] Cubrir seguridad de extremo a extremo en `tecnologia/backend/test/integration/asistente-ia/privacidad-y-salida.spec.ts`. Probar CA-IA-13, CA-IA-14 y CA-IA-16 a CA-IA-18, con entradas claras, dudosas y corregidas, respuestas malformadas y datos de oferta inventados. Registrar PR04/EQ-04 con la matriz de los cinco actores para `POST /api/v1/busquedas/interpretacion` y `POST /api/v1/busquedas/confirmacion` y continuidad de los GET públicos. Verificar cero llamadas o consultas asistidas en rechazos, ninguna acción de salida y ausencia de credenciales, identidad o cuerpos en diagnósticos. Dep. T020.
- [x] T032 [P] [US3] Preparar CA-IA-15 en `tecnologia/frontend/test/e2e/asistente-ia/accesibilidad.spec.ts` y la guía de observación en `specs/007-asistente-ia/quickstart.md`. Cubrir las nueve combinaciones de navegador y ancho, foco, etiquetas, anuncio de mensajes, teclado, confirmación y ausencia de desborde. Incluir lector de pantalla y el recorrido CA-IA-13 desde navegador: aviso antes del envío, bloqueo de un dato ficticio dudoso con cero llamadas al intérprete, corrección y nuevo intento explícito, con filtros manuales disponibles. Dep. T021.
- [x] T033 [P] [US3] Escribir PR05 y CA-IA-19 en `tecnologia/backend/test/integration/asistente-ia/sustitucion-adaptador.spec.ts`. Inyectar dos intérpretes de prueba mediante composición y contrastar contrato y comportamiento de búsqueda y contratación para demostrar independencia de entidades y casos de uso. Dep. T006, T020. *Cerrada 2026-12-08:* búsqueda 12/12 (`sustitucion-adaptador.spec.ts`) y contratación de la 004 con ambos adaptadores 1/1 (`contratacion-por-adaptador.spec.ts`, T040 fase A). Evidencia: `tecnologia/.local/evidencia/007/regresion-001-006.md`.

### Implementación prevista

- [x] T034 [US3] Incorporar métricas seguras en `tecnologia/backend/src/modulos/catalogo/infraestructura/metricas-asistencia-007.ts`. Agregar intentos, bloqueos, resultado, duración y estimación sin cuenta, sesión, huellas, claves ni texto. Mantener la identidad restringida al control duradero de cuotas. Dep. T027, T031.
- [x] T035 [US3] Aplicar accesibilidad y guía de corrección en `tecnologia/frontend/src/features/prestadores-catalogo/presentacion/AsistenteBusqueda.tsx` y `tecnologia/frontend/src/composicion/estilos.css`. Mostrar qué tipos de datos retirar sin repetir sus valores. Comprobar recorrido sin solapamientos, foco visible, estado anunciado y acceso a filtros manuales. Dep. T028, T032.
- [x] T036 [US3] Proteger evidencias y trazas de prueba en `tecnologia/frontend/test/soporte/asistente-ia/reportes-seguros.ts` y `tecnologia/frontend/playwright.007.config.ts`. Verificar que el reporte omite sentinelas de credencial, texto original y cuerpos, incluso en casos fallidos. Dep. T031, T032, T034.
- [x] T037 [US3] Validar US3 y guardar resultados de PR05 y de accesibilidad en `tecnologia/.local/evidencia/007/us3-pr05.md`. Verificar independencia del adaptador, datos ficticios, éxito de las pruebas de acceso y privacidad y evidencia de teclado y lector de pantalla. Dep. T031, T032, T033, T034, T035, T036. *Cerrada 2026-12-08 por excepción formal EXC-007-01* (aceptada por escrito por el PO): parte automatizada aprobada, T033 aprobada y observación humana favorable con NVDA + Chrome. **No se realizaron** las seis observaciones de la guía (NVDA + Firefox, NVDA + Chrome y Narrador + Edge a 360 y 1366 px) ni el desglose P1–P9; riesgo residual y mitigación antes de T054 en `specs/007-asistente-ia/evidencia/excepcion-t037.md`.

## Fase 6 — Regresión, CI y preparación de D-705

- [x] T038 [P] Configurar la verificación simulada de 007 en `.github/workflows/asistente-ia.yml`. Ejecutar las suites aplicables sin credenciales de Gemini y con egress al proveedor bloqueado. Exigir 100 % en privacidad, validación del catálogo, confirmación explícita y continuidad de búsqueda manual. Dep. T022, T030, T037. *Estado 2026-12-08:* flujo `.github/workflows/asistente-ia.yml`, `verificar-ci-007.mjs` y `bloquear-proveedor-ci.sh` configurados; verificador validado en local (4 controles al 100 %, caso negativo detectado). Falta la primera ejecución en GitHub (requiere push del PO). Evidencia: `tecnologia/.local/evidencia/007/t038-ci-simulada.md`.
  - 2026-12-11, revisión previa al push, en una copia limpia que reproduce el commit (`HEAD` más los 122 archivos de la 007, sin los cambios locales de la 001 y sin `.local`):
    - lint, `typecheck` y `build` del backend y el frontend sin errores;
    - unidad 007: 201 pasan y 7 se omiten (leen evidencia local);
    - arquitectura 11/11, unidad del frontend 54/54, contrato 74/74 e integración 104/104.
    - **No aprobadas:** en la unidad completa de 001–007, 1 003 pasan y **2 fallan** en `test/unit/fundacion.spec.ts` (001) con «Falta configuración: PUBLIC_ORIGIN.», porque la copia local no tiene esa variable.
      - Ni la prueba ni `configuracion.ts` cambian con la 007, y el flujo `asistente-ia.yml` no ejecuta esa suite.
      - Quedan **sin verificar** hasta ejecutarlas con la configuración de la 001.
    - No se repitieron el navegador 007, la regresión T033 ni `verificar-ci-007.mjs`: los cubre la primera ejecución en GitHub.
  - *Cerrada 2026-12-11* con la ejecución [48875060811](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/48875060811) de GitHub Actions (push del PO, commit `265ae6c`, 2026-12-11, 9 min 49 s): **éxito**, con los 4 trabajos y todos sus pasos en `success`. Verificado por la API pública de GitHub:
    - `calidad`: lint, `typecheck` y `build`; unidad y arquitectura 007; unidad del frontend.
    - `validar-007`: contrato, integración y navegador en 9 proyectos, con PostgreSQL desechable.
    - `regresion-t033`: contratación de la 004 con los dos adaptadores; sin bases residuales.
    - `controles-sc707`: `verificar-ci-007.mjs` terminó con éxito. Por construcción, eso exige:
      - ninguna prueba fallida en ningún informe;
      - en cada uno de los 4 controles, todos sus archivos presentes, con pruebas aprobadas y sin fallidas ni omitidas;
      - en navegador, ejecución en los 9 proyectos.
    - El paso de bloqueo del proveedor terminó con éxito en los 3 trabajos con pruebas: no había credenciales en el entorno y los hosts del proveedor resultaron inalcanzables.
    - **Artefactos** (conservados en GitHub hasta el 2027-03-11):
      - `asistente-ia-007-calidad-…` (sha256:63ce4534…);
      - `asistente-ia-007-validacion-…` (sha256:d05de326…);
      - `asistente-ia-007-t033-…` (sha256:ec8847d7…).
      - Su descarga exige autenticación, así que los **recuentos exactos por suite no se han leído**; el veredicto se apoya en el éxito del verificador. Se recomienda descargarlos a `.local` antes de esa fecha.
    - `fundacion.spec.ts` (001) sigue **sin verificar**: no forma parte de este flujo.
    - Detalle en `tecnologia/.local/evidencia/007/t038-ci-simulada.md`.
  - *Segunda ejecución, 2026-12-12:* commit `2cfedd2` (push del PO; 30 archivos de la 007 y ninguno de la 001). GitHub Actions [49050106584](https://github.com/Roki-7/plataforma-servicios-construccion-ayacucho/actions/runs/49050106584), n.º 2, 9 min 47 s: **success**.
    - Los 4 trabajos sin pasos fallidos. El bloqueo del proveedor, en verde en los 3 trabajos con pruebas.
    - 3 artefactos (sha256 `fccaf6f9…`, `445b97e1…` y `fc730882…`), conservados hasta el 2027-03-13.
    - Verificado con la API pública. Detalle en `evidencia/evaluacion-d705.md` §6.7.
    - Comprobación del mismo día: las 63 tareas cerradas citan evidencia, y sus 158 referencias a archivos existen.
- [x] T039 [P] Verificar composición y arquitectura en `tecnologia/backend/test/contract/asistente-ia/composicion-contratos.spec.ts` y `tecnologia/backend/test/architecture/asistente-ia.spec.ts`. Comparar los seis contratos byte a byte con sus espejos, validar inventarios 17/40/58/65/71/74/76, ausencia de colisiones y dependencias permitidas de los puertos. Dep. T020, T033. *Cerrada 2026-12-08:* composición 16/16 y arquitectura 11/11; dependencia T033 aprobada. Evidencia: `tecnologia/.local/evidencia/007/t039-composicion-arquitectura.md`.
- [x] T040 [P] Ejecutar regresiones dirigidas de 001–006 en el entorno descartable y conservar evidencia en `tecnologia/.local/evidencia/007/regresion-001-006.md`. Comprobar 001 sesión y perfiles, 002 búsqueda y visibilidad, 003 elegibilidad, 004 unicidad y aceptación, 005 finalización atómica y 006 avisos desacoplados. Verificar composición 006 con la asistencia ausente y 007 degradada. Dep. T022, T030, T037. *Cerrada 2026-12-08:* fases A, B y C autorizadas y aprobadas (001 64 + 121, 002 34, 003 PASS por suite, 004 63, 005 26, 006 55, 007 composición 6/6, T033 1/1); evidencia 001–006 idéntica; incidencias de entorno y limitaciones registradas. Evidencia: `tecnologia/.local/evidencia/007/regresion-001-006.md`.
- [x] T041 [P] Preparar y revisar el corpus versionado en `tecnologia/backend/test/soporte/asistente-ia/corpus-d705.json`. Fijar 30 casos ficticios de construcción, reparación y mantenimiento en lenguaje cotidiano de Ayacucho. Documentar 20 claros y 10 ambiguos, incompletos, con varios trabajos o sin clasificación, resultados esperados y la referencia compatible con el catálogo vigente. Conservar expectativas sin cambios retroactivos. Dep. T015, T022.
- [x] T042 Actualizar la trazabilidad aditiva de la 007 en `docs/trazabilidad.md` y las referencias de verificación en `specs/007-asistente-ia/quickstart.md`. Vincular HU06, RF11, ADR-007/008, EQ-05/EQ-08, PR05/PR08 y los resultados reales de cada verificación. Vincular CA-IA-18 con PR04/EQ-04 y la evidencia T031 de los dos POST. Las decisiones y pruebas pendientes de 001–006 conservan su estado. Dep. T038, T039, T040. *Estado 2026-12-08:* redactada en `docs/trazabilidad.md` (apartado 007) y `quickstart.md` §5 con resultados reales; queda abierta hasta registrar el resultado de CI de T038.
  - *Cerrada 2026-12-11:* resultado de la 48875060811 registrado en `docs/trazabilidad.md` (fila y apartado de la 007) y en `quickstart.md` §5. Las decisiones y pruebas pendientes de 001–006 no cambian.
- [x] T043 Verificar el cierre de la entrega simulada en `tecnologia/.local/evidencia/007/cierre-simulado.md`. Revisar CA-IA-01 a CA-IA-19, SC-701 a SC-706 y los cuatro controles automatizados obligatorios de SC-707. Conservar D-705 con Gemini pendiente de autorización y ejecución real. Dep. T038, T039, T040, T041, T042. *Estado 2026-12-08:* verificación hecha en `tecnologia/.local/evidencia/007/cierre-simulado.md`: CA-IA-01–19 y SC-701–706 aprobados en local (CA-IA-15 por EXC-007-01) y controles de SC-707 al 100 % en local; cierre no declarado hasta la primera ejecución de CI (T038). D-705 con Gemini pendiente.
  - *Cerrada 2026-12-11:* **entrega simulada cerrada** en `cierre-simulado.md`.
    - T038 (CI en GitHub, ejecución 48875060811), T039, T040, T041 y T042 están cerradas, y los 4 controles de SC-707 pasan al 100 % en CI.
    - Se mantienen:
      - CA-IA-15 acreditado solo por la excepción EXC-007-01, con la observación humana completa pendiente antes de T054;
      - D-705 con Gemini pendiente de T051–T053.

## Fase 7 — Comprobaciones previas a la integración de Gemini

Estas comprobaciones preparan el dictamen del modo real. La parte documental puede avanzar sin el adaptador. Si falta evidencia específica del proyecto o de la cota, la integración real queda pendiente y la entrega simulada sigue siendo verificable.

- [x] T044 [P] Verificar en el proyecto correcto de Google AI Studio las cuotas activas en `specs/007-asistente-ia/evidencia/preintegracion/cuotas.md`. Registrar fecha, modelo, revisión, nivel de facturación informado y RPM/TPM/RPD efectivos, y aplicar los topes más restrictivos con D-704. La suscripción estudiantil no acredita cuota adicional y se conserva la facturación desactivada. Dep. T001. *Estado 2026-12-10:* la documentación pública está registrada en `evidencia/preintegracion/cuotas.md`. Google no publica RPM, TPM ni RPD gratuitos para el modelo: se consultan por proyecto en AI Studio. Una cuenta Workspace cuenta como servicio de pago. Queda pendiente la consulta del PO en su proyecto.
  - **Cerrada 2026-12-10:** el PO verificó en AI Studio `Default Gemini Project`: nivel gratuito, sin facturación, `gemini-3.5-flash-lite` disponible con 15 RPM, 250 000 TPM y 500 RPD. Registrado en `cuotas.md` con el análisis de compatibilidad. Tope global nuevo de 10/min (`minutoGlobal`); integración `cuotas-y-circuito` 24/24; 2 mutaciones detectadas.
  - 2026-12-10 (anterior): modelo cambiado a `gemini-3.5-flash-lite`. Tampoco para él se publican cuotas gratuitas. El PO debe registrar RPM, TPM y RPD y comprobar que el modelo aparece en su proyecto (`cuotas.md`). No es verificable desde este entorno: no hay sesión ni clave del proyecto.
- [x] T045 [P] Verificar la revisión de Interactions API y el identificador oficial candidato en `specs/007-asistente-ia/evidencia/preintegracion/revision-api.md`. Confirmar disponibilidad de la revisión estable en el proyecto, compatibilidad de esquema, una llamada síncrona, `store:false`, `background:false`, razonamiento mínimo y límite combinado de 256 tokens de salida. Registrar incompatibilidades y vigencia del modelo. Dep. T001. *Estado 2026-12-10, parcial:* `evidencia/preintegracion/revision-api.md`.
  - Ruta estable `POST /v1/interactions` y campos verificados.
  - `max_output_tokens` incluye el razonamiento; `thinking_level:minimal` es el mínimo.
  - El modelo es estable, con retiro más temprano el 2027-05-07 (sustituto `gemini-3.5-flash-lite`).
  - Falta confirmar la disponibilidad en el proyecto y la cabecera `Api-Revision`.
  - 2026-12-11, contraste C1: `v1/interactions` respondió **HTTP 400**, sin diagnóstico registrado y con la causa no determinable (`modelo-y-calibracion.md` §9.1). Quedan 4 de las 5 interacciones autorizadas. La herramienta ya registra el error saneado (T063).
  - 2026-12-11: `countTokens` (`v1beta`, con `Api-Revision: 2026-05-20`) respondió para `gemini-3.5-flash-lite` con la clave del proyecto (T061), lo que confirma el modelo en el proyecto. **Sigue abierta:** falta `v1/interactions`, la lista cerrada (`enum`) en `v1` y la necesidad de `Api-Revision` en `v1`. Requiere las interacciones autorizadas.
  - 2026-12-10: revisión documental repetida para `gemini-3.5-flash-lite`: estable, sin fecha de retiro, listado en `v1/interactions`, salida estructurada admitida, pensamiento `minimal`. El uso de `enum` en `v1` se confirma con la primera interacción autorizada.
  - *Cerrada 2026-12-11* con el diagnóstico C1 (`contraste-2026-12-11T16-55-54-455Z.json`): HTTP 200 `completed` en `v1` sin `Api-Revision`.
    - Aceptados: `enum` de 85 valores, `store:false`, `background:false` y `thinking_level:minimal`, con 0 tokens de razonamiento y 64 de salida (≤ 256).
    - Incompatibilidad probable registrada: `minItems`/`maxItems` producían el 400.
    - No se observó el truncamiento por agotamiento de los 256 tokens. Lo cubren el contrato simulado y el descarte local.
    - Detalle en `revision-api.md`.
- [x] T046 [P] Verificar el diseño de protección de la clave en `specs/007-asistente-ia/evidencia/preintegracion/custodia-clave.md`. Comprobar que la futura credencial restringida solo se inyecta al servidor, viaja por `x-goog-api-key` al host HTTPS fijo, rechaza redirecciones y queda fuera de web, Git, logs, CI e informes. Registrar controles sin copiar valores ni habilitar facturación. Dep. T001. *Cerrada 2026-12-10:* `evidencia/preintegracion/custodia-clave.md`.
  - Pruebas de custodia y fugas en `gemini-interactions.spec.ts`; la mutación `clave-en-error` se detecta (16 fallos).
  - Ninguna referencia en el frontend; `.gitignore` cubre `.env*` y `.local`; CI rechaza credenciales.
  - Ninguna clave real creada.
- [x] T047 Demostrar la cota local de 2 048 tokens totales (enmienda D-704a; antes, 1 024) antes del envío en `specs/007-asistente-ia/evidencia/preintegracion/cota-tokens.md`. Incluir texto, instrucciones, esquema con la lista cerrada y sobrecarga de la revisión elegida con un contador local compatible o una cota conservadora documentada. Verificar variantes Unicode y límites con entradas sintéticas. No usar `countTokens` ni otra llamada por solicitud. Si queda incertidumbre, registrar el bloqueo del modo real. Dep. T045, T055. *Estado 2026-12-10:*
  - Cota por partes en `cota-tokens-gemini-007.ts`: base, envoltura, etiquetas y texto. La calibración se liga a una huella y al modelo. Unidad 16/16.
  - Sin calibrar caben solo las 14 categorías (cota de 1 939 con el texto del corpus). El catálogo completo da una cota de 5 978 > 2 048.
  - Sigue abierta hasta T045 y el lote de calibración autorizado (`evidencia/preintegracion/decision-i4.md` §5).
  - Fase 1 (`countTokens`) hecha (T061): propuesta provisional, cota de 1 538 para los casos D-705.
  - Sigue abierta: `countTokens` no cuenta el esquema y la acreditación exige contrastar con `usage.total_input_tokens` en ≤ 5 interacciones, que **no están autorizadas**.
  - 2026-12-11, C1: `total_input_tokens` = 136, frente a una cota de 1 538, con el catálogo completo. El uso informado excluye el esquema (M04 = 135). La cota se mantiene contando el esquema y D-704a no cambia.
  - **Sigue abierta:** faltan C3 (entrada máxima, cota 1 941) y C2 (categorías). Quedan 3 interacciones, no autorizadas. `modelo-y-calibracion.md` §9.4 y §10.
  - 2026-12-11: modo `contraste-c3-c2` preparado (T065).
  - *Cerrada 2026-12-11*, después de que el PO ejecutara C3 y C2 con autorización (`contraste-2026-12-11T21-21-13-216Z.json`).
    - La cota supera el uso real en las 3 interacciones completadas: C1 1 538 frente a 136, C3 1 941 frente a 226 y C2 584 frente a 136.
    - C2 − C1 = 0: el uso informado excluye el esquema, y la cota lo sigue contando.
    - `cotaAcreditada` es `true` para el catálogo vigente (prueba local).
    - Riesgo residual: no consta si el esquema se factura. La calibración se carga en el adaptador solo con T051.
    - Detalle en `cota-tokens.md` y en `modelo-y-calibracion.md` §9.6.
- [x] T048 [P] Revisar condiciones de uso y tratamiento del nivel gratuito en `specs/007-asistente-ia/evidencia/preintegracion/condiciones-gemini.md`. Verificar finalidad, regiones, audiencia elegible, tratamiento de entrada y salida y alcance de `store:false`. Acreditar que solo se considerará un corpus sintético apto durante D-705 y dejar separada la decisión de retención y uso con personas reales. Dep. T001. *Cerrada 2026-12-10 (revisión documental, no asesoría legal):* `evidencia/preintegracion/condiciones-gemini.md`.
  - Perú admitido. Audiencia de 18 años o más. Finalidad profesional o comercial.
  - El nivel gratuito usa los datos para mejorar productos y admite revisión humana: solo es apto para el corpus sintético.
  - `store:false` no anula esas condiciones. Las decisiones sobre usuarios reales pasan a T054.
- [ ] T049 Emitir el dictamen previo de integración en `specs/007-asistente-ia/evidencia/preintegracion/dictamen.md`. Verificar el cierre demostrable de cuotas, revisión, clave, tokens y condiciones. Registrar cualquier impedimento y mantener deshabilitado Gemini mientras una comprobación o la autorización correspondiente siga pendiente. Dep. T044, T045, T046, T047, T048. *Estado 2026-12-10:* dictamen provisional **NO HABILITABLE** en `evidencia/preintegracion/dictamen.md`, con los impedimentos I-1 a I-6.
  - **Cierre académico (D-706, 2026-12-12): DIFERIDA para uso real, no completada.** Dictamen general emitido como NO HABILITABLE y dictamen limitado aprobado y agotado. El dictamen de cierre académico está en `evidencia/cierre-academico.md` §6. **Diferido:** el dictamen favorable para personas reales.
  - I-4 **resuelto el 2026-12-10**: el PO aprobó la opción A (lista cerrada, enmienda D-704a), implementada en T055–T058.
  - Será definitivo cuando cierren T044, T045 y T047. Los criterios de cierre están en `evidencia/preintegracion/decision-i4.md` §5.
  - 2026-12-11: T044, T045, T046, T047 y T048 cerradas; I-1, I-2, I-3, I-4 e I-6 resueltos.
  - **Sigue abierta:** falta resolver I-5 (condiciones de uso y audiencia, T054). El dictamen sigue en **NO HABILITABLE** y no se emite como favorable de forma automática.
  - *2026-12-12 · dictamen limitado:* propuesta separada para la evaluación académica D-705 en `evidencia/preintegracion/dictamen-evaluacion-academica.md`.
    - Veredicto técnico propuesto: **habilitable solo para la evaluación**, con 60 envíos, cuentas ficticias, entorno local aislado y nivel gratuito sin facturación.
    - Condiciones: autorización expresa con la huella de la evaluación y constancia del PO sobre D3 para este ámbito.
    - **Pendiente de firma del PO.** El dictamen general sigue en **NO HABILITABLE** para usuarios reales.
  - *2026-12-12 · dictamen limitado aprobado por el PO*, solo para la evaluación técnica con datos ficticios.
    - Autoriza como máximo 60 interacciones acumuladas (T052–T053), con la segunda ejecución después de revisar la primera.
    - Finalidad declarada por el PO en `privacidad-uso-real.md` §5, sin valor de confirmación jurídica.
    - **T049 sigue abierta** para el dictamen general, que continúa en **NO HABILITABLE**.

## Fase 8 — Adaptador, evaluación D-705 y revisión previa a usuarios reales

La integración del adaptador y la evaluación real quedan como trabajo futuro sujeto a autorización. Estas tareas no implican despliegue ni activación para usuarios reales.

- [x] T050 [P] Preparar pruebas del adaptador REST con transporte simulado en `tecnologia/backend/test/contract/asistente-ia/gemini-interactions.spec.ts`. Verificar host fijo y cabecera, un solo POST, rechazo de redirecciones, límite de salida y tratamiento de 429, timeout o resultado incompleto sin reintentar ni exponer contenido. Dep. T045, T046. *Cerrada 2026-12-10:*
  - 28/28 sin red ni clave real. Las 6 mutaciones del adaptador se detectan. Con la lista cerrada de I-4 (T057), 30/30.
  - Evidencia: `tecnologia/.local/evidencia/007/t044-t054-preintegracion-20261210.md`.
  - La ruta `v1` y los campos proceden de la comprobación documental de T045. Si la confirmación en el proyecto cambia algún campo, estas pruebas se actualizan.
- [ ] T051 Tras autorizar la integración y con el dictamen favorable, implementar el adaptador en `tecnologia/backend/src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.ts` y conectarlo desde `tecnologia/backend/src/composicion/aplicacion-007.ts`. Pasar el contrato simulado y PR05, comprobar cotas antes de cada despacho y conservar el modo real deshabilitado hasta autorizar las llamadas. Dep. T043, T049, T050. *Estado 2026-12-10:*
  - **Cierre académico (D-706, 2026-12-12): DIFERIDA para uso real, no completada.** La integración del adaptador real está verificada solo en la composición aislada (`evaluacion-aislada-007.ts`; D-705 aceptada). **Diferido:** conectarla desde `aplicacion-007.ts` para el público. `configurarAsistencia007('gemini')` sigue rechazado.
  - Adaptador preparado en `gemini-interactions-007.ts`: pasa el contrato simulado y la arquitectura.
  - **No está conectado** a `aplicacion-007.ts` ni seleccionable: `configurarAsistencia007('gemini')` sigue lanzando un error.
  - Faltan el dictamen favorable y la autorización de integración.
  - *2026-12-12 · integración limitada al entorno aislado de evaluación, preparada sin llamadas reales:* `src/composicion/evaluacion-aislada-007.ts`.
    - Compone el caso de uso real `InterpretarBusqueda` con `GeminiInteractions007`, el catálogo de referencia en memoria y una admisión en memoria: 10/min en ventana deslizante, reserva D-704a y cupo.
    - Exige `WASIMAKI_ESPECIFICACION=007`, y rechaza `NODE_ENV=production` y los marcadores de Azure, identidad administrada y CI.
    - Exige una cota acreditada para el catálogo completo. Solo admite cuentas `cuenta-ficticia-d705-*`.
    - **No conectada a la aplicación:** ni `main`, `app.module`, `aplicacion-007`, `oferta-007` ni `configurarAsistencia007` la importan, y `configurarAsistencia007('gemini')` sigue lanzando un error. Lo comprueba `evaluacion-d705-aislada.spec.ts`.
    - Azure no se modifica. **Sigue abierta:** la conexión desde `aplicacion-007.ts` para personas reales exige el dictamen general favorable y una autorización aparte.
- [x] T052 Solo con autorización expresa de llamadas reales y sin activar facturación automáticamente, ejecutar dos veces D-705 fuera de CI con el corpus fijo y la misma configuración. Registrar resultados por caso e intento, versiones y consumo D-704 en `specs/007-asistente-ia/evidencia/evaluacion-d705.md`. Dep. T041, T049, T051.
  - *2026-12-12 · preparada y verificada con simuladores. **No ejecutada: las 60 llamadas no están autorizadas.***
    - Núcleo `scripts/evaluacion-d705-007.ts` y orden `scripts/evaluar-d705-007.ts`, con los modos `plan`, `simular`, `ejecutar-1`, `ejecutar-2` y `aceptacion`.
    - Dos ejecuciones × 30 = 60 envíos, misma huella (`cbd22582…afc3`). Pausa ≥ 6,1 s y ≤ 10/min.
    - Autorización `AUTORIZO_EVALUACION_D705_007=<huella>` **siempre obligatoria**. Cada ejecución una sola vez, marca previa, cupo de 60 con cierre seguro y bloqueo de simultaneidad.
    - Detención ante un 4xx, uso mayor que la cota, un caso sin envío o 3 fallos seguidos.
    - Evidencia sin clave, descripciones ni datos personales.
    - Unidad `evaluacion-d705-aislada` **18/18**, con `fetch` bloqueado; **4/4 mutaciones** detectadas.
    - Regresión: unidad 007 242/242, arquitectura 15/15, contrato `gemini-interactions` 33/33 y `composicion-contratos` 16/16. `tsc` y `eslint` sin errores.
    - Contrato e integración con base de datos **no ejecutados**: Docker estaba apagado. No les afecta, porque la aplicación no cambió.
    - Orden simulada, 4 escenarios: `oraculo` aceptada, `limite-18` aceptada, `bajo-umbral` no aceptada y `saturacion` detenida en D705-12. **0 de 60 envíos reales consumidos.**
    - Detalle y procedimiento en `evidencia/evaluacion-d705.md`.
  - *2026-12-12 · autorizada por el PO:* 60 interacciones como máximo, con la segunda ejecución solo después de revisar la primera.
    - Verificación previa con un PostgreSQL desechable: contrato 007 74/74 e integración 007 114/114 (sin `contratacion-por-adaptador`). Dos incidencias de entorno resueltas al repetir (`timeout expired` con Docker en frío y 0xC0000409).
    - Huellas de 001–006 sin cambios. Cupo 0 de 60.
    - **Ejecución 1 pendiente de lanzar por el PO.**
  - *2026-12-12 · ejecución 1 completada por el PO* (`d705-e1-2026-12-13T01-39-07-233Z.json`).
    - Resultado: **claras 20/20 y tratamientos 9/10, umbrales cumplidos**; 30/30 envíos con HTTP 200 `completed`.
    - Consumo: entrada ≤ 136 frente a cotas ≥ 1 473; máximo 9 envíos por minuto; latencia máxima 3,7 s; coste real US$0.
    - Recálculo independiente sin discrepancias; evidencia sin descripciones ni claves.
    - Único fallo: **D705-23** (ambigua). Gemini añadió la categoría principal «Techos, coberturas e impermeabilización», que no figura entre las pertinentes. Las expectativas no se cambian.
    - Cupo: 30 de 60; huella y código sin cambios.
    - **Ejecución 2 pendiente. T052 sigue abierta.**
  - *Cerrada 2026-12-12:* ejecución 2 completada por el PO (`d705-e2-2026-12-13T01-52-36-643Z.json`).
    - Resultado: **claras 19/20 y tratamientos 9/10, umbrales cumplidos**; 30/30 envíos con HTTP 200 `completed`. Máximo 9 por minuto, latencia máxima 3,9 s y coste real US$0.
    - Recálculo independiente sin discrepancias; evidencia sin descripciones ni claves.
    - Fallos:
      - D705-01: las mismas dos subcategorías sanitarias, en orden inverso;
      - D705-21: añadió la genérica «Reparaciones y mantenimiento general», que no es pertinente.
    - Observación O-2 registrada en `evaluacion-d705.md` §6.5. Expectativas sin cambios.
    - Las dos ejecuciones tienen la misma huella `cbd22582…afc3`, y el código no cambió entre ellas.
    - **60 de 60 envíos usados.** La herramienta rechaza repetir cualquiera de las dos ejecuciones y cualquier configuración nueva («cupo agotado»).
- [x] T053 Evaluar la aceptación del candidato en `specs/007-asistente-ia/evidencia/evaluacion-d705.md`. Exigir por separado 18/20 claros y 9/10 tratamientos en cada ejecución y 100 % de las cuatro familias de pruebas simuladas. Si falla un umbral, conservar la evidencia y repetir con las expectativas fijadas después de corregir la causa y obtener la autorización aplicable. Dep. T038, T043, T052.
  - *2026-12-12 · criterio implementado y probado* (`evaluarAceptacionD705`). Exige:
    - exactamente las ejecuciones 1 y 2, reales, completas, con la misma huella, el mismo modelo y el corpus aprobado;
    - ≥ 18/20 y ≥ 9/10 en **cada** ejecución, sin compensación entre ellas;
    - ≤ 10 envíos por minuto;
    - las 4 familias simuladas al 100 % (T038).
  - **Pendiente de T052.**
  - *Cerrada 2026-12-12:* **ACEPTADA**, sin motivos en contra (`aceptacion-2026-12-13T01-58-18-907Z.json`).
    - Ejecución 1: 20/20 y 9/10. Ejecución 2: 19/20 y 9/10. Cada una cumple los umbrales por separado.
    - Misma configuración, mismo modelo y corpus aprobado. Las 4 familias simuladas al 100 % (T038).
    - **Ámbito:** aceptación de Gemini para la evaluación académica con datos ficticios. **No habilita a personas reales:** siguen pendientes T049 (dictamen general), T054, T067, T068 y C7.
- [ ] T054 [P] Revisar privacidad y someter a aprobación el plazo de retención de metadatos antes de atender usuarios reales en `specs/007-asistente-ia/evidencia/privacidad-uso-real.md`. Documentar condiciones, finalidad, región, audiencia elegible y política de ciclo de vida para contadores y resultados idempotentes, preservando el presupuesto acumulado y los registros sin información personal. La decisión y la activación quedan pendientes hasta su aprobación. Dep. T043, T048. *Estado 2026-12-10:* propuesta en `evidencia/privacidad-uso-real.md`, **sin aprobar**.
  - **Cierre académico (D-706, 2026-12-12): DIFERIDA para uso real, no completada.** D1, D2 (requisito) y D4 aprobadas; D4 y D-703 implementadas; C4, C5 y C6 cumplidas. **Diferidos:** D3, C1, C2 (T067), C7, los 90 días en Azure y la fecha de borrado de la demostración.
  - Condiciones C1–C7: nivel de pago o aceptación expresa, mayoría de edad, finalidad, región, D-703, D-705 y CI, y las 6 observaciones de EXC-007-01.
  - Inventario de datos conservados y ciclo de vida propuesto (48 h, 24 h, demostración y 90 días).
  - *Decisiones del PO del 2026-12-11:*
    - **D1 aprobada:** nivel gratuito solo para desarrollo y evaluación, con el corpus ficticio y pruebas autorizadas; sin facturación ni uso público.
    - **D2 aprobada como requisito de diseño:** control de mayoría de edad pendiente (T067).
    - **D3 pendiente de confirmación:** finalidad, términos y dudas en §5.
    - **D4 aprobada:** huella y resultado 24 h, vínculo con la cuenta 48 h, contadores hasta `eliminar_en` y métricas 90 días.
  - *D4 implementada y verificada (2026-12-11), con datos ficticios y sin Gemini:*
    - migración `RetencionAsistencia1797000000003`, `RetencionAsistencia007` y `iniciarRetencion007` (cada 900 s en `oferta-007`);
    - la admisión responde «vencida» a una clave cuya huella se retiró;
    - unidad `retencion` 6/6 e integración `retencion` 9/9; 2/2 mutaciones detectadas.
    - Regresión 007: unidad 224/224, contrato 74/74, integración 114/114 sin `contratacion-por-adaptador`, que necesita la infraestructura de la 003 (PostgreSQL 54331) y se cubre en la CI; arquitectura 15/15. `tsc` y `eslint` sin errores. Huellas de 001–006 sin cambios.
  - **Sigue abierta.** Faltan:
    - D3;
    - C1 y C2 para uso real (T067);
    - la fecha de eliminación de la demostración real (180 días por omisión, a confirmar);
    - los 90 días en el colector de registros, sin tocar Azure;
    - la supresión al eliminar cuentas (T068);
    - C6 (T052–T053) y C7.

## Fase 9 — Decisión I-4: lista cerrada de clasificaciones (opción A)

El PO aprobó esta fase el 2026-12-10, con controles de tamaño y consumo. No incluye llamadas reales ni búsqueda por voz, y no modifica 001–006. Evidencia: `specs/007-asistente-ia/evidencia/preintegracion/decision-i4.md`.

- [x] T055 Medir el catálogo y la solicitud, y enmendar formalmente D-704 (D-704a) en `spec.md`, `plan.md` y `research.md`. Entrada de 2 048 tokens y reserva de 896 000 nanodólares por intento. Los límites de solicitudes, tiempos y presupuesto no cambian. Dep. T047, T049. *Cerrada 2026-12-10:* `decision-i4.md` §1–§2.
- [x] T056 Seleccionar el vocabulario en Aplicación (`aplicacion/vocabulario-asistido-007.ts`, `interpretar-busqueda.ts`, `puertos/asistencia-ia.ts`).
  - Envía la lista completa o, si no cabe, la progresiva por categorías.
  - Lee el catálogo vigente antes de admitir; si no cabe ninguna lista, responde 503 o 422 sin consumo.
  - Filtra la respuesta contra la lista enviada y la resuelve a identificadores oficiales.
  - Sin resultado válido, responde `SIN_CLASIFICACION` o `ACLARACION_NECESARIA`, que llevan a la búsqueda manual.
  - Dep. T055. *Cerrada 2026-12-10:* `test/unit/asistente-ia/vocabulario-cerrado.spec.ts` 16/16.
- [x] T057 Adaptar el adaptador y la cota (`gemini-interactions-007.ts`, `cota-tokens-gemini-007.ts`).
  - `enum` dinámico con los nombres oficiales y etiquetas «Nombre (Padre)» para los homónimos.
  - Sin lista, no hay envío.
  - Rechaza un uso real mayor que 2 048.
  - Cota por partes con calibración ligada a una huella.
  - Sin conectar a la composición.
  - Dep. T050, T055. *Cerrada 2026-12-10:* contrato 30/30, unidad de cota 15/15 y 6/6 mutaciones detectadas.
- [x] T058 Verificar con simuladores y PostgreSQL aislado en `test/integration/asistente-ia/vocabulario-cerrado.spec.ts`.
  - Lista igual al catálogo vigente, catálogo cambiante, homónimo, inactiva descartada, ambigüedad, error y concurrencia (6 → 3 envíos).
  - Corte económico en el intento 2 232 y privacidad sin consumo.
  - Actualizar a D-704a las suites de 007 que fijaban 640 000 o 1 024.
  - Dep. T056, T057. *Cerrada 2026-12-10:* 9/9. El resto de integración de 007 pasa (admisión 9, arranque 6, catálogo 15, cuotas 22, privacidad 29, sustitución 12), igual que arquitectura 11/11, `tsc` y `eslint`.

## Fase 10 — Modelo `gemini-3.5-flash-lite` y calibración de tokens

Decisión del PO del 2026-12-10: modelo `gemini-3.5-flash-lite` y fase 1 de calibración (hasta 90 `countTokens` con datos ficticios y sin cargos). Las interacciones reales no están autorizadas. Evidencia: `specs/007-asistente-ia/evidencia/preintegracion/modelo-y-calibracion.md`.

- [x] T059 Cambiar el modelo admitido a `gemini-3.5-flash-lite` y revisar D-704a con sus precios oficiales (US$0,30/M de entrada y US$2,50/M de salida, pensamiento incluido).
  - Reserva de 1 254 400 nanodólares por intento. Corte de US$2 en el intento 1 594.
  - Ligar la calibración al modelo.
  - Actualizar spec, plan, research, `cuotas.md`, `revision-api.md`, `decision-i4.md` y `dictamen.md` (I-6 resuelto).
  - Dep. T055, T057. *Cerrada 2026-12-10:* unidad 141/141; contrato 71/71; integración 102/102 (admisión 9, arranque 6, catálogo 15, cuotas 22, privacidad 29, sustitución 12, vocabulario 9, con el corte en 1 594); arquitectura 48/48; `tsc` y `eslint` sin errores; 2 mutaciones detectadas (calibración de otro modelo, admitir el 3.1).
- [x] T060 Preparar la herramienta de calibración `tecnologia/backend/scripts/calibrar-tokens-007.ts` (núcleo `scripts/calibracion-tokens-007.ts`).
  - Tope duro de 90 solicitudes; host fijo `v1beta/models/gemini-3.5-flash-lite:countTokens`; clave solo por variable de entorno y cabecera; sin redirecciones ni reintentos.
  - Registra solo `totalTokens`.
  - Mide el esquema por separado (M04 frente a M05), sin presuponer que `countTokens` lo cuente.
  - Propuesta provisional ligada a la huella y al modelo.
  - Dep. T059. *Cerrada 2026-12-10:* `test/unit/asistente-ia/calibracion-tokens.spec.ts` 11/11 sin red; 2 mutaciones detectadas (tope 91, copia del cuerpo de error); plan sin red de 90 solicitudes en `tecnologia/.local/evidencia/007/calibracion-tokens/`.
- [x] T061 Ejecutar la fase 1 de calibración (`calibrar-tokens-007.ts ejecutar`) con la clave restringida del proyecto, tras confirmar en AI Studio que no hay facturación vinculada. Registrar los resultados y la propuesta provisional en `evidencia/preintegracion/modelo-y-calibracion.md`. Dep. T044 (proyecto sin facturación y modelo disponible), T060. *Cerrada 2026-12-11* con la primera ejecución del PO (2026-12-10): `ejecucion-2026-12-10T22-50-31-542Z.json`, 90/90 mediciones válidas sin errores, y `propuesta-2026-12-10T22-50-31-542Z.json`.
  - Tokens: instrucciones 116, esqueleto 110, lista 941, Σ etiquetas 939 (de 5 a 22); solicitud sin esquema 135 y con esquema 135, es decir, `countTokens` no cuenta el esquema.
  - Propuesta provisional conservada y **no activada** en el adaptador: base 319, margen 2, cota de 1 473–1 538 en los casos D-705.
  - **Desviación registrada.** Hubo una segunda ejecución no autorizada (`ejecucion-2026-12-10T23-01-24-424Z.json`) de 73 solicitudes con 72 resultados, detenida en E070 por `transporte`, un fallo de conexión sin respuesta HTTP y sin causa exacta registrable. En total, 163 solicitudes y 162 resultados: 73 por encima del máximo autorizado de 90. Coste US$0 y solo datos ficticios. Sus 72 valores coinciden con la primera. Detalle en `modelo-y-calibracion.md` §7.
- [x] T062 Impedir que la calibración se repita con la misma configuración sin una autorización nueva y explícita, y que se ejecute dos veces a la vez (decisión del PO del 2026-12-11), en `tecnologia/backend/scripts/proteccion-calibracion-007.ts`.
  - Huella de configuración: modelo, ruta, revisión, tope, ritmo y plan.
  - Negativa antes de leer la clave. Se reconocen también las ejecuciones anteriores a la protección.
  - Repetir exige `AUTORIZO_REPETIR_CALIBRACION_007=<huella>`.
  - Bloqueo exclusivo `ejecucion-en-curso.lock`. Una evidencia ilegible bloquea.
  - Dep. T061. *Cerrada 2026-12-11:* `test/unit/asistente-ia/proteccion-calibracion.spec.ts` 26/26; unidad 007 168/168; contrato del adaptador 30/30; arquitectura 48/48; `tsc` y `eslint` sin errores; 4/4 mutaciones detectadas; la herramienta real, sin clave ni red, se negó a repetir y nombró la ejecución del 2026-12-10.

- [x] T063 Diagnosticar el HTTP 400 de C1 sin nuevas llamadas y preparar la continuación con las 4 interacciones restantes, en `tecnologia/backend/scripts/contraste-interacciones-007.ts`.
  - Comparar el cuerpo con la referencia de `v1`: ninguna incompatibilidad demostrable.
  - Registrar el error del proveedor saneado: código, estado, motivos y mensaje recortado, sin la clave.
  - Cupo total de 5 entre ejecuciones. Continuar exige `AUTORIZO_CONTINUAR_CONTRASTE_007=<huella>`.
  - Validar la clave antes de la marca de inicio.
  - Dep. T062. *Cerrada 2026-12-11:* `contraste-interacciones.spec.ts` 20/20; unidad 007 188/188; contrato 30/30; `tsc` y `eslint` sin errores. La causa del 400 queda **sin determinar** hasta la siguiente interacción autorizada.

- [x] T064 Retirar `minItems`/`maxItems` del esquema enviado a Gemini y preparar **una sola** interacción diagnóstica con C1 (autorización del PO del 2026-12-11), en `gemini-interactions-007.ts`, `scripts/contraste-interacciones-007.ts` y `scripts/proteccion-calibracion-007.ts`.
  - Esquema sin `minItems`/`maxItems`. El backend sigue imponiendo de 1 a 3 sugerencias.
  - Calibración de T061 derivada de forma demostrable (`calibracionVigente007`), provisional.
  - `calibracionPrevia007` mantiene el bloqueo de T062 aunque cambie la huella.
  - Modo `diagnostico-c1`: una interacción como máximo, cupo acumulado de 5, huella propia.
  - Dep. T063. *Preparada 2026-12-11:* unidad 197/197, contrato 74/74, integración 104/104, arquitectura 48/48, `tsc` y `eslint` sin errores. *Cerrada 2026-12-11:* el diagnóstico C1 respondió HTTP 200 `completed` (`contraste-2026-12-11T16-55-54-455Z.json`). Resultado y análisis en `modelo-y-calibracion.md` §9.4. Cupo: 2 de 5 consumidas.

- [x] T065 Preparar el modo `contraste-c3-c2` (autorización del PO del 2026-12-11, sin llamadas reales), en `tecnologia/backend/scripts/contraste-interacciones-007.ts` y `contrastar-interacciones-007.ts`.
  - Casos: C3, entrada máxima con cota de 1 941; después C2, 14 categorías con cota de 584, comparado con C1 (136).
  - Gasta 2 como máximo y conserva 1 de reserva del cupo acumulado de 5.
  - Huella propia. Sin repeticiones, simultaneidad ni reintentos.
  - Se detiene ante cualquier error: un fallo en C3 impide C2.
  - Cada salida se valida con el contrato, el catálogo de referencia y la lista enviada.
  - Dep. T047, T064. *Preparada 2026-12-11:* contraste 42/42, unidad 212/212, contrato 74/74, arquitectura 48/48, 2/2 mutaciones detectadas, `tsc` y `eslint` sin errores. *Cerrada 2026-12-11:* el PO ejecutó el modo con autorización (`contraste-2026-12-11T21-21-13-216Z.json`).
    - C3: 200 `completed`, entrada de 226 frente a una cota de 1 941, 3/3 sugerencias válidas.
    - C2: 200 `completed`, entrada de 136 frente a una cota de 584, 1/1 válida.
    - Cupo: 4 de 5 consumidas; queda 1 de reserva.
    - Pruebas con la evidencia real: contraste 43/43. La herramienta se niega a repetir y a tocar la reserva.
- [x] T066 Decidir el tratamiento de una **categoría** propuesta con `filtro: "especialidad"` (observación O-1 de C2, `modelo-y-calibracion.md` §9.6) antes de T052.
  - Con `especialidad`, la búsqueda exige esa clasificación exacta en el perfil del prestador. Con `categoria`, incluye sus subcategorías.
  - Opciones: (a) normalizarla a `categoria`; (b) rechazarla; (c) mantenerla y medirla en D-705.
  - **Decisión del PO del 2026-12-11: opción (a).** FR-704 de `spec.md` y la «Propuesta revisable» de `data-model.md` actualizados.
  - **Implementación:** `filtroAplicable007` en `resolver-clasificaciones-asistidas.ts`.
    - Solo cambia el filtro cuando la clasificación **resuelta contra el catálogo vigente** es principal (`categoriaPadreId === null`).
    - Una subcategoría conserva el filtro sugerido. Identificador, nombre y padre salen del catálogo sin cambios.
    - La deduplicación por `filtro:clasificacionId` se aplica después de normalizar. Lo inexistente, ambiguo o inactivo se sigue descartando.
    - La confirmación explícita y la búsqueda manual no cambian: la confirmación revalida el criterio y llama a la consulta de la 002.
  - **Pruebas actualizadas:** `interpretacion.spec.ts` (unidad, 5 casos nuevos), contrato `interpretacion` e integración `catalogo-y-confirmacion`.
    - Nuevo caso simulado `especialidadSubcategoria` (Albañilería, hija de Construcción), que mantiene la cobertura de `especialidad` y su equivalencia con la búsqueda manual en servicios y prestadores.
    - Las expectativas de Electricidad y Plomería (categorías principales) pasan de `especialidad` a `categoria`.
  - **Verificada 2026-12-11** con simuladores y PostgreSQL desechable, sin llamadas a Gemini:
    - unidad 007: 9 archivos, 218/218 (`interpretacion` 51/51, `corpus-d705` 17/17, `contraste-interacciones` 43/43);
    - contrato 007: 74/74;
    - integración 007: 104/104 + 1 caso nuevo = 105/105, sin `contratacion-por-adaptador`, que no se ve afectada;
    - arquitectura (`asistente-ia`, `dependencias`, `prestadores-catalogo`): 15/15; frontend 007: 54/54;
    - `tsc` y `eslint` sin errores.
  - **D-705:** la puntuación compara nombres, no filtros, así que el corpus no cambia (17/17).
  - **001–006:** ningún archivo modificado. Huellas de evidencia: 5 359 de 5 362 iguales; las 3 distintas son las del incidente del 2026-12-08 (`incidentes-evidencia.md`), sin cambios hoy.
  - **Evidencia real de C2:** el JSON del 2026-12-11 conserva lo recibido de Gemini. Si se repitiera, la validación de la herramienta, que usa el mismo resolutor, ya mostraría `categoria`.
  - Dep. T065.

## Fase 11 — Requisitos de T054 para personas reales (decisiones del PO del 2026-12-11)

- [ ] T067 Diseñar el control de acceso al asistente que impida usar Gemini a personas menores de edad (D2), sin modificar la 001 sin autorización. Documentar que una declaración de mayoría de edad no es, por sí sola, una verificación efectiva, y proponer al PO el mecanismo de cumplimiento. Durante la evaluación solo se usan cuentas ficticias. Dep. T054. **Abierta.**
  - **Cierre académico (D-706, 2026-12-12): DIFERIDA para uso real, no completada.** Solo **diseño** (`evidencia/control-mayoria-edad.md`). **No implementado** para personas reales. La restricción a cuentas ficticias existe únicamente en la evaluación aislada.
  - *2026-12-12 · diseño propuesto* en `evidencia/control-mayoria-edad.md`.
    - Verificado: la 001 no guarda edad, documento ni declaración, y no tiene rol de administrador.
    - Distingue la declaración (no impide el acceso) de la verificación (fuente independiente, con método, fecha y responsable).
    - Recomendación:
      - **opción A** (sin Gemini para el público) durante la evaluación;
      - **opción C** para un eventual piloto real: verificación documental manual con registro mínimo propio de la 007 (`catalogo_asistencia_elegibilidad`, sin fecha de nacimiento, número ni imagen), puerto `ElegibilidadAsistencia007` con cierre seguro (403 `ASISTENCIA_REQUIERE_VERIFICACION_EDAD`) y la 001 sin modificar.
    - Ya implementado para la evaluación: la admisión aislada rechaza cualquier cuenta no ficticia (mutación M3 detectada).
  - **Sigue abierta** hasta que el PO elija el mecanismo. No hay código para personas reales.
- [ ] T068 Conectar `RetencionAsistencia007.suprimirCuenta` con la eliminación de cuentas cuando la 001 la ofrezca o el PO autorice el cambio. La operación ya existe y está probada en la integración `retencion` (punto 6). Mientras tanto, el plazo de 48 h es el límite. Dep. T054. **Abierta.**
  - **Cierre académico (D-706, 2026-12-12): DIFERIDA para uso real, no completada.** `suprimirCuenta` implementada y probada. **Diferido:** conectarla a la eliminación de cuentas, que depende de un cambio en la 001 no autorizado. Mientras tanto rige el límite de 48 h.

## Fase 12 — Cierre académico (D-706)

Decisión del PO del 2026-12-12: cerrar la 007 con alcance académico. Las funcionalidades con simuladores y la integración con Gemini están verificadas en un entorno aislado, y D-705 está aceptada. La atención a personas reales queda diferida. Evidencia: `specs/007-asistente-ia/evidencia/cierre-academico.md`.

- **Estado:** 63 tareas cerradas con evidencia (158 referencias comprobadas). 5 **diferidas para uso real**: T049, T051, T054, T067 y T068. Ninguna de ellas se marca como completada.
- **Accesibilidad:** las seis observaciones de EXC-007-01 no son obligatorias para el cierre académico, porque la excepción cubre la demostración. **No se realizaron** y son requisito previo de cualquier uso real (C7). El procedimiento está en `cierre-academico.md` §5.
- **Reapertura:** cualquier paso hacia personas reales reabre las 5 tareas en el orden de `cierre-academico.md` §7, con autorizaciones nuevas.

## Dependencias y orden de ejecución

| Tramo | Dependencia efectiva | Resultado |
| --- | --- | --- |
| Preparación y fundamentos | T001 → T002/T003 → T004–T011 → T012 | Base aislada, autorización, privacidad, puertos y admisión listos para pruebas. |
| US1 | T012 → T013–T021 → T022 | Propuesta y confirmación con simulador, catálogo vigente y consulta oficial. |
| US2 | T023 y T025 usan el flujo de US1. T024 parte del repositorio de fundamentos. T026–T030 integran el circuito y la UI. | Fallos, cuotas y tiempos probados sin proveedor externo. |
| US3 | Las pruebas T031–T033 se preparan conforme estén disponibles los puntos de US1. T034–T037 integran la degradación de US2 y completan seguridad y accesibilidad. | Barreras verificadas, sustitución del adaptador y recorrido accesible. |
| Entrega simulada | T038–T042 → T043. T044–T048 se pueden documentar en paralelo con las historias donde lo permitan sus dependencias. | Regresión y CI simuladas con corpus fijo. |
| Decisión I-4 | T055 → T056 + T057 → T058. Además, T055 → T047. | Lista cerrada y D-704a verificadas con simuladores, sin llamadas reales. |
| Modelo y calibración | T059 → T060 → T061 (requiere T044) → T062. T061 → T047 (requiere además ≤ 5 interacciones autorizadas). | Modelo y coste corregidos; fase 1 de calibración hecha y protegida contra repeticiones. |
| Integración y evaluación real | T044–T048 + T058 → T049. T043 + T049 + T050 → T051. T041 + T049 + T051 → T052 → T053. | Integración y aceptación condicionadas a evidencia y autorizaciones. |
| Uso con personas reales | T053 y T054, más autorización operativa posterior. | Umbrales de producto, condiciones de uso y retención definidos antes de habilitar. |

### Oportunidades de trabajo en paralelo

- **US1.** T013 y T014 comprueban operaciones independientes, mientras T015 y T016 cubren catálogo e interfaz en archivos separados. T018 y T019 se conectan después en T020.
- **US2.** T023, T024 y T025 ejercitan contrato, coordinación PostgreSQL y recuperación de interfaz por separado. T028 necesita los plazos de T027.
- **US3.** T031, T032 y T033 cubren seguridad, accesibilidad y sustitución con evidencias independientes. T035 conserva el mismo panel que usa US2, por lo que sigue a T028.
- **Verificaciones transversales.** T044, T045, T046 y T048 producen evidencias distintas. T047 usa la revisión confirmada en T045. T054 puede avanzar mientras se prepara la evaluación autorizada.

## Estrategia de entrega

El primer incremento verificable es US1 con simulador, después de los fundamentos. La demo funcional de la 007 requiere además las barreras de US2 y US3, la regresión y las simulaciones de CI. La aceptación de Gemini y el uso con personas reales son hitos separados. Esta secuencia es interna a la 007. El alcance y el cierre del MVP histórico permanecen como referencia.

## Riesgos y pendientes verificables

| Riesgo | Tareas y criterio |
| --- | --- |
| Cuota observada cambia o la revisión deja de admitir el candidato | T044, T045 y T049 registran evidencia del proyecto y bloquean el modo real ante incompatibilidad. |
| Coste acumulado, envíos duplicados o pausa omitida en concurrencia | T005, T010 y T024–T030 verifican admisión transaccional, corte y circuito compartidos. |
| El contador local subestima el contexto facturable | T047 acredita la solicitud completa sin llamadas adicionales. Una estimación sin evidencia mantiene el bloqueo. |
| Exposición de claves, datos personales o condiciones de tratamiento sin revisar | T031, T034, T036, T046, T048 y T054 separan protección técnica de autorización y retención para usuarios reales. |
| Regresión de contratos, visibilidad o flujo transaccional previo | T001, T020, T039 y T040 exigen las 76 operaciones con los seis contratos previos preservados. |
| Modelo por debajo de los umbrales | T041, T052 y T053 fijan expectativas, preservan evidencia y distinguen validación simulada de aceptación real. |

## Fase 13 · INC-007-05 · equivalencia de la confirmación

- [x] T069 Reproducir la discrepancia con un oráculo de identificadores independiente para las 71 subcategorías, 56 servicios y ambos filtros sugeridos. RF09, CA-BUS-01/02.
- [x] T070 Normalizar al confirmar según el nivel activo y el tipo de resultado en la misma transacción. CA-IA-01/05/06/07/10, FR-706.
- [x] T071 Verificar en PostgreSQL y navegador, registrar regresión, trazabilidad y reversión sin despliegue.

[Resultado local, pruebas, riesgos y reversión de INC-007-05](evidencia/INC-007-05-equivalencia.md).
