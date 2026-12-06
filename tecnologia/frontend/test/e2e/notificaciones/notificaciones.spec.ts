import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { conMenu } from '../../soporte/menu-principal.js';
import { cuenta } from '../solicitudes-cotizaciones/apoyo.js';
import { captura, comprobarAncho, confirmadaPorApi, entrar, marcaDe, mensajesDe, seleccionadaPorApi, textoDeMensaje } from './apoyo.js';

// US1 a US5 · Bandeja de avisos con la aplicación real (API, PostgreSQL, proceso de envío y Mailpit): campana con contador, aviso que requiere respuesta, marcado de lectura,
// filtro «Sin leer», correo genérico sin datos privados y estados de error, vacío y paginación. A 360, 768 y 1366 px.

const nombreContado = /^Avisos, ([0-9]+|más de 99) sin leer$/;
/** Contador de la campana: `Infinity` cuando dice «más de 99» (las cuentas de prueba acumulan avisos de todas las suites y el contador se acota a 99+). */
const contadorDe = async (page: Page): Promise<number> => {
  const nombre = (await page.getByRole('link', { name: /^Avisos/ }).first().getAttribute('aria-label')) ?? '';
  if (/ninguno/.test(nombre)) return 0;
  if (/más de 99/.test(nombre)) return Infinity;
  return Number(/([0-9]+) sin leer/.exec(nombre)?.[1] ?? NaN);
};

test('Prestador: la campana cuenta el aviso, la bandeja lo destaca con su plazo, «Responder» abre la contratación y el aviso queda leído; el correo llega sin datos privados', async ({ page, request }, info) => {
  // Mailpit descarta mensajes antiguos al llegar a su tope: el correo nuevo se reconoce por su identificador, no por la cantidad.
  const previos = new Set((await mensajesDe(request, 'beto')).map(m => m.ID));
  const nuevos = async () => (await mensajesDe(request, 'beto')).filter(m => !previos.has(m.ID));
  const s = await seleccionadaPorApi(request, marcaDe(info));
  await entrar(page, 'beto', '/avisos', /^Avisos$/);
  await expect(page.getByRole('link', { name: nombreContado })).toBeVisible();
  const total = await contadorDe(page); expect(total).toBeGreaterThanOrEqual(1);
  const bloque = page.getByRole('region', { name: 'Requieren tu respuesta' });
  const nuestro = bloque.locator(`article:has(a[href="/contrataciones/${s.contratacionId}"])`);
  await expect(nuestro).toBeVisible(); await expect(nuestro.getByText(/Responde antes del .* · quedan/)).toBeVisible(); await expect(nuestro.getByText('Nuevo')).toBeVisible();
  await captura(page, info, 'bandeja-prestador-con-prioritario');
  await nuestro.getByRole('link', { name: /^Responder/ }).click();
  await expect(page.getByRole('heading', { name: 'Tu cotización fue elegida' })).toBeVisible();
  await page.getByRole('link', { name: /^Avisos/ }).first().click();
  await expect(page.getByRole('heading', { name: /^Avisos$/ })).toBeVisible();
  if (Number.isFinite(total)) await expect.poll(async () => contadorDe(page), { message: 'abrir el aviso lo marca como leído' }).toBe(total - 1);
  await expect(page.getByRole('region', { name: 'Requieren tu respuesta' }).locator(`article:has(a[href="/contrataciones/${s.contratacionId}"])`).getByText('Nuevo')).toHaveCount(0);

  // El correo genérico llegó a Mailpit: sin precio, sin nombres, sin identificadores, con el enlace a la bandeja.
  await expect.poll(async () => (await nuevos()).length, { timeout: 30_000, message: 'el correo del aviso llega a Mailpit' }).toBeGreaterThan(0);
  const ultimo = (await nuevos())[0]!;
  expect(ultimo.Subject).toBe('WasiMaki: tienes un aviso nuevo');
  const texto = await textoDeMensaje(request, ultimo.ID);
  expect(texto).toContain('/avisos'); expect(texto).not.toMatch(/S\/|1200|clienteUno|Beto|[0-9a-f]{8}-[0-9a-f]{4}-/i); expect(texto).not.toContain(s.contratacionId);
});

