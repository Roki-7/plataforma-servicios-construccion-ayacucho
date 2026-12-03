import { expect, test } from '@playwright/test';
import { auditar, revisar } from '../solicitudes-cotizaciones/auditoria.js';
import { atenderPorApi, comprobarAncho, conCierrePorApi, confirmadaPorApi, entrar, marcaDe, observarPorApi } from './apoyo.js';

// US5 · Accesibilidad y adaptación de las pantallas de seguimiento y cierre en los nueve proyectos (360, 768 y 1366 px): teclado, foco visible, nombres accesibles, contraste,
// sin desplazamiento horizontal, diálogos con foco atrapado y devuelto, botones táctiles de 44 px y anuncio de resultados.

test('Prestador: la sección de seguimiento, el diálogo de cierre y el teclado', async ({ page, request }, info) => {
  const c = await confirmadaPorApi(request, marcaDe(info));
  await entrar(page, 'beto', `/contrataciones/${c.contratacionId}`, 'Tu cotización fue elegida');
  await expect(page.getByRole('heading', { name: 'Seguimiento y cierre' })).toBeVisible();
  await revisar(page, info, 'seguimiento-prestador-confirmada', 2);
  const abrir = page.getByRole('button', { name: 'Solicitar cierre' });
  expect((await abrir.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await abrir.focus(); await page.keyboard.press('Enter');
  const dialogo = page.getByRole('dialog', { name: 'Solicitar el cierre' });
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByRole('heading')).toBeFocused();
  expect(await page.evaluate(() => document.getElementById('contenido')?.hasAttribute('inert'))).toBe(true);
  const dentro = () => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Tab'); expect(await dentro(), 'el foco no sale del diálogo').toBe(true); }
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Shift+Tab'); expect(await dentro(), 'el foco no sale del diálogo').toBe(true); }
  const h = await auditar(page);
  expect(h.sinNombre, 'diálogo de cierre: elementos sin nombre accesible').toEqual([]);
  expect(h.contraste, 'diálogo de cierre: contraste insuficiente').toEqual([]);
  await comprobarAncho(page);
  for (const nombre of ['Sí, solicitar el cierre', 'Volver']) expect((await dialogo.getByRole('button', { name: nombre }).boundingBox())?.height ?? 0, `«${nombre}» alcanzable con el dedo`).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await expect(abrir).toBeFocused();
  expect(await page.evaluate(() => document.getElementById('contenido')?.hasAttribute('inert'))).toBe(false);
});

test('Cliente: formulario de observación, lista con estados, diálogo de conformidad y anuncio del resultado', async ({ page, request }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  const o = await observarPorApi(request, c.contratacionId, 1);
  await atenderPorApi(request, c.contratacionId, o.observacionId, o.version);
  await observarPorApi(request, c.contratacionId, 2);
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  await expect(page.getByRole('heading', { name: 'Observación 2' })).toBeVisible();
  await revisar(page, info, 'seguimiento-cliente-con-observaciones', 2);
  // El campo tiene nombre, ayuda y contador asociados; el contador y los errores no dependen del color.
  const campo = page.getByLabel('¿Qué falta o qué debe corregirse?');
  await expect(campo).toHaveAttribute('aria-describedby', /.+/);
  await campo.fill('corto'); await page.getByRole('button', { name: 'Registrar observación' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /al menos 10/ })).toBeVisible();
  const h = await auditar(page);
  expect(h.sinNombre, 'seguimiento: elementos sin nombre accesible').toEqual([]);
  expect(h.contraste, 'seguimiento: contraste insuficiente').toEqual([]);
  await comprobarAncho(page);
  // Resolver con teclado y anuncio en la región de estado.
  const resolver = page.getByRole('button', { name: 'Marcar como resuelta la observación 1' });
  expect((await resolver.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await resolver.focus(); await page.keyboard.press('Enter');
  const dialogo = page.getByRole('dialog', { name: 'Resolver la observación 1' });
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('button', { name: 'Sí, marcar como resuelta' }).focus(); await page.keyboard.press('Enter');
  await expect(page.locator('[role="status"][aria-live="polite"]').filter({ hasText: 'Marcaste la observación como resuelta.' })).toHaveCount(1);
  await comprobarAncho(page);
});

test('Una contratación finalizada se lee sin acciones y sin desplazamiento horizontal', async ({ page, request }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  await page.getByRole('button', { name: 'Dar conformidad' }).click();
  await page.getByRole('dialog', { name: 'Dar la conformidad' }).getByRole('button', { name: 'Sí, dar mi conformidad' }).click();
  await expect(page.getByText('Finalizada').first()).toBeVisible();
  // Sin acciones pendientes solo quedan enlaces de navegación: Firefox y Safari no los incluyen todos en el orden de tabulación, así que basta con alcanzar uno.
  await revisar(page, info, 'seguimiento-finalizada', 1);
  await comprobarAncho(page);
});
