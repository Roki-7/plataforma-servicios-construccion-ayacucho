/**
 * T032 · CA-IA-15 y CA-IA-13 en navegador (nueve combinaciones de navegador y ancho) con intérprete simulado y datos ficticios; sin Gemini ni red externa.
 * Cubre recorrido completo por teclado, foco visible, etiquetas y descripciones accesibles, anuncio de estados, confirmación explícita, ausencia de desborde
 * y de solapamientos, y el bloqueo de privacidad: aviso antes del envío, dato dudoso ficticio bloqueado con cero llamadas al intérprete, guía de corrección,
 * corrección y nuevo gesto explícito con los filtros manuales disponibles. La comprobación con lector de pantalla es manual (quickstart, T037).
 */
import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { registrarSensible007 } from '../../soporte/asistente-ia/reportes-seguros.js';

const cuentas = JSON.parse(process.env['E2E_007_CUENTAS'] ?? '{}') as { cliente: string; doble: string; prestador: string };
const contrasena = process.env['E2E_007_CONTRASENA'] ?? '';
const casos = { electrica: 'Hay que dar mantenimiento a la instalación eléctrica', multitrabajo: 'Arreglar la tubería, pintar la sala y revisar los enchufes',
  dudoso: 'Coordinar con Rosa para pintar la fachada', corregido: 'Pintar la fachada' } as const;
const avisoEnvio = 'Al pedir una sugerencia, su descripción se envía a un servicio externo de inteligencia artificial.';
const datosARetirar = ['Nombres y apellidos', 'Teléfonos o números de celular', 'Direcciones exactas', 'Correos electrónicos', 'Documentos de identidad'];

async function control(ruta: string, metodo: 'GET' | 'POST' = 'POST') {
  const r = await fetch(`http://127.0.0.1:8458${ruta}`, { method: metodo, headers: { Authorization: `Bearer ${process.env['E2E_007_CONTROL']}` } });
  expect(r.ok).toBe(true);
  return metodo === 'GET' ? r.json() as Promise<{ llamadas: number }> : undefined;
}
const llamadas = async () => (await control('/estado', 'GET'))!.llamadas;
test.beforeEach(async () => { await control('/restablecer'); });
test.afterAll(async () => { await control('/restablecer'); });

function interpretaciones(page: Page) {
  const peticiones: Request[] = [];
  page.on('request', r => { if (r.url().endsWith('/api/v1/busquedas/interpretacion')) peticiones.push(r); });
  return () => peticiones.length;
}
async function entrar(page: Page) {
  await page.goto('/acceso');
  await page.getByLabel('Correo').fill(cuentas.cliente);
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL('**/cuenta');
}
const panel = (page: Page) => page.getByRole('region', { name: 'Describa lo que necesita' });
const campo = (page: Page) => panel(page).getByLabel('Descripción del trabajo');
const filtros = (page: Page) => page.getByRole('form', { name: 'Filtros de búsqueda' });
async function buscar(page: Page) {
  await page.goto('/buscar');
  await expect(page.getByRole('heading', { name: 'Buscar servicios y prestadores' })).toBeVisible();
  await expect(page.getByText(/\d+ resultados?/).first()).toBeVisible();
  await expect(campo(page)).toBeVisible();
}
async function escribir(page: Page, texto: string) { registrarSensible007(texto); await campo(page).fill(texto); }

/** El elemento enfocado muestra un indicador visible: contorno de al menos 2 px o sombra de foco. */
async function focoVisible(destino: Locator) {
  const estilo = await destino.evaluate(el => {
    const s = getComputedStyle(el);
    return { activo: document.activeElement === el, contorno: s.outlineStyle !== 'none' ? parseFloat(s.outlineWidth) : 0, sombra: s.boxShadow };
  });
  expect(estilo.activo).toBe(true);
  expect(estilo.contorno >= 2 || (estilo.sombra !== 'none' && estilo.sombra !== '')).toBe(true);
}
/** Avanza con Tab hasta que el foco llegue al destino (máximo `limite` pulsaciones), sin usar el ratón. */
async function tabularHasta(page: Page, destino: Locator, limite = 80) {
  for (let i = 0; i < limite; i++) {
    if (await destino.evaluate(el => document.activeElement === el)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('El destino no es alcanzable con el teclado.');
}
async function sinDesborde(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  // Ningún control visible del panel se solapa con otro ni sale del panel.
  const solapes = await panel(page).evaluate(region => {
    const caja = region.getBoundingClientRect();
    const controles = [...region.querySelectorAll<HTMLElement>('textarea, button, label, [role="alert"], [role="status"] > *, legend, .p007-aviso-envio')]
      .filter(el => el.offsetParent !== null).map(el => ({ el, r: el.getBoundingClientRect() })).filter(x => x.r.width > 0 && x.r.height > 0);
    const fuera = controles.filter(x => x.r.left < caja.left - 1 || x.r.right > caja.right + 1).length;
    let cruzados = 0;
    for (let i = 0; i < controles.length; i++) for (let j = i + 1; j < controles.length; j++) {
      const a = controles[i]!; const b = controles[j]!;
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left); const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 1 && y > 1) cruzados++;
    }
    return { fuera, cruzados };
  });
  expect(solapes).toEqual({ fuera: 0, cruzados: 0 });
}

