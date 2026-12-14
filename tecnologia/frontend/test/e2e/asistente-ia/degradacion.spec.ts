/**
 * T025 — Degradación de US2 en navegador (CA-IA-09 a CA-IA-12, NFR-706, D-706B) con intérprete simulado y datos ficticios; sin Gemini ni red externa.
 * Mide desde el gesto («Sugerir clasificación») hasta el aviso con la búsqueda manual utilizable, y comprueba que no se pierden filtros, página ni resultados.
 * El canal de control del entorno (`backend/test/soporte/asistente-ia/servidor-e2e.ts`) fija el modo del simulador, retiene la petición en el proxy,
 * agota el presupuesto o sirve la API deshabilitada o de la 006. Cada prueba restablece el estado.
 */
import { expect, test, type Page } from '@playwright/test';
import { registrarSensible007 } from '../../soporte/asistente-ia/reportes-seguros.js';
import { evidencia007 } from '../../soporte/asistente-ia/entorno.js';
import { carpetaMediciones007, guardarMediciones007 } from '../../soporte/asistente-ia/mediciones.js';

const cuentas = JSON.parse(process.env['E2E_007_CUENTAS'] ?? '{}') as { cliente: string; doble: string; prestador: string };
const contrasena = process.env['E2E_007_CONTRASENA'] ?? '';
const casos = { muro: 'Quiero levantar un muro de ladrillo', electrica: 'Hay que dar mantenimiento a la instalación eléctrica', lenta: 'Revisar con calma las goteras del techo' } as const;
const textos = {
  noDisponible: 'La asistencia no está disponible en este momento. Continúe con los filtros de búsqueda.',
  limite: 'Alcanzó el límite de uso de la asistencia por ahora. Continúe con los filtros de búsqueda.',
  plazo: 'La sugerencia está tardando más de lo previsto. Continúe con los filtros de búsqueda; puede volver a pedirla más tarde.',
  noOfrecida: 'La asistencia no está habilitada en este servicio. Continúe con los filtros de búsqueda.',
};
/** Límite de NFR-706 desde el gesto hasta el aviso con alternativa manual. */
const limiteGestoMs = 8000;

async function control(ruta: string, metodo: 'GET' | 'POST' = 'POST') {
  const r = await fetch(`http://127.0.0.1:8458${ruta}`, { method: metodo, headers: { Authorization: `Bearer ${process.env['E2E_007_CONTROL']}` } });
  expect(r.ok).toBe(true);
  return metodo === 'GET' ? r.json() as Promise<{ llamadas: number; demo: { intentos: number; fallos: number; protegido: boolean } }> : undefined;
}
const llamadas = async () => (await control('/estado', 'GET'))!.llamadas;

/** Mediciones de esta ejecución, por proyecto, para la evidencia de T030 (INC-007-04: carpeta nueva derivada del JUnit de la ejecución; nunca sobrescribe). */
const mediciones: { proyecto: string; caso: string; ms: number }[] = [];
test.afterAll(async ({ browserName: _navegador }, info) => {
  if (!mediciones.length) return;
  guardarMediciones007(carpetaMediciones007(process.env['PLAYWRIGHT_JUNIT_OUTPUT_FILE'], evidencia007), info.project.name, mediciones);
});

async function entrar(page: Page, correo = cuentas.cliente) {
  await page.goto('/acceso');
  await page.getByLabel('Correo').fill(correo);
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL('**/cuenta');
}
/** Navegación interna de la aplicación (sin recargar), abriendo el menú en anchos estrechos. */
async function navegar(page: Page, enlace: string) {
  const menu = page.getByRole('button', { name: 'Menú' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: enlace }).click();
}
const panel = (page: Page) => page.getByRole('region', { name: 'Describa lo que necesita' });
const filtros = (page: Page) => page.getByRole('form', { name: 'Filtros de búsqueda' });
const resumenResultados = (page: Page) => page.getByText(/\d+ resultados?/).first();

async function buscarConFiltros(page: Page) {
  await page.goto('/buscar');
  await expect(page.getByRole('heading', { name: 'Buscar servicios y prestadores' })).toBeVisible();
  await expect(resumenResultados(page)).toBeVisible();
  await expect(panel(page).getByLabel('Descripción del trabajo')).toBeVisible();
}
/**
 * Gesto explícito con medición en el propio navegador: marca el clic y, con un observador del DOM, el instante en que aparece el aviso (`role=alert`)
 * dentro del panel. Así la medición no incluye el sondeo de Playwright ni el viaje de vuelta al proceso de prueba.
 */
