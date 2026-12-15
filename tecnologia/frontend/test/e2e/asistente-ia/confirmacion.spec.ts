/**
 * T016 — Recorrido US1 en navegador con intérprete simulado (CA-IA-01 a CA-IA-08). Datos ficticios; sin Gemini ni servicios externos.
 * El entorno lo prepara `test/soporte/asistente-ia/global-setup.ts`: origen HTTPS 8457 con la CA local de validación y base PostgreSQL desechable.
 */
import { expect, test, type Page, type Request } from '@playwright/test';
import { registrarSensible007 } from '../../soporte/asistente-ia/reportes-seguros.js';

const cuentas = JSON.parse(process.env['E2E_007_CUENTAS'] ?? '{}') as { cliente: string; doble: string; prestador: string };
const clasificaciones = JSON.parse(process.env['E2E_007_CLASIFICACIONES'] ?? '{}') as Record<string, string>;
const contrasena = process.env['E2E_007_CONTRASENA'] ?? '';
/** Descripciones ficticias del simulador (`backend/test/soporte/asistente-ia/respuestas-simuladas.ts` y `servidor-e2e.ts`). */
const casos = {
  muro: 'Quiero levantar un muro de ladrillo',
  multitrabajo: 'Arreglar la tubería, pintar la sala y revisar los enchufes',
  electrica: 'Hay que dar mantenimiento a la instalación eléctrica',
  insuficiente: 'Necesito que vengan a reparar',
  sinClasificacion: 'Quiero adiestrar a mi perro',
  inactivas: 'Trabajo en una rama retirada del catálogo',
  sinResultados: 'Pintar la fachada',
  lenta: 'Revisar con calma las goteras del techo',
} as const;
const textos = {
  aclaracion: 'Indique qué trabajo necesita: por ejemplo, qué desea construir, reparar o mantener. También puede usar los filtros de búsqueda.',
  sinClasificacion: 'No pudimos sugerir una clasificación del catálogo. Corrija la descripción o use los filtros de búsqueda.',
  criterioNoVigente: 'El criterio sugerido dejó de estar disponible en el catálogo. Revise su descripción o elija los filtros manualmente.',
};

async function control(accion: 'desactivar' | 'activar', id: string) {
  const r = await fetch(`http://127.0.0.1:8458/${accion}?id=${encodeURIComponent(id)}`, { method: 'POST', headers: { Authorization: `Bearer ${process.env['E2E_007_CONTROL']}` } });
  expect(r.status).toBe(204);
}

/** Registra las peticiones asistidas de la página, para comprobar que no hay ninguna antes del gesto ni interpretaciones al confirmar o paginar. */
function contarAsistidas(page: Page) {
  const peticiones: Request[] = [];
  page.on('request', r => { if (r.url().includes('/api/v1/busquedas/')) peticiones.push(r); });
  return {
    interpretaciones: () => peticiones.filter(r => r.url().endsWith('/busquedas/interpretacion')).length,
    confirmaciones: () => peticiones.filter(r => r.url().endsWith('/busquedas/confirmacion')),
  };
}

