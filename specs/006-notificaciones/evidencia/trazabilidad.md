# Trazabilidad FR → código → pruebas → evidencia · 006 Notificaciones

Rutas relativas a `tecnologia/backend` (`B`) y `tecnologia/frontend` (`F`). Pruebas: `I` integración, `U` unitaria, `C` contrato, `A` arquitectura, `V` Vitest, `E` Playwright. Resultados reales en `implementation-status.md`.

| FR | Código principal | Pruebas |
|---|---|---|
| FR-601, FR-602 | `B/src/modulos/notificaciones/aplicacion/avisos-servicio.ts` (`listar`), `infraestructura/repositorio-avisos.ts`, `presentacion/avisos.controller.ts` | I `bandeja.spec.ts`; U `avisos-servicio.spec.ts`, `cursor.spec.ts`; C `composicion-contratos.spec.ts`; I `rendimiento.spec.ts` (SC-601) |
| FR-603 | `avisos-servicio.ts` (`resumir`) | I `bandeja.spec.ts`; U `avisos-servicio.spec.ts` (incluye más de 20 candidatos) |
| FR-604, FR-622 | `avisos-servicio.ts` (`marcarLeido`), controlador | I `bandeja.spec.ts` (idempotencia, 404 idéntico, 10 marcados simultáneos, origen) |
| FR-605 | `repositorio-avisos.ts`, disparador `avisos_negocio_proteger` | I `migracion.spec.ts` (leer no cambia la entrega y entregar no cambia la lectura), `bandeja.spec.ts` |
| FR-606 | `dominio/catalogo-avisos.ts` | U `catalogo-avisos.spec.ts`; V `pantallas.test.tsx` (`enlaceInterno`) |
| FR-607, FR-608 | `catalogo-avisos.ts`, `dominio/plantillas-correo.ts` | U `catalogo-avisos.spec.ts`; I `entrega.spec.ts` (Mailpit real); E `notificaciones.spec.ts` (correo sin datos privados) |
| FR-609, FR-613 | `infraestructura/avisos-negocio.ts` (`registrar`, único INSERT) | I `atomicidad.spec.ts`, `pr15.spec.ts`; A `notificaciones.spec.ts` (único punto de escritura) |
| FR-610, FR-611, FR-612 | `infraestructura/worker-avisos-negocio.ts`, `dominio/reglas-entrega.ts`, `smtp.ts` | I `entrega.spec.ts` (reintentos, 8 intentos, suspensión, 2 procesos con 200 avisos, sin conexión retenida, proceso colgado); U `reglas-entrega.spec.ts`, `smtp-opciones.spec.ts`; A (el proceso no usa transacciones) |
| FR-614 | Tablas y procesos separados | I `entrega.spec.ts` (no toca `avisos_pendientes`); 003 `avisos-negocio.spec.ts` (separación E1) |
| FR-615 | Migración `1796000000012` | I `migracion.spec.ts` (históricos `NO_APLICA`), `entrega.spec.ts` |
| FR-616 | Catálogo (prioridad), `composicion/avisos-006.ts` (plazos), worker | I `entrega.spec.ts` (prioridad y `PLAZO_VENCIDO`), `bandeja.spec.ts`; E `notificaciones.spec.ts` (bloque «Requieren tu respuesta») |
| FR-617 | Worker (`SIN_CORREO`) | I `entrega.spec.ts` |
| FR-618 | Plantillas, configuración | I `entrega.spec.ts` (enlace a `/avisos`); U `smtp-opciones.spec.ts` |
| FR-619 | `avisos-servicio.ts` (la vista no expone la entrega) | U `avisos-servicio.spec.ts`; C esquemas con `additionalProperties: false` |
| FR-620 | `F/src/features/notificaciones/**`, `F/src/composicion/App.tsx`, `BarraLateral.tsx` | V `aplicacion-api.test.ts`, `pantallas.test.tsx`; E `notificaciones.spec.ts`, `accesibilidad.spec.ts` (9 proyectos) |
| FR-621 | `specs/006-notificaciones/contracts/openapi.json` y su espejo | C `composicion-contratos.spec.ts` (espejo idéntico, 74 operaciones); I `arranque-completo-006.spec.ts` |
| FR-623 | `infraestructura/migraciones/avisos-entrega.ts` | I `migracion.spec.ts` (restricciones, reversión y su negativa); 003 `migraciones-003.spec.ts`, 004 `migraciones.spec.ts`, 005 `migraciones-reversion.spec.ts` |
| FR-624 | Disparador (sin `DELETE`) | I `migracion.spec.ts` (ningún aviso se elimina) |
| FR-625 | `scripts/reencolar-avisos.ts`, `scripts/estado-avisos.ts` | U `aislamiento-ci.spec.ts` (no imprimen datos personales); ejecución manual de ambos en simulacro |
| FR-626 | Pruebas 003, 004 y 005 ajustadas aditivamente | Regresión completa (ver `implementation-status.md`) y `excepciones.md` |
| FR-627 | `.github/workflows/notificaciones.yml`, `tecnologia/scripts/validar-001-ci.sh` | U `aislamiento-ci.spec.ts` (006) y `seguimiento/aislamiento-ci.spec.ts` |
| FR-628 | `docs/05-gestion/04-pruebas.md`, `docs/trazabilidad.md` | Ver `implementation-status.md` (alcance de PR15) |
| FR-629 | Catálogo cerrado de 13 tipos | U `catalogo-avisos.spec.ts` |
| H1 / EQ-08 (C2) | `worker-avisos-negocio.ts` (sonda y liberación), `reglas-entrega.ts` (`recuperacion`) | I `recuperacion-eq08.spec.ts` (reloj inyectado: primer envío ≤ 300 s, una sonda por intervalo, tope de 3, ventana de 24 h, tanda de 100, 2 procesos); I `pr15.spec.ts` |
