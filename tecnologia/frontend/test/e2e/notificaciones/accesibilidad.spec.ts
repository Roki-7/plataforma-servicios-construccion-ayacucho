import { expect, test } from '@playwright/test';
import { recorrerConTeclado } from '../solicitudes-cotizaciones/auditoria.js';
import { auditar, captura, comprobarAncho, entrar, marcaDe, seleccionadaPorApi } from './apoyo.js';

// US2 y US5 · Accesibilidad y adaptación de la campana y la bandeja en los nueve proyectos (360, 768 y 1366 px): teclado, foco visible, nombres accesibles, contraste, sin desplazamiento
// horizontal, objetivos táctiles de 44 px y anuncio de resultados.

test('La campana es alcanzable con el teclado, tiene objetivo táctil de 44 px y convive con el menú sin desbordar ni solaparse', async ({ page, request, browserName }, info) => {
  await seleccionadaPorApi(request, marcaDe(info));
  await entrar(page, 'beto', '/contrataciones', 'Mis contrataciones');
  const campana = page.getByRole('link', { name: /^Avisos/ }).first(); await expect(campana).toBeVisible();
  const caja = (await campana.boundingBox())!; expect(caja.width).toBeGreaterThanOrEqual(44); expect(caja.height).toBeGreaterThanOrEqual(44);
  const menu = page.getByRole('button', { name: 'Menú' });
  if (await menu.isVisible()) { const m = (await menu.boundingBox())!; expect(caja.x + caja.width <= m.x + 1 || m.x + m.width <= caja.x + 1, 'la campana no se solapa con el botón de menú').toBe(true); }
  await comprobarAncho(page);
  // El foco llega con el teclado (Tab y Shift+Tab desde la propia campana) para que el navegador aplique :focus-visible y se compruebe el indicador de foco.
  // WebKit no incluye los enlaces en el orden de Tab (convención de Safari; Playwright no ofrece Opción+Tab): allí solo se comprueba que la campana, enfocada, se activa con Enter.
  await campana.focus();
  if (browserName !== 'webkit') {
    await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
    await expect(campana).toBeFocused();
    const contorno = await campana.evaluate(el => { const s = getComputedStyle(el); return { ancho: parseFloat(s.outlineWidth), estilo: s.outlineStyle }; });
    expect(contorno.estilo).not.toBe('none'); expect(contorno.ancho).toBeGreaterThanOrEqual(2);
  }
  await expect(campana).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /^Avisos$/ })).toBeVisible(); await expect(campana).toHaveAttribute('aria-current', 'page');
  await captura(page, info, 'campana-en-la-barra');
});

test('Bandeja con avisos: nombres, contraste, teclado, botones de 44 px y marcado con el teclado', async ({ page, request }, info) => {
  await seleccionadaPorApi(request, marcaDe(info));
  await entrar(page, 'beto', '/avisos', /^Avisos$/);
  await expect(page.getByRole('region', { name: 'Requieren tu respuesta' })).toBeVisible();
  await comprobarAncho(page);
  const h = await auditar(page);
  expect(h.sinNombre, 'bandeja: elementos sin nombre accesible').toEqual([]); expect(h.contraste, 'bandeja: contraste insuficiente').toEqual([]);
  // Las cuentas de prueba acumulan muchos avisos: el recorrido con Tab admite hasta 250 paradas (la bandeja muestra a lo sumo 20 destacados y 20 en la lista).
  const t = await recorrerConTeclado(page, 250);
  expect(t.paradas).toBeGreaterThanOrEqual(4); expect(t.atrapado, 'el foco no debe quedar atrapado').toBe(false); expect(t.sinFoco, 'cada parada del teclado muestra su foco').toEqual([]);
  await captura(page, info, 'accesibilidad-bandeja-prestador');
  for (const nombre of [/^Todos/, /^Sin leer/]) expect((await page.getByRole('button', { name: nombre }).boundingBox())?.height ?? 0, `filtro ${String(nombre)} alcanzable con el dedo`).toBeGreaterThanOrEqual(44);
  const marcar = page.getByRole('button', { name: /^Marcar como leído/ }).first(); expect((await marcar.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  const ver = page.getByRole('link', { name: /^(Ver|Responder)/ }).first(); expect((await ver.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  // Cada tarjeta se nombra con su título y lo no leído lo dice con texto, no solo con color.
  const tarjeta = page.getByRole('article').first(); await expect(tarjeta).toHaveAccessibleName(/.+/); await expect(tarjeta.getByText('Nuevo')).toBeVisible();
  await marcar.focus(); await page.keyboard.press('Enter');
  await expect(page.getByText('Aviso marcado como leído.')).toHaveCount(1);
  await comprobarAncho(page);
});

test('La bandeja respeta el zoom del texto al 200 % sin perder contenido ni desbordar', async ({ page, request }, info) => {
  await seleccionadaPorApi(request, marcaDe(info));
  await entrar(page, 'beto', '/avisos', /^Avisos$/);
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await expect(page.getByRole('heading', { name: /^Avisos$/ })).toBeVisible(); await expect(page.getByRole('button', { name: /^Todos/ })).toBeVisible();
  await comprobarAncho(page);
  // Con el texto al 200 % la página completa supera el máximo de una captura (32767 px) en Firefox y WebKit: se guarda solo la ventana visible.
  await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: info.outputPath('bandeja-zoom-200.png') });
});