test('Cliente: marcar como leído baja el contador, se anuncia y el filtro «Sin leer» muestra solo lo pendiente', async ({ page, request }, info) => {
  await confirmadaPorApi(request, marcaDe(info));
  await entrar(page, 'clienteUno', '/avisos', /^Avisos$/);
  await expect(page.getByRole('link', { name: nombreContado })).toBeVisible();
  const total = await contadorDe(page); expect(total).toBeGreaterThanOrEqual(1);
  const primero = page.getByRole('article').first();
  await expect(primero.getByText('Nuevo')).toBeVisible();
  await primero.getByRole('button', { name: /^Marcar como leído/ }).click();
  await expect(page.getByText('Aviso marcado como leído.')).toHaveCount(1);
  await expect(primero.getByText('Nuevo')).toHaveCount(0); await expect(primero.getByRole('button', { name: /^Marcar como leído/ })).toHaveCount(0);
  if (Number.isFinite(total)) await expect.poll(async () => contadorDe(page)).toBe(total - 1);
  await page.getByRole('button', { name: /^Sin leer/ }).click();
  await expect(page.getByRole('button', { name: /^Sin leer/ })).toHaveAttribute('aria-pressed', 'true');
  if (total - 1 === 0) await expect(page.getByText('No tienes avisos sin leer.')).toBeVisible();
  else { await expect(page.getByRole('article').first().getByText('Nuevo')).toBeVisible(); await expect(page.locator('article[data-leido="true"]')).toHaveCount(0); }
  await captura(page, info, 'bandeja-cliente-sin-leer'); await comprobarAncho(page);
});

test('Sin sesión no hay campana ni bandeja: se pide iniciar sesión, y al cerrarla el contador desaparece', async ({ page }) => {
  await page.goto('/avisos');
  await expect(page.getByRole('link', { name: /^Avisos/ })).toHaveCount(0);
  await expect(page.getByLabel('Correo', { exact: true })).toBeVisible();
  await entrar(page, 'clienteUno', '/avisos', /^Avisos$/);
  await expect(page.getByRole('link', { name: /^Avisos/ })).toBeVisible();
  const cerrar = page.getByRole('button', { name: 'Cerrar sesión' }); await conMenu(page, cerrar); await cerrar.click();
  await expect(page.getByRole('link', { name: /^Avisos/ })).toHaveCount(0);
  await expect(page.getByText(/[0-9]+ sin leer/)).toHaveCount(0);
});

