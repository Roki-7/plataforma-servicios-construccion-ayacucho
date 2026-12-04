import { execFileSync } from 'node:child_process';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { captura, definitiva, entrar, marcaDe, otraPersona, SesionApi } from '../contratacion/apoyo.js';
import { mensajesDe } from './apoyo.js';

// T054 · PR15 en el navegador: con el proveedor SMTP caído, la contratación se completa por la interfaz y los avisos aparecen en la campana y la bandeja; al volver el proveedor,
// el correo llega una sola vez sin intervención. Se detiene y se vuelve a iniciar el contenedor de correo del entorno de validación (Mailpit); no se borra ningún dato.
//
// Es una prueba opt-in porque necesita Docker y detiene un servicio del entorno: se activa con E2E_CORREO_CONTENEDOR=<nombre del contenedor de correo de validación>.
// Sin esa variable se declara omitida con su motivo (no pasa en silencio). No forma parte de la CI de GitHub, que no ejecuta Playwright de la 006.

const contenedor = process.env['E2E_CORREO_CONTENEDOR'] ?? '';
const mailpit = process.env['MAILPIT_API'] ?? 'http://127.0.0.1:8027';
const nombreValido = /^ayacucho-\d{3}-validacion-correo-\d$/;
const docker = (...args: string[]) => execFileSync('docker', args, { stdio: 'pipe', timeout: 60_000 });

async function correoDisponible(request: APIRequestContext): Promise<boolean> {
  try { return (await request.get(`${mailpit}/api/v1/info`, { timeout: 3000 })).ok(); } catch { return false; }
}

test('Con el SMTP caído la contratación se completa, los avisos se ven y el correo llega una sola vez al volver el proveedor', async ({ page, request, browser }, info) => {
  test.skip(!nombreValido.test(contenedor), 'Prueba opt-in: defina E2E_CORREO_CONTENEDOR con el contenedor de correo de validación (p. ej. ayacucho-003-validacion-correo-1).');
  test.setTimeout(12 * 60_000);

  const cliente = await SesionApi.entrar(request, 'clienteUno');
  const solicitud = await cliente.publicar(`SMTP caído ${marcaDe(info)}: muro de ladrillo en el patio.`);
  const cotizacion = await (await SesionApi.entrar(request, 'beto')).cotizar(solicitud.solicitudId, solicitud.versionTrabajo, definitiva());

  // Correos que el cliente ya tenía antes de caer el proveedor (el aviso de confirmación del cliente es el que debe llegar después).
  const previos = new Set((await mensajesDe(request, 'clienteUno')).map(m => m.ID));
  let detenido = false;
  try {
    docker('stop', contenedor); detenido = true;
    expect(await correoDisponible(request), 'el proveedor de correo debe estar caído').toBe(false);

    // El cliente elige por la interfaz: la contratación no falla aunque no pueda salir ningún correo.
    await entrar(page, 'clienteUno', '/solicitudes', 'Mis solicitudes');
    await page.goto(`/solicitudes/${solicitud.solicitudId}/cotizaciones/${cotizacion.cotizacionId}`);
    await page.getByRole('button', { name: /^Elegir la cotización de/ }).click();
    const dialogo = page.getByRole('dialog', { name: /^Elegir la cotización de/ });
    await dialogo.getByRole('button', { name: 'Elegir y pedir confirmación' }).click();
    await expect(page.getByRole('heading', { name: /^Contratación con/ })).toBeVisible();
    await expect(page.getByText('Esperando confirmación').first()).toBeVisible();
    await captura(page, info, 'smtp-caido-cliente-contratacion-creada');

    // El prestador ve el aviso prioritario en su campana y su bandeja, y confirma sin que el correo intervenga.
    const { contexto, pagina } = await otraPersona(browser, page);
    try {
      await entrar(pagina, 'beto', '/avisos', /^Avisos$/);
      await expect(pagina.getByRole('link', { name: /^Avisos, (?!ninguno)/ })).toBeVisible();
      const bloque = pagina.getByRole('region', { name: 'Requieren tu respuesta' });
      await expect(bloque.locator('article').first()).toBeVisible();
      await captura(pagina, info, 'smtp-caido-prestador-bandeja');
      await pagina.goto('/contrataciones');
      const tarjeta = pagina.getByRole('article').filter({ hasText: 'Tu cotización fue elegida' }).first();
      await tarjeta.getByRole('button', { name: 'Confirmar' }).click();
      await pagina.getByRole('dialog', { name: 'Confirmar la contratación' }).getByRole('button', { name: 'Sí, confirmar' }).click();
      await expect(pagina.getByText('Confirmaste la contratación.').first()).toBeVisible();
    } finally { await contexto.close(); }

    // El cliente ve la contratación confirmada y su aviso de confirmación en la bandeja.
    await page.goto('/avisos');
    await expect(page.getByRole('heading', { name: /^Avisos$/ })).toBeVisible();
    await expect(page.getByRole('article').first()).toBeVisible();
    await captura(page, info, 'smtp-caido-cliente-bandeja');
  } finally {
    if (detenido) docker('start', contenedor);
  }

  // Vuelve el proveedor. El aviso prioritario del prestador ya no se envía porque él respondió antes (se omite por diseño, como en entrega.spec). El aviso de confirmación del cliente
  // quedó retenido: su primer envío ocurre sin intervención dentro de la ventana de recuperación (≤ 300 s) y no hay duplicados.
  await expect.poll(() => correoDisponible(request), { timeout: 60_000, message: 'Mailpit vuelve a responder' }).toBe(true);
  const enviados = async () => (await mensajesDe(request, 'clienteUno')).filter(m => !previos.has(m.ID) && m.Subject === 'WasiMaki: tienes un aviso nuevo');
  await expect.poll(async () => (await enviados()).length, { timeout: 360_000, intervals: [5_000], message: 'el aviso retenido se envía al volver el proveedor' }).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(20_000);
  expect((await enviados()).length, 'un solo correo por aviso, sin duplicados').toBe(1);
});
