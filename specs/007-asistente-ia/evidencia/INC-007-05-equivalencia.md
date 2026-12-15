# INC-007-05 · Servicios ajenos y prestadores omitidos en la búsqueda asistida

**14 de diciembre de 2026 · corrección local verificada sobre `55f5fc0` · despliegue pendiente.**

## Reproducción y causa

Al confirmar Instalaciones eléctricas interiores con `especialidad`, la consulta de Servicios incluía los paneles solares del mismo profesional. En sentido inverso, una subcategoría propuesta como `categoria` excluía en Prestadores a especialistas sin servicio publicado en ella.

La pantalla manual traduce la selección según la pestaña. La confirmación reenviaba el filtro del intérprete como predicado de búsqueda. La prueba previa construía el GET manual copiando el filtro sugerido, lo cual ocultaba la diferencia. Los dos servicios de P15 conservan sus clasificaciones originales.

## Resolución y controles

[ConfirmarBusquedaAsistida](../../../tecnologia/backend/src/modulos/catalogo/aplicacion/confirmar-busqueda-asistida.ts) valida la entrada y el identificador antes de resolver el filtro. Bajo bloqueo compartido, [CatalogoVigentePostgres](../../../tecnologia/backend/src/modulos/catalogo/infraestructura/persistencia/catalogo-vigente-007.ts) recupera el nivel efectivo con una lectura por ID desde el contexto transaccional. Se preservan autorización, vigencia del padre, rechazo 409, orden, página, distrito y disponibilidad. La consulta conserva exactamente un criterio de clasificación.

La raíz sigue la semántica de categoría de 002. Para una hija, Servicios compara la clasificación del servicio y Prestadores la especialidad del perfil. [La interfaz](../../../tecnologia/frontend/src/features/prestadores-catalogo/presentacion/BuscarOferta.tsx) conserva la propuesta original al cambiar de pestaña. Se mantienen el contrato HTTP, las dos consultas públicas, el almacenamiento y la integración del intérprete. La validación vigente de la 007 comprueba formato, acceso y vigencia. No se introdujo una vinculación criptográfica de la solicitud con una interpretación previa.

## Evidencia y trazabilidad

| Requisito | Prueba | Resultado |
|---|---|---|
| RF09, CA-BUS-01 y FR-706 | [Matriz de API](../../../tecnologia/backend/test/integration/asistente-ia/equivalencia-rf09.spec.ts) · T069/T070 | 85 clasificaciones × 2 pestañas. Cada caso compara el GET y las dos confirmaciones con los IDs ordenados y totales esperados. |
| CA-BUS-02 y CA-IA-07 | Misma matriz y recorrido de ausencia de oferta | Las 16 subcategorías sin servicios siguen vacías en Servicios y mantienen profesionales en Prestadores. |
| CA-IA-01/05/06 | [Catálogo y confirmación](../../../tecnologia/backend/test/integration/asistente-ia/catalogo-y-confirmacion.spec.ts) | Selección válida, ambigüedad, inactividad propia o heredada y concurrencia verificadas. |
| CA-IA-01/04/10 | [Confirmación](../../../tecnologia/frontend/test/e2e/asistente-ia/confirmacion.spec.ts) y [degradación](../../../tecnologia/frontend/test/e2e/asistente-ia/degradacion.spec.ts) · T071 | Chromium 360 y 1366 px. Cambio de pestaña, disponibilidad falsa, zona, limpieza, navegación y alternativa manual sin nueva interpretación. |

[Datos de regresión](../../../tecnologia/backend/test/soporte/asistente-ia/oferta-rf09.json) extraídos del conjunto ficticio con 14 raíces y 71 hijas activas, 28 perfiles públicos representados por códigos, 88 declaraciones y 56 publicaciones. Solo se conservan claves, jerarquía y nombres del catálogo, códigos, distritos, disponibilidad, especialidades, títulos y clasificación de servicios. Se asignan UUID propios de prueba. El nombre del perfil es su código para fijar el orden. La prueba de confirmación alterna las dos formas de criterio sin invocar al proveedor. El recorrido de navegador usa intérprete simulado y una base local desechable.