async function entrar(page: Page, correo: string) {
  await page.goto('/acceso');
  await page.getByLabel('Correo').fill(correo);
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL('**/cuenta');
}
async function buscar(page: Page) {
  await page.goto('/buscar');
  await expect(page.getByRole('heading', { name: 'Buscar servicios y prestadores' })).toBeVisible();
  await expect(page.getByText(/\d+ resultados?/).first()).toBeVisible();
}
async function cerrarSesion(page: Page) {
  const menu = page.getByRole('button', { name: 'Menú' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL('**/acceso');
}
const panel = (page: Page) => page.getByRole('region', { name: 'Describa lo que necesita' });
async function pedir(page: Page, descripcion: string) {
  registrarSensible007(descripcion);
  await panel(page).getByLabel('Descripción del trabajo').fill(descripcion);
  await panel(page).getByRole('button', { name: 'Sugerir clasificación' }).click();
}
const titulos = (page: Page) => page.getByRole('list', { name: 'Resultados' }).getByRole('heading').allTextContents();
const sinDesbordeHorizontal = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

test('CA-IA-01 y CA-IA-04 caso claro: cero consultas antes del gesto, confirmación explícita con filtros manuales y equivalencia con la búsqueda manual', async ({ page }) => {
  const asistidas = contarAsistidas(page);
  await entrar(page, cuentas.cliente);
  await buscar(page);
  await expect(panel(page).getByText(/servicio externo de inteligencia artificial/)).toBeVisible();
  expect(asistidas.interpretaciones()).toBe(0);
  expect(asistidas.confirmaciones()).toHaveLength(0);
  // Zona y disponibilidad las elige la persona; la descripción no las fija.
  await page.getByLabel('Zona de atención').selectOption('carmen-alto');
  await page.getByLabel('Disponibilidad declarada').selectOption('false');
  await pedir(page, casos.muro);
  const opcion = panel(page).getByRole('radio', { name: /Construcción › Albañilería/ });
  await expect(opcion).toBeChecked();
  await expect(panel(page).getByText('Se combinará con: servicios · zona: Carmen Alto · disponibilidad declarada: no disponible.')).toBeVisible();
  expect(asistidas.interpretaciones()).toBe(1);
  expect(asistidas.confirmaciones()).toHaveLength(0);
  await sinDesbordeHorizontal(page);
  await panel(page).getByRole('button', { name: 'Aplicar a la búsqueda' }).click();
  await expect(page.getByRole('group', { name: 'Criterio sugerido aplicado' })).toContainText('Construcción › Albañilería');
  await expect.poll(() => titulos(page)).toEqual(['Muro ficticio de ladrillo']);
  const confirmacion = asistidas.confirmaciones()[0]!;
  expect(confirmacion.postDataJSON()).toEqual({ tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: clasificaciones['albanileria'] }, distrito: 'carmen-alto', disponibilidad: false, pagina: 1, tamano: 20 });
  expect(confirmacion.headers()['idempotency-key']).toBeUndefined();
  const asistido = await titulos(page);
  // La misma consulta por la vía manual de 002 devuelve lo mismo.
  await page.getByRole('button', { name: 'Quitar criterio sugerido' }).click();
  // Corrección 002 P0/P1: la subcategoría se elige en cascada: Categoría y luego «Subcategoría (especialidad)»; en servicios viaja como `categoria` de la subcategoría (equivalencia con la 007).
  await page.getByLabel(/^Categoría/).selectOption({ label: 'Construcción' });
  await page.getByRole('form', { name: 'Filtros de búsqueda' }).getByLabel('Subcategoría (especialidad)').selectOption({ label: 'Albañilería' });
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect.poll(() => titulos(page)).toEqual(asistido);
  expect(asistidas.interpretaciones()).toBe(1);
  await sinDesbordeHorizontal(page);
});

test('CA-IA-02 multitrabajo: hasta tres alternativas del catálogo, una selección y paginación sin nuevas interpretaciones', async ({ page }) => {
  const asistidas = contarAsistidas(page);
  await entrar(page, cuentas.cliente);
  await buscar(page);
  await pedir(page, casos.multitrabajo);
  const grupo = panel(page).getByRole('group', { name: 'Clasificación sugerida' });
  await expect(grupo.getByRole('radio')).toHaveCount(3);
  await expect(grupo).toContainText('Plomería'); await expect(grupo).toContainText('Pintura'); await expect(grupo).toContainText('Electricidad');
  await panel(page).getByRole('button', { name: 'Aplicar a la búsqueda' }).click();
  await expect(panel(page).getByText('Elija una de las clasificaciones sugeridas.')).toBeVisible();
  expect(asistidas.confirmaciones()).toHaveLength(0);
  await grupo.getByRole('radio', { name: /Plomería/ }).check();
  await panel(page).getByRole('button', { name: 'Aplicar a la búsqueda' }).click();
  await expect(page.getByText('24 resultados')).toBeVisible();
  await expect(page.getByText('Página 1 de 2')).toBeVisible();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Página 2 de 2')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Resultados' }).getByRole('article')).toHaveCount(4);
  expect(asistidas.confirmaciones().map(r => (r.postDataJSON() as { pagina: number }).pagina)).toEqual([1, 2]);
  expect(asistidas.interpretaciones()).toBe(1);
  await sinDesbordeHorizontal(page);
});

