import { expect, test } from '@playwright/test';
import { auditar, revisar } from '../solicitudes-cotizaciones/auditoria.js';
import { comprobarAncho, definitiva, elegirPorApi, entrar, marcaDe, otraPersona, SesionApi } from './apoyo.js';

// HU12 y HU13 · Accesibilidad y adaptación de las pantallas de contratación en los nueve proyectos (360, 768 y 1366 px): teclado, foco visible, nombres accesibles, contraste,
// sin desplazamiento horizontal general, diálogos modales con foco atrapado y retorno del foco. Comprobaciones propias sobre la aplicación real.

async function escenario(request: Parameters<typeof SesionApi.entrar>[0], etiqueta: string) {
  const cliente = await SesionApi.entrar(request, 'clienteUno');
  const solicitud = await cliente.publicar(`Accesibilidad contratación ${etiqueta}: muro de ladrillo.`);
  const beto = await SesionApi.entrar(request, 'beto');
  const cotizacion = await beto.cotizar(solicitud.solicitudId, solicitud.versionTrabajo, definitiva());
  return { solicitud, cotizacion };
}

test('Elegir: el botón, el diálogo, el teclado y el retorno del foco', async ({ page, request }, info) => {
  const { solicitud, cotizacion } = await escenario(request, marcaDe(info));
  await entrar(page, 'clienteUno', `/solicitudes/${solicitud.solicitudId}/cotizaciones/${cotizacion.cotizacionId}`, /^Cotización de/);
  await revisar(page, info, 'contratacion-detalle-cotizacion');

  const abrir = page.getByRole('button', { name: /^Elegir la cotización de/ });
  await abrir.focus(); await page.keyboard.press('Enter');
  const dialogo = page.getByRole('dialog', { name: /^Elegir la cotización de/ });
  await expect(dialogo).toBeVisible();
  // El foco entra al título del diálogo y el resto de la página queda inerte.
  await expect(dialogo.getByRole('heading')).toBeFocused();
  expect(await page.evaluate(() => document.getElementById('contenido')?.hasAttribute('inert'))).toBe(true);
  // Tab y Mayús+Tab dan la vuelta dentro del diálogo.
  const dentro = () => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); expect(await dentro(), 'el foco no sale del diálogo').toBe(true); }
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Shift+Tab'); expect(await dentro(), 'el foco no sale del diálogo').toBe(true); }
  const h = await auditar(page);
  expect(h.sinNombre, 'diálogo: elementos sin nombre accesible').toEqual([]);
  expect(h.contraste, 'diálogo: contraste insuficiente').toEqual([]);
  await comprobarAncho(page);
  // Los botones táctiles miden al menos 44 px de alto.
  for (const nombre of ['Elegir y pedir confirmación', 'Cancelar']) {
    const caja = await dialogo.getByRole('button', { name: nombre }).boundingBox();
    expect(caja?.height ?? 0, `«${nombre}» alcanzable con el dedo`).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await expect(abrir).toBeFocused();
  expect(await page.evaluate(() => document.getElementById('contenido')?.hasAttribute('inert'))).toBe(false);
});

test('Mis contrataciones y el detalle: lista del prestador con plazo, detalle y diálogo de confirmación', async ({ page, request }, info) => {
  const { cotizacion } = await escenario(request, marcaDe(info));
  const contratacion = await elegirPorApi(request, 'clienteUno', cotizacion.cotizacionId);

  await entrar(page, 'beto', '/contrataciones', 'Mis contrataciones');
  await expect(page.getByRole('article').first()).toBeVisible();
  // Las cuentas de prueba acumulan contrataciones (cientos): la lista paginada tiene más de 40 paradas legítimas. El detector sigue marcando como atrapado un recorrido que no termina en 250.
  await revisar(page, info, 'contratacion-lista-prestador', 2, 250);

  await page.goto(`/contrataciones/${contratacion.contratacionId}`);
  await expect(page.getByRole('heading', { name: 'Términos aceptados' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Historial de la contratación' })).toBeVisible();
  await revisar(page, info, 'contratacion-detalle-prestador', 2);

  await page.getByRole('button', { name: 'Confirmar' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Confirmar la contratación' });
  await expect(dialogo).toBeVisible();
  const h = await auditar(page);
  expect(h.sinNombre, 'confirmación: elementos sin nombre accesible').toEqual([]);
  expect(h.contraste, 'confirmación: contraste insuficiente').toEqual([]);
  await comprobarAncho(page);
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await expect(page.getByRole('button', { name: 'Confirmar' })).toBeFocused();
});

test('Mis contrataciones del cliente y los resultados se anuncian a quien usa lector de pantalla', async ({ page, request, browser }, info) => {
  const { cotizacion } = await escenario(request, marcaDe(info));
  await elegirPorApi(request, 'clienteUno', cotizacion.cotizacionId);
  await entrar(page, 'clienteUno', '/contrataciones', 'Mis contrataciones');
  await expect(page.getByRole('article').first()).toBeVisible();
  await revisar(page, info, 'contratacion-lista-cliente', 2, 250);
  // La región de estado existe y se actualiza al resolver una acción (sin recargar la página).
  const tarjeta = page.getByRole('article').first();
  await tarjeta.getByRole('button', { name: 'Retirar selección' }).click();
  await page.getByRole('button', { name: 'Sí, retirar la selección' }).click();
  await expect(page.locator('[role="status"][aria-live="polite"]').filter({ hasText: 'Retiraste la selección.' })).toHaveCount(1);
  // Un prestador sin selección pendiente no tiene nada que confirmar: la lista lo dice sin tecnicismos.
  const { contexto, pagina } = await otraPersona(browser, page);
  try {
    await entrar(pagina, 'carla', '/contrataciones', 'Mis contrataciones');
    await expect(pagina.getByRole('heading', { name: 'Aún no tienes contrataciones' })).toBeVisible();
    await comprobarAncho(pagina);
  } finally { await contexto.close(); }
});