async function pedir(page: Page, descripcion: string) {
  registrarSensible007(descripcion);
  await panel(page).getByLabel('Descripción del trabajo').fill(descripcion);
  const boton = panel(page).getByRole('button', { name: 'Sugerir clasificación' });
  await boton.evaluate(b => {
    const w = window as unknown as { gesto007: number; aviso007: number | null; observador007?: MutationObserver };
    const region = b.closest('section');
    w.gesto007 = 0; w.aviso007 = null; w.observador007?.disconnect();
    b.addEventListener('click', () => {
      w.gesto007 = performance.now();
      const observador = new MutationObserver(() => {
        if (region?.querySelector('[role="alert"]')) { w.aviso007 = performance.now(); observador.disconnect(); }
      });
      observador.observe(region ?? document.body, { childList: true, subtree: true, characterData: true });
      w.observador007 = observador;
    }, { once: true, capture: true });
  });
  await boton.click();
}
/** Espera el aviso y devuelve los ms desde el gesto hasta su inserción en el DOM, medidos en el navegador. */
async function avisoTras(page: Page, texto: string) {
  const alerta = panel(page).getByRole('alert');
  await expect(alerta).toHaveText(texto, { timeout: 10_000 });
  const ms = await page.evaluate(() => { const w = window as unknown as { gesto007: number; aviso007: number | null }; return w.aviso007 === null ? Number.NaN : w.aviso007 - w.gesto007; });
  expect(Number.isFinite(ms)).toBe(true);
  return ms;
}
/** La búsqueda manual sigue utilizable: aplica un filtro, pagina y obtiene resultados. */
async function manualUtilizable(page: Page) {
  await filtros(page).getByLabel('Zona de atención').selectOption('carmen-alto');
  await filtros(page).getByRole('button', { name: 'Buscar' }).click();
  await expect(resumenResultados(page)).toBeVisible();
}

test.beforeEach(async () => { await control('/restablecer'); });
test.afterAll(async () => { await control('/restablecer'); });

test('CA-IA-09 · el proveedor no responde: corte a 5 s en el servidor, aviso ≤ 8 s y filtros, página y resultados manuales intactos', async ({ page }, info) => {
  await entrar(page); await buscarConFiltros(page);
  // Estado manual previo: página 2 de resultados y una zona elegida aún sin aplicar.
  await page.getByRole('navigation', { name: 'Paginación' }).getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText(/Página 2 de/)).toBeVisible();
  await filtros(page).getByLabel('Zona de atención').selectOption('ayacucho');
  const resultadosPrevios = await page.getByRole('article').allTextContents();
  expect(resultadosPrevios.length).toBeGreaterThan(0);
  await control('/modo?valor=colgar');
  const antes = await llamadas();
  await pedir(page, casos.muro);
  await expect(panel(page).getByText(/Preparando una sugerencia/)).toBeVisible();
  // Durante la espera los filtros siguen operables (sin enviar todavía).
  await expect(filtros(page).getByLabel('Zona de atención')).toBeEnabled();
  const ms = await avisoTras(page, textos.noDisponible);
  mediciones.push({ proyecto: info.project.name, caso: 'proveedor-sin-respuesta (corte backend 5 s)', ms });
  expect(ms).toBeGreaterThanOrEqual(4800);
  expect(ms).toBeLessThanOrEqual(limiteGestoMs);
  expect(await llamadas()).toBe(antes + 1);
  await expect(filtros(page).getByLabel('Zona de atención')).toHaveValue('ayacucho');
  await expect(page.getByText(/Página 2 de/)).toBeVisible();
  expect(await page.getByRole('article').allTextContents()).toEqual(resultadosPrevios);
  await manualUtilizable(page);
  // Sin reintento automático: no hubo más llamadas.
  expect(await llamadas()).toBe(antes + 1);
});