test('CA-IA-03 y CA-IA-05 texto insuficiente, sin clasificación y sugerencias inválidas: mensajes de WasiMaki y filtros disponibles', async ({ page }) => {
  await entrar(page, cuentas.cliente);
  await buscar(page);
  await pedir(page, casos.insuficiente);
  await expect(panel(page).getByText(textos.aclaracion)).toBeVisible();
  await pedir(page, casos.sinClasificacion);
  await expect(panel(page).getByText(textos.sinClasificacion)).toBeVisible();
  await pedir(page, casos.inactivas);
  await expect(panel(page).getByText(textos.sinClasificacion)).toBeVisible();
  await expect(panel(page).getByRole('radio')).toHaveCount(0);
  // Los filtros manuales siguen operables.
  await panel(page).getByRole('button', { name: 'Usar los filtros' }).click();
  await expect(page.getByLabel(/^Categoría/)).toBeFocused();
  await page.getByLabel('Zona de atención').selectOption('ayacucho');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText(/\d+ resultados?/).first()).toBeVisible();
});

test('CA-IA-06 una alternativa desactivada antes de confirmar no se ejecuta ni se amplía la búsqueda', async ({ page }) => {
  const asistidas = contarAsistidas(page);
  await entrar(page, cuentas.cliente);
  await buscar(page);
  await pedir(page, casos.electrica);
  await expect(panel(page).getByRole('radio', { name: /Electricidad/ })).toBeChecked();
  await control('desactivar', clasificaciones['electricidad']!);
  try {
    await panel(page).getByRole('button', { name: 'Aplicar a la búsqueda' }).click();
    await expect(page.getByRole('alert')).toHaveText(textos.criterioNoVigente);
    await expect(page.getByRole('list', { name: 'Resultados' })).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Criterio sugerido aplicado' })).toContainText('Criterio sugerido no disponible');
    expect(asistidas.confirmaciones()).toHaveLength(1);
  } finally {
    await control('activar', clasificaciones['electricidad']!);
  }
});

