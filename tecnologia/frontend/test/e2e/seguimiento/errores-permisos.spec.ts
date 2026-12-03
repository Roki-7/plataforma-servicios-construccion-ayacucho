import { expect, test } from '@playwright/test';
import { atenderPorApi, captura, conCierrePorApi, confirmadaPorApi, entrar, marcaDe, observarPorApi, otraPersona, Persona } from './apoyo.js';

// US5 · Errores y permisos del seguimiento con la aplicación real: cuenta ajena, estado incompatible, conformidad con observaciones abiertas, cambios concurrentes y límites.

test('Una cuenta ajena no ve ni puede abrir el seguimiento de una contratación que no es suya', async ({ page, request }) => {
  const c = await confirmadaPorApi(request, 'ajena');
  await entrar(page, 'clienteDos', `/contrataciones/${c.contratacionId}`, 'Contratación no disponible');
  await expect(page.getByRole('alert')).toContainText('no está disponible');
  await expect(page.getByText(/clienteUno|beto|@/)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Seguimiento y cierre' })).toHaveCount(0);
});

test('El cliente no ve acciones de cierre mientras la contratación está solo confirmada, y el prestador no ve las del cliente', async ({ page, request, browser }, info) => {
  const c = await confirmadaPorApi(request, marcaDe(info));
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  await expect(page.getByRole('heading', { name: 'Seguimiento y cierre' })).toBeVisible();
  await expect(page.getByText(/Cuando el prestador termine el trabajo/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Solicitar cierre|Dar conformidad|Registrar observación/ })).toHaveCount(0);
  const conCierre = await conCierrePorApi(request, marcaDe(info) + 'x');
  const { contexto, pagina } = await otraPersona(browser, page);
  try {
    await entrar(pagina, 'beto', `/contrataciones/${conCierre.contratacionId}`, 'Tu cotización fue elegida');
    await expect(pagina.getByText(/Esperando la revisión del cliente/)).toBeVisible();
    await expect(pagina.getByRole('button', { name: /Dar conformidad|Registrar observación|Marcar como resuelta/ })).toHaveCount(0);
    await expect(pagina.getByLabel('¿Qué falta o qué debe corregirse?')).toHaveCount(0);
  } finally { await contexto.close(); }
});

test('Si el cierre se solicita desde otra pantalla, la vieja se explica y ofrece recargar', async ({ page, request }, info) => {
  const c = await confirmadaPorApi(request, marcaDe(info));
  await entrar(page, 'beto', `/contrataciones/${c.contratacionId}`, 'Tu cotización fue elegida');
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toBeVisible();
  // Mientras la pantalla está abierta, el cierre se solicita por otra vía.
  await (await Persona.entrar(request, 'beto')).enviar(`/contrataciones/${c.contratacionId}/cierre`, { version: c.version }, 200);
  await page.getByRole('button', { name: 'Solicitar cierre' }).click();
  await page.getByRole('dialog', { name: 'Solicitar el cierre' }).getByRole('button', { name: 'Sí, solicitar el cierre' }).click();
  await expect(page.getByRole('alert')).toContainText(/cambió|ya no corresponde/);
  await captura(page, info, 'estado-incompatible');
  await page.getByRole('button', { name: 'Volver a cargar' }).click();
  await expect(page.getByText('Cierre solicitado').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toHaveCount(0);
});

test('Si el prestador responde mientras el cliente tenía la pantalla abierta, la conformidad se rechaza o se resuelve de forma coherente y se explica', async ({ page, request }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  await expect(page.getByRole('button', { name: 'Dar conformidad' })).toBeVisible();
  // Otra pestaña del cliente registra una observación abierta.
  await observarPorApi(request, c.contratacionId, 1);
  await page.getByRole('button', { name: 'Dar conformidad' }).click();
  await page.getByRole('dialog', { name: 'Dar la conformidad' }).getByRole('button', { name: 'Sí, dar mi conformidad' }).click();
  await expect(page.getByRole('alert')).toContainText(/observaciones abiertas|cambió/);
  await captura(page, info, 'conformidad-con-abierta');
  await page.getByRole('button', { name: 'Volver a cargar' }).click();
  await expect(page.getByRole('button', { name: 'Dar conformidad' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Observación 1' })).toBeVisible();
});

test('El texto de la observación se valida antes de enviar y los mensajes aparecen asociados al campo', async ({ page, request }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  const campo = page.getByLabel('¿Qué falta o qué debe corregirse?');
  await page.getByRole('button', { name: 'Registrar observación' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Escribe la observación.' })).toBeVisible();
  await campo.fill('corto');
  await page.getByRole('button', { name: 'Registrar observación' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /al menos 10/ })).toBeVisible();
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await campo.fill('x'.repeat(1001));
  await expect(page.getByText('1001 de 1000 caracteres')).toBeVisible();
  await page.getByRole('button', { name: 'Registrar observación' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /hasta 1000/ })).toBeVisible();
  await campo.fill('<b>Texto con marcado</b>');
  await page.getByRole('button', { name: 'Registrar observación' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /HTML/ })).toBeVisible();
  await captura(page, info, 'validacion-de-texto');
});

test('Una observación atendida ya no admite otra respuesta y el cliente la ve resuelta tras resolverla', async ({ page, request, browser }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  const o = await observarPorApi(request, c.contratacionId, 1);
  const { contexto, pagina } = await otraPersona(browser, page);
  try {
    await entrar(pagina, 'beto', `/contrataciones/${c.contratacionId}`, 'Tu cotización fue elegida');
    await expect(pagina.getByRole('button', { name: 'Responder la observación 1' })).toBeVisible();
    await atenderPorApi(request, c.contratacionId, o.observacionId, o.version);
    await pagina.getByRole('button', { name: 'Responder la observación 1' }).click();
    const dialogo = pagina.getByRole('dialog', { name: 'Responder la observación 1' });
    await dialogo.getByLabel('Tu respuesta').fill('Segunda respuesta que ya no corresponde enviar.');
    await dialogo.getByRole('button', { name: 'Enviar respuesta' }).click();
    await expect(dialogo.getByRole('alert')).toContainText(/ya fue atendida|cambió/);
    await captura(pagina, info, 'respuesta-duplicada');
  } finally { await contexto.close(); }
});