test('CA-IA-15 · recorrido completo por teclado con foco visible, anuncio de la propuesta y confirmación explícita', async ({ page }) => {
  await entrar(page); await buscar(page);
  const contar = interpretaciones(page);
  await tabularHasta(page, campo(page));
  await focoVisible(campo(page));
  registrarSensible007(casos.electrica);
  await page.keyboard.type(casos.electrica);
  await page.keyboard.press('Tab');
  const sugerir = panel(page).getByRole('button', { name: 'Sugerir clasificación' });
  await focoVisible(sugerir);
  expect(contar()).toBe(0);
  await page.keyboard.press('Enter');
  // El estado se anuncia en la región viva y el foco no se pierde mientras se espera ni al llegar la propuesta.
  await expect(panel(page).getByRole('status')).toHaveText('Hay una clasificación sugerida.');
  await expect(sugerir).toBeFocused();
  const opcion = panel(page).getByRole('radio', { name: /Electricidad/ });
  await expect(opcion).toBeChecked();
  await tabularHasta(page, opcion, 6);
  await focoVisible(opcion);
  const aplicar = panel(page).getByRole('button', { name: 'Aplicar a la búsqueda' });
  await tabularHasta(page, aplicar, 6);
  await focoVisible(aplicar);
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Criterio sugerido aplicado|Electricidad/).first()).toBeVisible();
  expect(contar()).toBe(1);
  await sinDesborde(page);
});

test('CA-IA-15 · etiquetas, descripciones y regiones vivas del panel; varias alternativas en un grupo con leyenda, sin desborde', async ({ page }) => {
  await entrar(page); await buscar(page);
  await expect(campo(page)).toHaveAccessibleDescription(new RegExp(avisoEnvio.replace(/[.]/g, '\\.')));
  await expect(panel(page).getByRole('form', { name: 'Sugerencia de clasificación' })).toBeVisible();
  const estado = panel(page).locator('[role="status"]');
  await expect(estado).toHaveAttribute('aria-live', 'polite');
  await expect(panel(page).getByRole('button', { name: 'Usar los filtros' })).toBeVisible();
  await sinDesborde(page);
  await escribir(page, casos.multitrabajo);
  await panel(page).getByRole('button', { name: 'Sugerir clasificación' }).click();
  const grupo = panel(page).getByRole('group', { name: 'Clasificación sugerida' });
  await expect(grupo.getByRole('radio')).toHaveCount(3);
  await expect(estado).toHaveText('Hay 3 clasificaciones sugeridas. Elija una.');
  // Aplicar sin elegir: el error se asocia al grupo y la búsqueda no cambia.
  await panel(page).getByRole('button', { name: 'Aplicar a la búsqueda' }).click();
  await expect(grupo).toHaveAccessibleDescription('Elija una de las clasificaciones sugeridas.');
  await sinDesborde(page);
  await expect(filtros(page).getByLabel('Zona de atención')).toBeEnabled();
});

test('CA-IA-13 · aviso antes del envío, dato dudoso ficticio bloqueado sin llamar al intérprete, guía de corrección y nuevo gesto explícito', async ({ page }) => {
  await entrar(page); await buscar(page);
  const contar = interpretaciones(page);
  // El aviso de tratamiento es visible y forma parte de la descripción del campo antes de cualquier envío.
  await expect(panel(page).getByText(avisoEnvio)).toBeVisible();
  expect(contar()).toBe(0);
  const antes = await llamadas();
  await escribir(page, casos.dudoso);
  await panel(page).getByRole('button', { name: 'Sugerir clasificación' }).click();
  const alerta = panel(page).getByRole('alert');
  await expect(alerta).toContainText('parece incluir datos personales');
  await expect(alerta.getByRole('listitem')).toHaveText(datosARetirar);
  await expect(alerta).not.toContainText('Rosa');
  // El servidor bloqueó antes del intérprete: el simulador no recibió la descripción.
  expect([contar(), (await llamadas()) - antes]).toEqual([1, 0]);
  await expect(campo(page)).toBeFocused();
  await expect(campo(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(campo(page)).toHaveAccessibleDescription(/Documentos de identidad/);
  await sinDesborde(page);
  // Los filtros manuales siguen disponibles durante la corrección.
  await expect(filtros(page).getByLabel('Zona de atención')).toBeEnabled();
  await escribir(page, casos.corregido);
  await expect(campo(page)).not.toHaveAttribute('aria-invalid', 'true');
  // Corregir no envía nada: hace falta un gesto nuevo.
  await page.waitForTimeout(300);
  expect(contar()).toBe(1);
  await panel(page).getByRole('button', { name: 'Sugerir clasificación' }).click();
  await expect(panel(page).getByRole('radio', { name: /Pintura/ })).toBeChecked();
  expect([contar(), (await llamadas()) - antes]).toEqual([2, 1]);
  await expect(panel(page).getByRole('alert')).toHaveCount(0);
});