test('CA-IA-07 cero coincidencias confirmadas se informan sin inventar oferta ni relajar filtros', async ({ page }) => {
  await entrar(page, cuentas.cliente);
  await buscar(page);
  await pedir(page, casos.sinResultados);
  await expect(panel(page).getByRole('radio', { name: /Pintura/ })).toBeChecked();
  await panel(page).getByRole('button', { name: 'Aplicar a la búsqueda' }).click();
  await expect(page.getByText('No hay coincidencias para esos criterios. Ajuste los filtros e intente de nuevo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quitar filtros' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Resultados' })).toHaveCount(0);
});

test('CA-IA-08 una respuesta en vuelo durante el cierre de sesión no se aplica a la cuenta siguiente', async ({ page }) => {
  const respuestas: string[] = [];
  page.on('response', r => { if (r.url().endsWith('/busquedas/interpretacion')) respuestas.push(String(r.status())); });
  page.on('requestfailed', r => { if (r.url().endsWith('/busquedas/interpretacion')) respuestas.push('cancelada'); });
  await entrar(page, cuentas.cliente);
  await buscar(page);
  await pedir(page, casos.lenta);
  await expect(panel(page).getByText(/Preparando una sugerencia/)).toBeVisible();
  await cerrarSesion(page);
  await entrar(page, cuentas.doble);
  await buscar(page);
  // La simulación tarda 4 s: se espera a que la respuesta anterior haya llegado o se haya cancelado.
  await expect.poll(() => respuestas.length, { timeout: 10_000 }).toBe(1);
  await page.waitForTimeout(500);
  await expect(panel(page).getByLabel('Descripción del trabajo')).toHaveValue('');
  await expect(panel(page).getByRole('group', { name: 'Clasificación sugerida' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Criterio sugerido aplicado' })).toHaveCount(0);
  await expect(page.getByText(/\d+ resultados?/).first()).toBeVisible();
});

test('FR-710 sin sesión o sin perfil cliente no se ofrece la asistencia y la búsqueda manual funciona', async ({ page }) => {
  const asistidas = contarAsistidas(page);
  await buscar(page);
  await expect(panel(page).getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
  await expect(panel(page).getByLabel('Descripción del trabajo')).toHaveCount(0);
  await entrar(page, cuentas.prestador);
  await buscar(page);
  await expect(panel(page).getByRole('link', { name: 'Habilitar perfil cliente' })).toBeVisible();
  await expect(panel(page).getByLabel('Descripción del trabajo')).toHaveCount(0);
  await page.getByLabel('Zona de atención').selectOption('ayacucho');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText(/\d+ resultados?/).first()).toBeVisible();
  expect(asistidas.interpretaciones()).toBe(0);
  expect(asistidas.confirmaciones()).toHaveLength(0);
  await sinDesbordeHorizontal(page);
});

test('INC-007-05 · especialidad con dos servicios del mismo profesional, cambio de pestaña y limpieza', async ({ page }, info) => {
  const asistidas = contarAsistidas(page);
  await entrar(page, cuentas.cliente);
  await buscar(page);
  await page.getByLabel('Zona de atención').selectOption('carmen-alto');
  await page.getByLabel('Disponibilidad declarada').selectOption('false');
  await pedir(page, 'Busco un albañil que sepa levantar muros');
  await expect(panel(page).getByRole('radio', { name: /Construcción › Albañilería/ })).toBeChecked();
  await panel(page).getByRole('button', { name: 'Aplicar a la búsqueda' }).click();

  const comprobar = async (nombre: string, captura?: string) => {
    await expect.poll(() => titulos(page)).toEqual([nombre]);
    await expect(page.getByRole('group', { name: 'Criterio sugerido aplicado' })).toContainText('Construcción › Albañilería');
    await sinDesbordeHorizontal(page);
    if (captura && process.env['CONSERVAR_TRAZAS_007'] === '1') {
      await page.screenshot({ path: info.outputPath(captura + '.png'), fullPage: true, animations: 'disabled',
        mask: [panel(page).getByLabel('Descripción del trabajo')] });
    }
  };
  await comprobar('Muro ficticio de ladrillo', 'servicios');
  await page.getByRole('radio', { name: 'Prestadores', exact: true }).check();
  await comprobar('Oferta ficticia Carmen Alto', 'prestadores');
  await page.getByRole('radio', { name: 'Servicios', exact: true }).check();
  await comprobar('Muro ficticio de ladrillo');
  expect(asistidas.confirmaciones().map(r => r.postDataJSON())).toEqual(['servicios', 'prestadores', 'servicios'].map(tipo => ({
    tipo, criterio: { filtro: 'especialidad', clasificacionId: clasificaciones['albanileria'] },
    distrito: 'carmen-alto', disponibilidad: false, pagina: 1, tamano: 20,
  })));
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(page.getByRole('group', { name: 'Criterio sugerido aplicado' })).toHaveCount(0);
  await expect(page.getByLabel('Zona de atención')).toHaveValue('');
  await expect(page.getByLabel('Disponibilidad declarada')).toHaveValue('');
  await expect(page.getByRole('list', { name: 'Resultados' }).getByRole('article')).toHaveCount(20);
  expect(asistidas.interpretaciones()).toBe(1);
  expect(asistidas.confirmaciones()).toHaveLength(3);
});
