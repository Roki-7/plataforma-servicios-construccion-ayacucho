import { expect, test } from '@playwright/test';
import { captura, definitiva, elegirPorApi, entrar, marcaDe, otraPersona, SesionApi } from './apoyo.js';

// HU12 y HU13 · Recorridos reales de contratación en los nueve proyectos (Chromium, Firefox y WebKit a 360, 768 y 1366 px) sobre el entorno integrado: pila completa, sin
// simulaciones. Cuentas y datos ficticios de la semilla 003. SC-408: elegir exige como máximo 3 interacciones del cliente y confirmar o rechazar, 2 del prestador.

async function preparar(request: Parameters<typeof SesionApi.entrar>[0], etiqueta: string, tipo: object = definitiva()) {
  const cliente = await SesionApi.entrar(request, 'clienteUno');
  const solicitud = await cliente.publicar(`Contratación ${etiqueta}: muro de ladrillo en el patio.`);
  const beto = await SesionApi.entrar(request, 'beto');
  const cotizacion = await beto.cotizar(solicitud.solicitudId, solicitud.versionTrabajo, tipo);
  return { solicitud, cotizacion };
}

test('El cliente elige con 2 interacciones, el prestador confirma con 2 y ambos ven el resultado', async ({ page, request, browser }, info) => {
  const { solicitud, cotizacion } = await preparar(request, marcaDe(info));
  await entrar(page, 'clienteUno', '/solicitudes', 'Mis solicitudes');
  await page.goto(`/solicitudes/${solicitud.solicitudId}/cotizaciones/${cotizacion.cotizacionId}`);

  // Cliente: interacción 1 (abrir) e interacción 2 (confirmar la elección).
  await page.getByRole('button', { name: /^Elegir la cotización de/ }).click();
  const dialogo = page.getByRole('dialog', { name: /^Elegir la cotización de/ });
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByText('24 horas')).toBeVisible();
  await captura(page, info, 'elegir-dialogo');
  await dialogo.getByRole('button', { name: 'Elegir y pedir confirmación' }).click();
  await expect(page.getByRole('heading', { name: /^Contratación con/ })).toBeVisible();
  await expect(page.getByText('Esperando confirmación').first()).toBeVisible();
  await expect(page.getByText(/Esperando que el prestador confirme/)).toBeVisible();
  await captura(page, info, 'cliente-en-confirmacion');

  // Prestador: interacción 1 (abrir la confirmación desde su lista) e interacción 2 (confirmar).
  const { contexto, pagina } = await otraPersona(browser, page);
  try {
    await entrar(pagina, 'beto', '/contrataciones', 'Mis contrataciones');
    const tarjeta = pagina.getByRole('article').filter({ hasText: 'Tu cotización fue elegida' }).first();
    await expect(tarjeta.getByText(/Responde antes del/)).toBeVisible();
    await captura(pagina, info, 'prestador-lista-con-plazo');
    await tarjeta.getByRole('button', { name: 'Confirmar' }).click();
    const confirmar = pagina.getByRole('dialog', { name: 'Confirmar la contratación' });
    await expect(confirmar).toBeVisible();
    await captura(pagina, info, 'prestador-confirmar-dialogo');
    await confirmar.getByRole('button', { name: 'Sí, confirmar' }).click();
    await expect(pagina.getByText('Confirmaste la contratación.').first()).toBeVisible();
    await expect(tarjeta.getByText('Confirmada')).toBeVisible();
    await captura(pagina, info, 'prestador-confirmada');
  } finally { await contexto.close(); }

  // El cliente ve la contratación confirmada, con los términos que revisó, y la solicitud contratada.
  await page.reload();
  await expect(page.getByText('Confirmada').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Términos aceptados' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Historial de la contratación' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText(/próximas funciones/)).toBeVisible();
  await captura(page, info, 'cliente-confirmada');
  await page.goto(`/solicitudes/${solicitud.solicitudId}`);
  await expect(page.getByText(/ya está contratada/)).toBeVisible();
});