| Indicador acumulado en las 71 subcategorías sin otros filtros | Antes | Después |
|---|---:|---:|
| Servicios al recibir `especialidad` | 176 | 56 |
| Coincidencias adicionales incorrectas | 120 | 0 |
| Prestadores al recibir `categoria` | 56 | 88 |
| Omisiones de prestadores | 32 | 0 |
| Pruebas fallidas en la matriz completa de 173 casos | 127 | 0 |

Las coincidencias cuentan pares de subcategoría y resultado. Un profesional puede figurar en varias subcategorías. La matriz incluye también las raíces y los casos de orden, páginas y filtros combinados. Se comprobaron ambas formas de criterio contra la pertenencia de cada publicación y las declaraciones de cada perfil. La comparación individual de páginas detecta duplicados, faltantes y diferencias de orden.

| Caso solicitado | Servicios | Prestadores |
|---|---:|---:|
| Instalaciones eléctricas interiores | 1 | 1 |
| Energía solar | 1 | 1 |
| Pararrayos | 0 | 1 |
| Redes eléctricas de distribución | 0 | 1 |
| Muros de ladrillo | 1 | 2 |
| Pisos de madera, laminados y vinílicos | 0 | 2 |

## Verificación local y límites

- Backend 007 con 267 pruebas unitarias, 292 de integración (incluye la matriz y T033), 74 de contrato y 11 de arquitectura aprobadas.
- Búsqueda pública de 002 con 9 de integración y 12 de contrato aprobadas. La ejecución final de contrato se hizo por separado después de una interrupción del proceso Node en Windows.
- Frontend de 002 y 007 con 170 pruebas Vitest aprobadas. Playwright ejecutó 30 casos de confirmación y degradación en las dos anchuras. Tipado, lint y compilación de ambos proyectos correctos.
- El primer intento de integración completa carecía del entorno local 003. T033 y el resto pasaron al repetir con la configuración local dedicada. Las 7 pruebas unitarias condicionadas a archivos históricos se ejecutaron con copias idénticas. Se conservaron los informes previos.
- Artefactos privados bajo `tecnologia/.local/evidencia/007/equivalencia/`. Comparación en `comparacion-71.csv`, JUnit anterior en `rojo/`, final en `integracion-completa/` y navegador en `pwRF09.xml`. Capturas complementarias de P15 en `p15/` obtenidas con propuesta simulada en el navegador y confirmación real contra PostgreSQL local. La pantalla móvil se validó con viewport de Chromium. Quedan fuera de esta evidencia el dispositivo físico, la latencia del proveedor real y el despliegue público.

[Reproducción local](../quickstart.md#regresión-local-de-búsqueda--inc-007-05).

## Despliegue propuesto y reversión

1. Tras autorización, construir y verificar la imagen de backend desde la revisión aprobada. Registrar los digest anterior y nuevo. Verificar salud, respaldo vigente y configuración efectiva, sin mostrar secretos.
2. Conservar la imagen y el contenedor anteriores. Mantener red, sesiones, claves existentes, volúmenes, montaje de calibración de solo lectura, límites y fila de control. Evitar ejecutar migraciones, semillas o inicialización de la demostración.
3. Validar la imagen candidata antes del cambio de tráfico. Usar una sesión autorizada y criterios existentes para comparar la confirmación con los GET manuales en ambas pestañas, sin invocar interpretación. Comprobar IDs, totales, clasificaciones inactivas, filtros y contador.
4. Ante discrepancias, errores o pérdida de sesión, volver a dirigir el tráfico al backend anterior y revisar la salud. La reversión del código no requiere restaurar datos. Los clientes externos que dependieran del uso literal del filtro en la confirmación deben verificar la nueva semántica.