test('Estados de la bandeja: error con reintento, vacío y «Cargar más» con cursor (respuestas simuladas sobre la aplicación real)', async ({ page }, info) => {
  const aviso = (n: number) => ({ avisoId: `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, tipo: 'CIERRE_SOLICITADO', familia: 'SEGUIMIENTO', titulo: `Aviso simulado ${n}`, mensaje: 'Mensaje de prueba.',
    creadoEn: new Date(Date.UTC(2031, 2, 10, 14, 0, 60 - n)).toISOString(), leido: n % 2 === 0, leidoEn: null, enlace: '/contrataciones', requiereRespuesta: null });
  // En desarrollo React ejecuta cada efecto dos veces: la primera respuesta se descarta por obsoleta. Por eso el fallo se activa y se quita con una bandera, no por número de llamada.
  let fallar = true;
  await page.route('**/api/v1/avisos?**', async ruta => {
    const url = new URL(ruta.request().url());
    if (fallar) return ruta.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ codigo: 'DEPENDENCIA_NO_DISPONIBLE', mensaje: 'detalle interno que no debe verse' }) });
    if (url.searchParams.get('cursor') === 'pagina_2') return ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ avisos: [aviso(21), aviso(22), aviso(23)], siguienteCursor: null }) });
    return ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ avisos: Array.from({ length: 20 }, (_, i) => aviso(i + 1)), siguienteCursor: 'pagina_2' }) });
  });
  await entrar(page, 'clienteDos', '/avisos', /^Avisos$/);
  const alerta = page.getByRole('alert'); await expect(alerta).toContainText('No se pudieron cargar tus avisos'); await expect(alerta).not.toContainText('detalle interno');
  await captura(page, info, 'bandeja-error'); await comprobarAncho(page);
  fallar = false; await alerta.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByRole('heading', { name: 'Aviso simulado 1', exact: true })).toBeVisible(); await expect(page.getByRole('article')).toHaveCount(20);
  await page.getByRole('button', { name: 'Cargar más' }).click();
  await expect(page.getByRole('article')).toHaveCount(23); await expect(page.getByRole('button', { name: 'Cargar más' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Aviso simulado 23' })).toBeVisible();
  await captura(page, info, 'bandeja-paginada'); await comprobarAncho(page);
  await page.unroute('**/api/v1/avisos?**');
  await page.route('**/api/v1/avisos?**', ruta => ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ avisos: [], siguienteCursor: null }) }));
  await page.getByRole('button', { name: /^Sin leer/ }).click();
  await expect(page.getByText('Todo al día')).toBeVisible(); await expect(page.getByText('No tienes avisos sin leer.')).toBeVisible();
  await captura(page, info, 'bandeja-vacia'); await comprobarAncho(page);
});

// T053 · Errores y permisos con la API real: las respuestas 401 y 404 las produce el servidor; la prueba solo cambia lo que el navegador le envía.

test('Sesión vencida: la API responde 401, la aplicación retira campana, bandeja y avisos, pide iniciar sesión y la bandeja vuelve a cargar al entrar de nuevo', async ({ page }, info) => {
  await entrar(page, 'clienteDos', '/avisos', /^Avisos$/);
  await expect(page.getByRole('link', { name: /^Avisos/ }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Avisos$/ })).toBeVisible();
  // El servidor deja de reconocer la sesión: cada petición de avisos viaja con un token que ninguna sesión posee (el 401 es el de la API, no una respuesta simulada).
  await page.route('**/api/v1/avisos**', ruta => ruta.continue({ headers: { ...ruta.request().headers(), authorization: `Bearer ${'x'.repeat(43)}` } }));
  const rechazo = page.waitForResponse(r => /\/api\/v1\/avisos/.test(r.url()) && r.status() === 401);
  await page.getByRole('button', { name: /^Sin leer/ }).click();
  const respuesta = await rechazo;
  expect(typeof (await respuesta.json() as { codigo?: unknown }).codigo).toBe('string');
  // La sesión se invalida: aparece el acceso, sin campana ni avisos de la persona en pantalla.
  await expect(page.getByLabel('Correo', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Avisos/ })).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByText(/[0-9]+ sin leer/)).toHaveCount(0);
  await captura(page, info, 'sesion-vencida-acceso'); await comprobarAncho(page);
  // Con el formulario que ya está en pantalla se vuelve a entrar y la bandeja funciona. (No se recarga la página: una recarga restauraría la sesión con la cookie de renovación, que sigue vigente.)
  await page.unroute('**/api/v1/avisos**');
  const c = await cuenta('clienteDos');
  await page.getByLabel('Correo', { exact: true }).fill(c.correo); await page.getByLabel('Contraseña', { exact: true }).fill(c.contrasena);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('heading', { name: /^Avisos$/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Avisos/ }).first()).toBeVisible();
});

test('Destino que ya no está disponible: el aviso lleva a una pantalla que aplica su propia regla (404), explica el problema con calma y la bandeja sigue funcionando', async ({ page, request }, info) => {
  const s = await seleccionadaPorApi(request, marcaDe(info));
  await entrar(page, 'beto', '/avisos', /^Avisos$/);
  const bloque = page.getByRole('region', { name: 'Requieren tu respuesta' });
  const nuestro = bloque.locator(`article:has(a[href="/contrataciones/${s.contratacionId}"])`);
  await expect(nuestro).toBeVisible(); await expect(nuestro.getByText('Nuevo')).toBeVisible();
  // La persona ya no tiene acceso al destino: la API responde su 404 real `RECURSO_NO_DISPONIBLE`, pidiendo una contratación que no existe.
  const destino = new RegExp(`/api/v1/contrataciones/${s.contratacionId}(/|\\?|$)`);
  await page.route(destino, ruta => ruta.continue({ url: ruta.request().url().replace(s.contratacionId, randomUUID()) }));
  const noDisponible = page.waitForResponse(r => r.status() === 404 && /\/api\/v1\/contrataciones\//.test(r.url()));
  await nuestro.getByRole('link', { name: /^Responder/ }).click();
  expect((await (await noDisponible).json() as { codigo: string }).codigo).toBe('RECURSO_NO_DISPONIBLE');
  await expect(page.getByRole('heading', { name: 'Contratación no disponible' })).toBeVisible();
  const alerta = page.getByRole('alert').filter({ hasText: 'no está disponible' });
  await expect(alerta).toContainText('Esta contratación o cotización no está disponible. Puede haber cambiado o no corresponderte.');
  await expect(alerta.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  // La pantalla no muestra datos del recurso (la API tampoco los entregó) y ofrece una salida.
  await expect(page.getByText('Tu cotización fue elegida')).toHaveCount(0); await expect(page.getByText(/S\/\s?[0-9]/)).toHaveCount(0);
  await captura(page, info, 'destino-no-disponible'); await comprobarAncho(page);
  // Volver a la bandeja: sigue cargando, y el aviso quedó leído al abrirlo aunque el destino fallara.
  await page.unroute(destino);
  await page.getByRole('link', { name: /^Avisos/ }).first().click();
  await expect(page.getByRole('heading', { name: /^Avisos$/ })).toBeVisible();
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect(page.locator(`article:has(a[href="/contrataciones/${s.contratacionId}"])`).first().getByText('Nuevo')).toHaveCount(0);
  await comprobarAncho(page);
});
