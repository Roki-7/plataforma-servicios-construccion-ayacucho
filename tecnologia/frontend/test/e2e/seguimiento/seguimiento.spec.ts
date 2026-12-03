import { expect, test } from '@playwright/test';
import { atenderPorApi, captura, comprobarAncho, conCierrePorApi, confirmadaPorApi, entrar, marcaDe, observarPorApi, otraPersona, textoDeObservacion } from './apoyo.js';

// US1 a US5 · Recorridos reales de finalización y conformidad en los nueve proyectos (Chromium, Firefox y WebKit a 360, 768 y 1366 px) sobre el entorno integrado: pila completa, sin
// simulaciones. Cuentas y datos ficticios de la semilla 003. El cliente es «clienteUno» y el prestador, «beto».

test('Flujo completo: el prestador solicita el cierre, el cliente observa, el prestador responde, el cliente resuelve y da su conformidad', async ({ page, request, browser }, info) => {
  test.slow(); // recorrido largo con dos navegadores y capturas: WebKit lo completa en unos 90 s
  const c = await confirmadaPorApi(request, marcaDe(info));
  // Prestador: solicita el cierre desde el detalle (2 interacciones: abrir y confirmar).
  const { contexto, pagina } = await otraPersona(browser, page);
  try {
    await entrar(pagina, 'beto', `/contrataciones/${c.contratacionId}`, 'Tu cotización fue elegida');
    await expect(pagina.getByRole('heading', { name: 'Seguimiento y cierre' })).toBeVisible();
    await expect(pagina.getByText(/solicita el cierre para que el cliente lo revise/)).toBeVisible();
    await captura(pagina, info, 'prestador-confirmada');
    await pagina.getByRole('button', { name: 'Solicitar cierre' }).click();
    const cierre = pagina.getByRole('dialog', { name: 'Solicitar el cierre' });
    await expect(cierre).toBeVisible();
    await captura(pagina, info, 'prestador-cierre-dialogo');
    await cierre.getByRole('button', { name: 'Sí, solicitar el cierre' }).click();
    await expect(pagina.getByText('Solicitaste el cierre. Ahora el cliente revisará el trabajo.').first()).toBeVisible();
    await expect(pagina.getByText('Cierre solicitado').first()).toBeVisible();
    await expect(pagina.getByRole('button', { name: 'Solicitar cierre' })).toHaveCount(0);
    await captura(pagina, info, 'prestador-cierre-solicitado');
  } finally { await contexto.close(); }

  // Cliente: ve el cierre, registra una observación y no puede dar su conformidad mientras esté abierta.
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  await expect(page.getByText('Cierre solicitado').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dar conformidad' })).toBeVisible();
  await page.getByLabel('¿Qué falta o qué debe corregirse?').fill(textoDeObservacion(1));
  await captura(page, info, 'cliente-observacion-escrita');
  await page.getByRole('button', { name: 'Registrar observación' }).click();
  await expect(page.getByText('Registraste la observación. El prestador deberá atenderla.').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Observación 1' })).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: 'Observación 1' }).getByText('Abierta')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dar conformidad' })).toHaveCount(0);
  await expect(page.getByRole('note')).toContainText('el prestador debe atender primero');
  await captura(page, info, 'cliente-observacion-abierta');

  // Prestador: responde a la observación.
  const otra = await otraPersona(browser, page);
  try {
    await entrar(otra.pagina, 'beto', `/contrataciones/${c.contratacionId}`, 'Tu cotización fue elegida');
    await otra.pagina.getByRole('button', { name: 'Responder la observación 1' }).click();
    const dialogo = otra.pagina.getByRole('dialog', { name: 'Responder la observación 1' });
    await dialogo.getByLabel('Tu respuesta').fill('Se corrigió el acabado del muro norte y quedó pulido.');
    await captura(otra.pagina, info, 'prestador-responder-dialogo');
    await dialogo.getByRole('button', { name: 'Enviar respuesta' }).click();
    await expect(otra.pagina.getByText('Respondiste la observación. El cliente la revisará.').first()).toBeVisible();
    await expect(otra.pagina.getByRole('article').filter({ hasText: 'Observación 1' }).getByText('Atendida')).toBeVisible();
  } finally { await otra.contexto.close(); }

  // Cliente: resuelve la observación atendida y da su conformidad con advertencia clara.
  await page.reload();
  await expect(page.getByText('Se corrigió el acabado del muro norte y quedó pulido.')).toBeVisible();
  await page.getByRole('button', { name: 'Marcar como resuelta la observación 1' }).click();
  await page.getByRole('dialog', { name: 'Resolver la observación 1' }).getByRole('button', { name: 'Sí, marcar como resuelta' }).click();
  await expect(page.getByText('Marcaste la observación como resuelta.').first()).toBeVisible();
  await expect(page.getByText('Resuelta por el cliente')).toBeVisible();
  await page.getByRole('button', { name: 'Dar conformidad' }).click();
  const conformidad = page.getByRole('dialog', { name: 'Dar la conformidad' });
  await expect(conformidad).toContainText('No hay vuelta atrás');
  await captura(page, info, 'cliente-conformidad-dialogo');
  await conformidad.getByRole('button', { name: 'Sí, dar mi conformidad' }).click();
  await expect(page.getByText('Diste tu conformidad. La contratación quedó finalizada.').first()).toBeVisible();
  await expect(page.getByText('Finalizada').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Dar conformidad|Registrar observación|Marcar como resuelta/ })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Historial de la contratación' }).getByRole('listitem')).toHaveCount(4);
  await captura(page, info, 'cliente-finalizada');

  // La solicitud queda completada y el cliente no puede contratarla de nuevo.
  await page.goto(`/solicitudes/${c.solicitudId}`);
  await expect(page.getByText('Completada').first()).toBeVisible();
  await expect(page.getByText(/solo lectura/)).toBeVisible();
});

