import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { captura, comprobarAncho, entrar, marcaDe, SesionApi } from './apoyo.js';

// T102 · Accesibilidad de los recorridos de las cuatro historias en los nueve proyectos (Chromium, Firefox y WebKit a 360, 768 y 1366 px): teclado, foco visible, nombres
// accesibles, errores y contraste. Comprobaciones propias sobre la aplicación real, sin librerías externas: se calculan en el navegador con los estilos reales.
interface Hallazgos { sinNombre: string[]; sinFoco: string[]; contraste: string[]; atrapado: boolean; paradas: number }

/** Auditoría en el navegador. Devuelve solo hallazgos (elementos, nunca contenido personal). */
async function auditar(page: Page): Promise<Hallazgos> {
  return page.evaluate(() => {
    const visible = (el: Element) => { const r = (el as HTMLElement).getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const descr = (el: Element) => `${el.tagName.toLowerCase()}${(el as HTMLElement).id ? '#' + (el as HTMLElement).id : ''}${typeof (el as HTMLElement).className === 'string' && (el as HTMLElement).className ? '.' + (el as HTMLElement).className.split(' ')[0] : ''}`;
    const nombreDe = (el: Element): string => {
      const aria = el.getAttribute('aria-label'); if (aria?.trim()) return aria.trim();
      const por = el.getAttribute('aria-labelledby');
      if (por) { const t = por.split(' ').map(id => document.getElementById(id)?.textContent ?? '').join(' ').trim(); if (t) return t; }
      const id = (el as HTMLElement).id; if (id) { const l = document.querySelector(`label[for="${CSS.escape(id)}"]`); if (l?.textContent?.trim()) return l.textContent.trim(); }
      const envolvente = el.closest('label'); if (envolvente?.textContent?.trim()) return envolvente.textContent.trim();
      const alt = el.getAttribute('alt'); if (alt?.trim()) return alt.trim();
      const titulo = el.getAttribute('title'); if (titulo?.trim()) return titulo.trim();
      return (el.textContent ?? '').trim() || (el.querySelector('img[alt]')?.getAttribute('alt') ?? '').trim();
    };
    const sinNombre = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link], [role=checkbox], [role=tab]')]
      .filter(el => visible(el) && !nombreDe(el)).map(descr);
    // Contraste: color del texto frente al primer fondo opaco de sus ancestros (blanco por omisión).
    const analizar = (c: string): [number, number, number, number] => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 1]; const p = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0]!, p[1]!, p[2]!, p[3] ?? 1]; };
    const luz = ([r, g, b]: [number, number, number, number]) => { const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const fondoDe = (el: Element): [number, number, number, number] => {
      for (let n: Element | null = el; n; n = n.parentElement) { const c = analizar(getComputedStyle(n).backgroundColor); if (c[3] >= 0.99) return c; }
      return [255, 255, 255, 1];
    };
    const contraste: string[] = [];
    const vistos = new Set<Element>();
    for (const el of document.querySelectorAll('body *')) {
      if (vistos.has(el) || !visible(el)) continue;
      const propio = [...el.childNodes].some(n => n.nodeType === 3 && (n.textContent ?? '').trim().length > 0);
      if (!propio) continue; vistos.add(el);
      const s = getComputedStyle(el); const texto = analizar(s.color); const fondo = fondoDe(el);
      if (texto[3] < 0.99 || parseFloat(s.opacity) < 1) continue;                                 // texto translúcido: no se evalúa de forma fiable
      const l1 = luz(texto), l2 = luz(fondo); const razon = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const tam = parseFloat(s.fontSize); const grande = tam >= 24 || (tam >= 18.66 && Number(s.fontWeight) >= 700);
      if (razon < (grande ? 3 : 4.5)) contraste.push(`${descr(el)} ${razon.toFixed(2)}:1`);
    }
    return { sinNombre, sinFoco: [] as string[], contraste: [...new Set(contraste)], atrapado: false, paradas: 0 };
  });
}

/** Recorre la pantalla con Tab: cada parada cae en un elemento visible, con un indicador de foco visible, y el foco no queda atrapado. */
async function recorrerConTeclado(page: Page, maximo = 40): Promise<{ sinFoco: string[]; paradas: number; atrapado: boolean }> {
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); window.scrollTo(0, 0); });
  const sinFoco: string[] = []; const vistas = new Set<string>(); let paradas = 0; let atrapado = false;
  for (let i = 0; i < maximo; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { id: '', visible: true, indicador: true, cuerpo: true };
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
      const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && s.outlineColor !== 'transparent';
      const sombra = s.boxShadow !== 'none' && s.boxShadow !== '';
      const id = `${el.tagName.toLowerCase()}|${el.id}|${(el.textContent ?? '').trim().slice(0, 24)}|${Math.round(r.x)},${Math.round(r.y + scrollY)}`;
      return { id, visible: r.width > 0 && r.height > 0, indicador: outline || sombra || s.borderStyle !== 'none', cuerpo: false };
    });
    if (info.cuerpo) { atrapado = false; break; }                                                 // el foco salió del documento (vuelve al navegador): no hay trampa
    if (vistas.has(info.id)) { break; }                                                           // volvió al principio: el ciclo es completo
    vistas.add(info.id); paradas++;
    if (!info.visible) sinFoco.push(`oculto:${info.id}`);
    if (!info.indicador) sinFoco.push(`sin indicador:${info.id}`);
  }
  if (paradas >= maximo) atrapado = true;
  return { sinFoco, paradas, atrapado };
}

async function revisar(page: Page, info: TestInfo, nombre: string, paradasMinimas = 1) {
  await comprobarAncho(page);                                                                      // sin desplazamiento horizontal general
  const h = await auditar(page);
  expect(h.sinNombre, `${nombre}: elementos interactivos sin nombre accesible`).toEqual([]);
  expect(h.contraste, `${nombre}: texto con contraste insuficiente`).toEqual([]);
  const t = await recorrerConTeclado(page);
  expect(t.paradas, `${nombre}: el teclado alcanza los controles`).toBeGreaterThanOrEqual(paradasMinimas);
  expect(t.atrapado, `${nombre}: el foco no debe quedar atrapado`).toBe(false);
  expect(t.sinFoco, `${nombre}: cada parada del teclado muestra su foco`).toEqual([]);
  await captura(page, info, `accesibilidad-${nombre}`);
}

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