test('El prestador rechaza y el cliente puede elegir de nuevo', async ({ page, request, browser }, info) => {
  const { solicitud, cotizacion } = await preparar(request, marcaDe(info));
  const contratacion = await elegirPorApi(request, 'clienteUno', cotizacion.cotizacionId);
  const { contexto, pagina } = await otraPersona(browser, page);
  try {
    await entrar(pagina, 'beto', `/contrataciones/${contratacion.contratacionId}`, 'Tu cotización fue elegida');
    await pagina.getByRole('button', { name: 'Rechazar' }).click();
    await expect(pagina.getByRole('dialog', { name: 'Rechazar la selección' })).toBeVisible();
    await pagina.getByRole('button', { name: 'Sí, rechazar' }).click();
    await expect(pagina.getByText('Rechazaste la selección.').first()).toBeVisible();
    await expect(pagina.getByText('Rechazada').first()).toBeVisible();
    await expect(pagina.getByRole('button', { name: /Confirmar|Rechazar/ })).toHaveCount(0);
  } finally { await contexto.close(); }

  await entrar(page, 'clienteUno', `/solicitudes/${solicitud.solicitudId}/cotizaciones/${cotizacion.cotizacionId}`, /^Cotización de/);
  await expect(page.getByRole('button', { name: /^Elegir la cotización de/ })).toBeVisible();
  await captura(page, info, 'cliente-puede-elegir-de-nuevo');
});

test('El cliente retira una selección pendiente desde Mis contrataciones y el prestador deja de tenerla pendiente', async ({ page, request, browser }, info) => {
  const { cotizacion } = await preparar(request, marcaDe(info));
  const contratacion = await elegirPorApi(request, 'clienteUno', cotizacion.cotizacionId);
  await entrar(page, 'clienteUno', '/contrataciones', 'Mis contrataciones');
  const tarjeta = page.getByRole('article').filter({ has: page.getByRole('link', { name: /Ver detalle de la contratación/ }) }).first();
  await tarjeta.getByRole('button', { name: 'Retirar selección' }).click();
  await expect(page.getByRole('dialog', { name: 'Retirar la selección' })).toBeVisible();
  await page.getByRole('button', { name: 'Sí, retirar la selección' }).click();
  await expect(page.getByText('Retiraste la selección.').first()).toBeVisible();

  const { contexto, pagina } = await otraPersona(browser, page);
  try {
    await entrar(pagina, 'beto', `/contrataciones/${contratacion.contratacionId}`, 'Tu cotización fue elegida');
    await expect(pagina.getByText('Cancelada').first()).toBeVisible();
    await expect(pagina.getByRole('button', { name: /Confirmar|Rechazar/ })).toHaveCount(0);
  } finally { await contexto.close(); }
});

test('Una cotización estimada no se puede elegir y la pantalla explica por qué', async ({ page, request }, info) => {
  const { solicitud, cotizacion } = await preparar(request, marcaDe(info), { tipo: 'ESTIMADA' });
  await entrar(page, 'clienteUno', `/solicitudes/${solicitud.solicitudId}/cotizaciones/${cotizacion.cotizacionId}`, /^Cotización de/);
  await expect(page.getByRole('button', { name: /^Elegir la cotización de/ })).toHaveCount(0);
  await expect(page.getByText('Es una cotización estimada: solo se puede elegir una definitiva.')).toBeVisible();
  await captura(page, info, 'estimada-no-elegible');
});

test('Una cuenta ajena no ve ni puede abrir una contratación que no es suya', async ({ page, request }) => {
  const { cotizacion } = await preparar(request, 'ajena');
  const contratacion = await elegirPorApi(request, 'clienteUno', cotizacion.cotizacionId);
  await entrar(page, 'clienteDos', `/contrataciones/${contratacion.contratacionId}`, 'Contratación no disponible');
  await expect(page.getByRole('alert')).toContainText('no está disponible');
  await expect(page.getByText(/clienteUno|beto|@/)).toHaveCount(0);
});
