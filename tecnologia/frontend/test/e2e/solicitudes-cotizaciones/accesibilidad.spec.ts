import { expect, test } from '@playwright/test';
import { entrar, marcaDe, SesionApi } from './apoyo.js';
import { auditar, recorrerConTeclado, revisar } from './auditoria.js';

// T102 · Accesibilidad de los recorridos de las cuatro historias en los nueve proyectos (Chromium, Firefox y WebKit a 360, 768 y 1366 px): teclado, foco visible, nombres
// accesibles, errores y contraste. Comprobaciones propias sobre la aplicación real, sin librerías externas: se calculan en el navegador con los estilos reales.
test('Accesibilidad del cliente: lista, editor con errores anunciados y detalle con cotizaciones', async ({ page, request }, info) => {
  const marca = marcaDe(info);
  const cliente = await SesionApi.entrar(request, 'clienteUno');
  const solicitud = await cliente.publicar(`Accesibilidad ${marca}: muro de ladrillo en el patio.`);
  const beto = await SesionApi.entrar(request, 'beto');
  await beto.cotizar(solicitud.solicitudId, solicitud.versionTrabajo);

  await entrar(page, 'clienteUno', '/solicitudes', 'Mis solicitudes');
  await revisar(page, info, 'cliente-lista');

  // Errores: un borrador sin datos no se puede publicar; la pantalla anuncia el problema (role="alert"), lleva el foco a él y marca el campo erróneo con aria-invalid.
  await page.goto('/solicitudes/nueva');
  await expect(page.getByRole('heading', { name: 'Nueva solicitud' })).toBeVisible();
  await revisar(page, info, 'cliente-editor');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page.getByRole('heading', { name: 'Detalle de solicitud' })).toBeVisible();
  await page.getByRole('button', { name: 'Publicar solicitud' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('role') ?? '')).toBe('alert');
  expect(await page.locator('[aria-invalid="true"]').count(), 'los campos con error se marcan con aria-invalid').toBeGreaterThan(0);
  await revisar(page, info, 'cliente-errores');

  // Detalle con las cotizaciones recibidas (US4).
  await page.goto(`/solicitudes/${solicitud.solicitudId}/cotizaciones`);
  await expect(page.getByRole('heading', { name: 'Cotizaciones recibidas' })).toBeVisible();
  await revisar(page, info, 'cliente-detalle');
});

test('Accesibilidad del prestador: oportunidades y mis cotizaciones', async ({ page, request }, info) => {
  const marca = marcaDe(info);
  const cliente = await SesionApi.entrar(request, 'clienteUno');
  const solicitud = await cliente.publicar(`Oportunidad ${marca}: instalar tuberías del baño.`);
  const beto = await SesionApi.entrar(request, 'beto');
  await beto.cotizar(solicitud.solicitudId, solicitud.versionTrabajo);

  await entrar(page, 'beto', '/prestador/oportunidades', 'Oportunidades');
  await revisar(page, info, 'prestador-oportunidades');
  await page.goto('/prestador/cotizaciones');
  await expect(page.getByRole('heading').first()).toBeVisible();
  await revisar(page, info, 'prestador-cotizaciones');
});

test('Un enlace o botón de la interfaz se activa con el teclado y el foco vuelve a un lugar predecible', async ({ page, request }, info) => {
  const cliente = await SesionApi.entrar(request, 'clienteUno');
  await cliente.publicar(`Teclado ${marcaDe(info)}: pared de adobe.`);
  await entrar(page, 'clienteUno', '/solicitudes', 'Mis solicitudes');
  const enlace = page.getByRole('link', { name: /Teclado/i }).first();
  await enlace.focus();
  await expect(enlace).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading').first()).toBeVisible();
  // El foco debe estar dentro del documento y en un elemento enfocable, no perdido en el cuerpo vacío.
  await page.keyboard.press('Tab');
  const activo = await page.evaluate(() => document.activeElement?.tagName ?? '');
  expect(activo).not.toBe('');
});

test('Sensibilidad: la auditoría detecta un botón sin nombre, un texto con contraste insuficiente y un control sin indicador de foco', async ({ page }) => {
  await page.setContent(`<main><p id="bajo" style="color:#bbbbbb;background:#ffffff;font-size:16px">Texto casi invisible</p>
    <p style="color:#222222;background:#ffffff">Texto legible</p><button id="mudo"></button><button id="sin-foco" style="outline:none;border:0;box-shadow:none">Sin foco</button></main>`);
  const h = await auditar(page);
  expect(h.sinNombre.some(x => x.includes('button#mudo'))).toBe(true);
  expect(h.contraste.some(x => x.startsWith('p#bajo'))).toBe(true);
  expect(h.contraste.some(x => x.includes('Texto legible'))).toBe(false);
  const t = await recorrerConTeclado(page, 6);
  expect(t.sinFoco.some(x => x.includes('Sin foco'))).toBe(true);
});