test('NFR-706 · el servidor o la red no responden: la interfaz cancela antes de 8 s desde el gesto y ofrece la búsqueda manual', async ({ page }, info) => {
  await entrar(page); await buscarConFiltros(page);
  await control('/retener?valor=si');
  const cancelada = page.waitForEvent('requestfailed', r => r.url().endsWith('/api/v1/busquedas/interpretacion'));
  await pedir(page, casos.muro);
  const ms = await avisoTras(page, textos.plazo);
  mediciones.push({ proyecto: info.project.name, caso: 'sin-respuesta-del-servidor (corte navegador 7,5 s)', ms });
  expect(ms).toBeGreaterThanOrEqual(7400);
  expect(ms).toBeLessThanOrEqual(limiteGestoMs);
  await cancelada;
  // Libera en el proxy cualquier conexión retenida antes de seguir (el navegador ya canceló la petición).
  await control('/retener?valor=no');
  await expect(panel(page).getByRole('button', { name: 'Sugerir clasificación' })).toBeEnabled();
  await manualUtilizable(page);
});

test('error técnico, salida inválida y 429 del proveedor: aviso inmediato; durante la pausa no hay llamadas y la búsqueda manual sigue', async ({ page }, info) => {
  await entrar(page); await buscarConFiltros(page);
  for (const [modo, caso] of [['fallo', 'error-tecnico'], ['invalida', 'salida-invalida']] as const) {
    await control(`/modo?valor=${modo}`);
    await pedir(page, casos.muro);
    const ms = await avisoTras(page, textos.noDisponible);
    mediciones.push({ proyecto: info.project.name, caso, ms });
    expect(ms).toBeLessThanOrEqual(limiteGestoMs);
  }
  await control('/modo?valor=saturar');
  await pedir(page, casos.electrica);
  await avisoTras(page, textos.noDisponible);
  const tras429 = await llamadas();
  await control('/modo?valor=normal');
  await pedir(page, casos.muro);
  const ms = await avisoTras(page, textos.noDisponible);
  mediciones.push({ proyecto: info.project.name, caso: 'pausa-activa (sin llamada)', ms });
  expect(await llamadas()).toBe(tras429);
  expect((await control('/estado', 'GET'))!.demo.protegido).toBe(true);
  await manualUtilizable(page);
});

test('CA-IA-11 · presupuesto agotado: aviso de límite sin llamada al proveedor y búsqueda manual utilizable', async ({ page }, info) => {
  await entrar(page); await buscarConFiltros(page);
  await control('/presupuesto?valor=agotar');
  const antes = await llamadas();
  await pedir(page, casos.muro);
  const ms = await avisoTras(page, textos.limite);
  mediciones.push({ proyecto: info.project.name, caso: 'presupuesto-agotado', ms });
  expect(ms).toBeLessThanOrEqual(limiteGestoMs);
  expect(await llamadas()).toBe(antes);
  await manualUtilizable(page);
});

test('respuesta fuera de orden: la respuesta lenta de un gesto invalidado no sustituye a la del gesto vigente', async ({ page }) => {
  await entrar(page); await buscarConFiltros(page);
  await pedir(page, casos.lenta);
  await expect(panel(page).getByText(/Preparando una sugerencia/)).toBeVisible();
  // Editar la descripción invalida el gesto en curso; el nuevo gesto responde antes que el anterior.
  await pedir(page, casos.electrica);
  await expect(panel(page).getByRole('radio', { name: /Electricidad/ })).toBeChecked();
  await page.waitForTimeout(4500);
  await expect(panel(page).getByRole('radio', { name: /Construcción/ })).toHaveCount(0);
  await expect(panel(page).getByRole('radio', { name: /Electricidad/ })).toBeChecked();
});

for (const destino of ['deshabilitada', '006'] as const) {
  test(`D-706B · API ${destino}: el panel se retira una vez con aviso, sin afectar la búsqueda manual, y no reaparece al navegar`, async ({ page }) => {
    await entrar(page); await buscarConFiltros(page);
    await control(`/destino?valor=${destino}`);
    const antes = await llamadas();
    await pedir(page, casos.muro);
    await expect(panel(page).getByRole('status').filter({ hasText: textos.noOfrecida })).toBeVisible();
    await expect(panel(page).getByLabel('Descripción del trabajo')).toHaveCount(0);
    await expect(panel(page).getByRole('alert')).toHaveCount(0);
    await manualUtilizable(page);
    // Navegación dentro de la aplicación: el panel no vuelve a mostrarse.
    await navegar(page, 'Mi cuenta');
    await page.waitForURL('**/cuenta');
    await navegar(page, 'Buscar servicios');
    await expect(page.getByRole('heading', { name: 'Buscar servicios y prestadores' })).toBeVisible();
    await expect(resumenResultados(page)).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
    expect(await llamadas()).toBe(antes);
  });
}
