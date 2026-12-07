# Product Backlog y plan de entrega

## 1. Product Backlog

El backlog se ordena por prioridad MoSCoW y por dependencias entre módulos. Cada grupo de historias se convierte en una funcionalidad de Spec Kit.

| Funcionalidad | Historias | Requisitos | Prioridad | Módulos |
|---|---|---|---|---|
| 001 Usuarios y acceso | HU01, HU02 | RF01–RF05 | Debe (MVP) | Usuarios y acceso |
| 002 Prestadores y catálogo | HU03, HU04, HU05, HU25 | RF06, RF08–RF10, RF39 | Debe (MVP) | Prestadores, Catálogo y búsqueda |
| 003 Solicitudes y cotizaciones | HU07, HU08, HU10, HU11 | RF12–RF14, RF17–RF19 | Debe (MVP) | Solicitudes y visitas, Cotizaciones |
| 004 Contratación | HU12, HU13, HU16 (estado) | RF20–RF22, RF26 | Debe (MVP) | Contrataciones y acuerdos |
| 005 Finalización y conformidad | HU18, HU19 | RF30–RF32 | Debe (MVP) | Seguimiento (cierre y conformidad); los avances y pagos son de la 010 |
| 006 Notificaciones | HU22 | RF35 | Debe (MVP) | Notificaciones |
| 007 Asistente de IA | HU06 | RF11 | Debería | Catálogo y búsqueda |
| 008 Contacto y visitas | HU09 | RF15, RF16 | Debería | Solicitudes y visitas |
| 009 Acuerdos y documentos | HU14, HU15 | RF23–RF25 | Debería / Podría | Contrataciones y acuerdos |
| 010 Avances y pagos registrados | HU16, HU17 | RF27–RF29 | Debería | Seguimiento y pagos registrados |
| 011 Cancelación, calificación e historial | HU20, HU21, HU23 | RF33, RF34, RF36 | Debería | Contrataciones, Calificaciones |
| 012 Verificación y administración | HU24, HU26, HU27, HU28 | RF07, RF37, RF38, RF40–RF45 | Debería / Podría | Prestadores, Administración e incidencias |

Las funcionalidades 001 a 006 cubren los **24 requisitos del MVP**.

**Dependencias que afectan a la 002.** El filtro de búsqueda por calificación (RF09) y la identificación de prestadores sin valoraciones reales dependen de **011** (RF34); la verificación de prestadores (RF07) y el alcance completo de RF45 dependen de **012**. La 002 los difiere con avisos explícitos y no los promete. La 002 depende de 001 (identidad); 003 consumirá la elegibilidad de servicios que expone la API interna de Catálogo.

**Estado de la 002 (fusionada en `main`; cerrada administrativamente por excepción).** Completadas HU03, HU04, HU05 y HU25. El PR #3 (funcionalidad, merge commit `84d637e`) y el PR #4 (cierre de T094, merge commit `354de88`) están fusionados en `main`. CI aprobadas sobre el commit revisado `a0fd655` (002 n.º 27, 001 n.º 17) y tras la fusión (002 n.º 28, 001 n.º 18). T080, T093 y T094 se cerraron **por excepción documentada y aceptada por el Product Owner**; no es una aprobación técnica completa: PR07 queda «EJECUTADA parcial» y SC-04 «no demostrado» (parte manual en celular físico sin ejecutar), y EQ-01 y EQ-03 (k6) y Playwright de 002 se ejecutaron solo en local. Detalle en `specs/002-prestadores-y-catalogo/implementation-status.md` («T094 · Revisión independiente y cierre por excepción»).

## 2. Plan de sprints

| Sprint | Objetivo | Entregable | Estado |
|---|---|---|---|
| 1 | Análisis del sistema | Contexto, actores, HU, RF, atributos, restricciones, drivers, ADR y escenarios | Terminado |
| 2 | Diseño arquitectónico | Estilo, enfoque, componentes, diseño interno, modelo C4 y diagramas | Terminado |
| 3 | Base de SDD y acceso | Constitución y funcionalidad 001 | Terminado: 001 fusionada en `main` (su cierre llegó con el PR n.º 2) |
| 4 | Oferta y demanda | Funcionalidades 002 y 003 | 002 fusionada (PR n.º 3, 4 y 5). 003 fusionada (PR n.º 6): RF13 y RF18 siguen **parciales** (E1 y E2) según su especificación; PR06 y PR07 manuales sin ejecutar (excepciones aprobadas el 2 de diciembre de 2026); sin datos reales hasta aceptar OP-307 |
| 5 | Contratación | Funcionalidades 004 y 006 (integridad y avisos) | 004 fusionada (PR n.º 7); T071 sigue abierta y D-01 es un diferimiento funcional. 006 fusionada (PR n.º 9); PR15 verificada localmente y T067 cerrada por D-609 y D-610. [Acta de cierre de T067](../../specs/006-notificaciones/evidencia/cierre-t067.md). |
| 6 | Cierre del MVP | Funcionalidad 005, pruebas de calidad y exposición | 005 fusionada (PR n.º 8). T053 y T055 esperan la firma y la revisión del quickstart o aceptación expresa de su equivalencia. El PR n.º 10 (`e71832e`) integró el ciclo descrito en §2.1. La publicación sigue pendiente de D1–D11. |