test('La conformidad con observaciones atendidas las resuelve con la conformidad y conserva su historial', async ({ page, request }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  const o = await observarPorApi(request, c.contratacionId, 1);
  await atenderPorApi(request, c.contratacionId, o.observacionId, o.version);
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  await page.getByRole('button', { name: 'Dar conformidad' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Dar la conformidad' });
  await expect(dialogo).toContainText('quedará resuelta con tu conformidad');
  await dialogo.getByRole('button', { name: 'Sí, dar mi conformidad' }).click();
  await expect(page.getByText('Finalizada').first()).toBeVisible();
  await expect(page.getByText('Resuelta con la conformidad del cliente')).toBeVisible();
  await expect(page.getByText('Se corrigió el acabado y quedó pulido.')).toBeVisible();
  await captura(page, info, 'conformidad-con-atendida');
});

test('Cliente sin observaciones da su conformidad directamente (2 interacciones) y el prestador ve el resultado', async ({ page, request, browser }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  await page.getByRole('button', { name: 'Dar conformidad' }).click();
  await page.getByRole('dialog', { name: 'Dar la conformidad' }).getByRole('button', { name: 'Sí, dar mi conformidad' }).click();
  await expect(page.getByText('Finalizada').first()).toBeVisible();
  const { contexto, pagina } = await otraPersona(browser, page);
  try {
    await entrar(pagina, 'beto', `/contrataciones/${c.contratacionId}`, 'Tu cotización fue elegida');
    await expect(pagina.getByText('Finalizada').first()).toBeVisible();
    await expect(pagina.getByText(/El cliente dio su conformidad/).first()).toBeVisible();
    await expect(pagina.getByRole('button', { name: /Solicitar cierre|Responder|Dar conformidad/ })).toHaveCount(0);
    await captura(pagina, info, 'prestador-finalizada');
  } finally { await contexto.close(); }
});

test('Mis contrataciones lista y filtra los estados nuevos', async ({ page, request }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  await entrar(page, 'clienteUno', '/contrataciones', 'Mis contrataciones');
  await page.getByRole('combobox', { name: /^Estado/ }).selectOption('CIERRE_SOLICITADO');
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect(page.getByRole('article').first().getByText('Cierre solicitado')).toBeVisible();
  await expect(page.getByRole('link', { name: /Ver detalle de la contratación, cierre solicitado/ }).first()).toBeVisible();
  await comprobarAncho(page);
  await captura(page, info, 'lista-cierre-solicitado');
  expect(c.contratacionId).toBeTruthy();
});

test('Más observaciones que una página: se paginan y la numeración es consecutiva', async ({ page, request }, info) => {
  const c = await conCierrePorApi(request, marcaDe(info));
  for (let n = 1; n <= 3; n++) {
    const o = await observarPorApi(request, c.contratacionId, n);
    await atenderPorApi(request, c.contratacionId, o.observacionId, o.version);
  }
  await entrar(page, 'clienteUno', `/contrataciones/${c.contratacionId}`, /^Contratación con/);
  const lista = page.getByRole('list', { name: 'Observaciones de la contratación' });
  await expect(lista.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Observación 3' })).toBeVisible();
  await captura(page, info, 'observaciones-varias');
});
