# Pull request de cierre de la 003 (borrador para el Product Owner)

**Estado:** preparado, **no creado**. Lo crea el Product Owner. Las excepciones EXC-003-01 y EXC-003-02 ya están **aprobadas** (2 de diciembre de 2026) en `excepciones.md`.

## Pasos (GitHub, navegador)

1. Publique primero los cambios documentales de cierre (este archivo, `excepciones.md`, `implementation-status.md` §29 y los demás). Confirme que la CI de ese commit pasa.
2. En GitHub: **Pull requests → New pull request**. Base: `main`. Comparar: `003-solicitudes-y-cotizaciones`.
3. Título sugerido: `feat(003): solicitudes y cotizaciones (implementada con excepciones aprobadas)`.
4. Pegue la descripción de abajo. Compruebe que la pestaña **Checks** muestra los cinco trabajos de «003 Solicitudes y cotizaciones» en verde (y las demás CI que se activen por rutas).
5. Revise el cambio contra `spec.md` y la constitución. Las excepciones ya constan aprobadas en `excepciones.md`.
6. Fusione con el método que usó en las funcionalidades 001 y 002 (para mantener el historial uniforme).
7. Anote el número del pull request y de la ejecución de la CI en `implementation-status.md` §29.1 y marque T116 `[x]`.

(Si instala la CLI `gh`: `gh pr create --base main --head 003-solicitudes-y-cotizaciones --title "…" --body-file specs/003-solicitudes-y-cotizaciones/evidencia/descripcion-pull-request.md`. Hoy no está instalada.)

## Descripción

### Qué entrega
Funcionalidad 003 **Solicitudes y cotizaciones** (HU07, HU08, HU10 y HU11; RF12 a RF14 y RF17 a RF19): 18 operaciones REST (58 con 001 y 002), solicitudes dirigidas y publicadas con versiones, fotografías privadas, oportunidades, cotizaciones con versiones, aclaraciones y comparación neutral, registro (no entrega) de avisos, respaldo y restauración coherentes, limpieza física, interfaz web y flujo de CI propio.

### Verificación
- GitHub Actions: cinco trabajos aprobados sobre `5d512fb`.
- Pruebas automatizadas locales: unitarias, contratos, arquitectura (PR12), integración con PostgreSQL y Garage reales (incluida la matriz de seguridad PR04 de 320 celdas y la integridad bajo concurrencia, interbloqueos y fallos inyectados), regresión de 001 y 002, 126 pruebas de extremo a extremo en Chromium, Firefox y WebKit a 360, 768 y 1366 px con accesibilidad, y PR01 con k6 (50 usuarios, 15 min: p95 ≤ 144 ms, 0 % de errores técnicos). La CI no ejecuta k6 ni Playwright.
- Revisión independiente: realizada (según comunica el Product Owner).

### Desviaciones y excepciones (constitución, Governance)
| Desviación | Justificación | Aprobación |
|---|---|---|
| EXC-003-01: recorridos manuales en celular real no ejecutados (T103, PR07 manual, SC-304) | Decisión del Product Owner de continuar el desarrollo | **Aprobada** el 2 de diciembre de 2026 (`excepciones.md`) |
| EXC-003-02: sesión de usabilidad con participantes no ejecutada (PR06, SC-302) | Ídem | **Aprobada** el 2 de diciembre de 2026 (`excepciones.md`) |

### Lo que este pull request NO declara
- No declara la 003 «terminada»: PR06 y SC-302 no están verificados con participantes y PR07 manual no se ejecutó.
- **No declara aptitud para producción con datos reales.** OP-307 queda pendiente de aceptación del Product Owner; la 003 no se usa con datos reales.
- No incluye selección, aceptación ni contratación (004) ni la entrega de avisos (006). RF13 y RF18 son parciales (E1 y E2).

### Riesgos abiertos
R12 (limpieza del portafolio de 002 sin cablear), R13 (retención física temporal) y R14 (respaldo y restauración solo ensayados con datos ficticios), en `docs/05-gestion/05-riesgos.md`. Además, el aborto nativo intermitente de Node en Windows (sin causa conocida) y 42 bases `ayacucho_003_test_*` residuales en la instancia local de validación.