### 2.1 Ciclo de cierre y validación del MVP (001–006)

Autorizado por el Product Owner el 3 de diciembre de 2026, **sin funcionalidades nuevas** (no se inicia la 007 ni la 011). Estado de cada actividad, solo con evidencia:

| Actividad | Estado | Evidencia |
|---|---|---|
| T054 · E2E con SMTP caído (PR15 en navegador) | **Evidencia obtenida** en Chromium a 1366 px; sin ejecutar en los otros 8 proyectos (prueba opt-in `E2E_CORREO_CONTENEDOR`, no corre en la CI) | `frontend/test/e2e/notificaciones/smtp-caido.spec.ts`; ver `specs/006-notificaciones/implementation-status.md` |
| T057 · Respaldo y restauración con avisos (006) | **Evidencia obtenida** (1 prueba, PostgreSQL real, base descartable) | `backend/test/integration/notificaciones/respaldo-restauracion-006.spec.ts` |
| T055 · Regresión de la 001 a la 005 con la composición nueva | **Completada con evidencia (4 dic. 2026).** CI en GitHub sobre `6995ca1`: 001 n.º 29 (con Playwright de 9 proyectos), 002 n.º 41, 003 n.º 26, 004 n.º 11, 005 n.º 9, 006 n.º 5, todas verdes. Local: 001 contrato 126/126 e integración 129/129; 002 contrato 76/76 e integración 165/165; Playwright 003–006 en `chromium-360` verde; **Playwright 002 en Chromium 360/768/1366: 92 pasadas + 1 repetida tras un 503 de saturación del pool**. Playwright de 002–006 solo corre en local | `specs/006-notificaciones/tasks.md` (T055), registros en `tecnologia/.local/` (ignorados por Git) |
| Intermitencia de `seguridad-navegador` (Firefox y WebKit) | **Causa medida:** al abrir el enlace la aplicación se recarga completa desde Vite sin empaquetar (113 peticiones; el formulario aparece a los 2,4–4,2 s y una vez a los 12 s, frente a 5 s de espera). Espera de 30 s solo en esa aserción; **15 de 15** repeticiones en `firefox-768`, `webkit-360` y `webkit-1366` | `frontend/test/e2e/usuarios-acceso/seguridad-navegador.spec.ts` |
| Saturación de PostgreSQL | Pool y espera **configurables** (`DB_POOL_MAX`, `DB_CONNECT_TIMEOUT_MS`) con los mismos valores por defecto; 12 pruebas unitarias | `backend/src/compartido/infraestructura/postgres/data-source.ts`, `docs/05-gestion/10-requisitos-previos-al-despliegue.md` §2 |
| T067 · Evidencia final de la 006 | **Cerrada por excepción.** 37 bases conservadas (D-609) y recuento R1 aceptado con reservas (D-610). R2 carece de línea base histórica. | [Inventario](12-inventario-bases-temporales-t067.md) · [Matriz R1](13-matriz-recuento-r1-t067.md) |
| Requisitos previos al despliegue público | Azure y `wasimaki-ayacucho.com` son el destino indicado. Región, servicios, DNS, ensayos y autorización siguen pendientes. | [Requisitos y ruta a Azure](10-requisitos-previos-al-despliegue.md) |
| Cuentas administrativas | **Mecanismo aprobado como propuesta** (permiso RF39, firma Ed25519, separación firmante/ejecutor, auditoría). **No operativo:** las condiciones previas C1–C5 (dos responsables, custodia de la clave, segundo factor, máximo de dos titulares, revisión trimestral) siguen **pendientes de verificar** | `docs/02-arquitectura-software/cuentas-administrativas.md` |
| Validaciones humanas | 002 SC-04 y 003 PR06/PR07 manual pendientes. 003 T116 requiere cerrar su revisión. 004 T071 tiene avance parcial. 005 T053 y T055 pendientes. 006 T050 conserva reservas y T058 requiere revisión y firma. | [Guía de validaciones](09-guia-validaciones-humanas.md) |

Las fechas de cada sprint se ajustan al calendario del curso.

## 3. Líneas de corte

Si el tiempo no alcanza, se recorta en este orden, sin afectar el núcleo del sistema:

1. Se mantienen siempre 001, 003 y 004: sin ellas no hay contratación.
2. Si falta tiempo, 002 se reduce a categorías y búsqueda por filtros.
3. 005 y 006 pueden entregarse con avisos visibles solo dentro de la plataforma.
4. Las funcionalidades 007 a 012 pasan a la evolución futura.

## 4. Qué se informa y qué no

- Se informa como **implementado** solo lo que tiene código, pruebas en verde y está fusionado en `main`.
- Las metas de calidad (EQ) se presentan como **propuestas** hasta que se midan.

---

[Índice del proyecto](../../README.md)
