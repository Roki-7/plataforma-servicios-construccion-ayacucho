import { expect, type Page, type TestInfo } from '@playwright/test';
import { captura, comprobarAncho } from './apoyo.js';

// Auditoría de accesibilidad compartida por las suites de la 003 y de la 004: comprobaciones propias sobre la aplicación real, sin librerías externas.
export interface Hallazgos { sinNombre: string[]; sinFoco: string[]; contraste: string[]; atrapado: boolean; paradas: number }

/** Auditoría en el navegador. Devuelve solo hallazgos (elementos, nunca contenido personal). */
export async function auditar(page: Page): Promise<Hallazgos> {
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
export async function recorrerConTeclado(page: Page, maximo = 40): Promise<{ sinFoco: string[]; paradas: number; atrapado: boolean }> {
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); window.scrollTo(0, 0); });
  const sinFoco: string[] = []; const vistas = new Set<string>(); let paradas = 0; let atrapado = false; let reintentos = 0;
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
    // Con el navegador bajo carga (WebKit) el primer Tab puede salir del documento sin que la página tuviera el foco: se le da el foco y se reintenta, como máximo dos veces, solo mientras no hubo ninguna parada.
    if (info.cuerpo && paradas === 0 && reintentos < 2) { reintentos++; await page.bringToFront(); await page.evaluate(() => window.focus()); continue; }
    if (info.cuerpo) { atrapado = false; break; }                                                 // el foco salió del documento (vuelve al navegador): no hay trampa
    if (vistas.has(info.id)) { break; }                                                           // volvió al principio: el ciclo es completo
    vistas.add(info.id); paradas++;
    if (!info.visible) sinFoco.push(`oculto:${info.id}`);
    if (!info.indicador) sinFoco.push(`sin indicador:${info.id}`);
  }
  if (paradas >= maximo) atrapado = true;
  return { sinFoco, paradas, atrapado };
}

/** `maximoParadas` (por defecto 40) es el tope del recorrido con Tab: las listas que crecen con los datos de prueba acumulados (p. ej. «Mis contrataciones») necesitan uno mayor, como en las pruebas de la 006. */
export async function revisar(page: Page, info: TestInfo, nombre: string, paradasMinimas = 1, maximoParadas = 40) {
  await comprobarAncho(page);                                                                      // sin desplazamiento horizontal general
  const h = await auditar(page);
  expect(h.sinNombre, `${nombre}: elementos interactivos sin nombre accesible`).toEqual([]);
  expect(h.contraste, `${nombre}: texto con contraste insuficiente`).toEqual([]);
  const t = await recorrerConTeclado(page, maximoParadas);
  expect(t.paradas, `${nombre}: el teclado alcanza los controles`).toBeGreaterThanOrEqual(paradasMinimas);
  expect(t.atrapado, `${nombre}: el foco no debe quedar atrapado`).toBe(false);
  expect(t.sinFoco, `${nombre}: cada parada del teclado muestra su foco`).toEqual([]);
  await captura(page, info, `accesibilidad-${nombre}`);
}
