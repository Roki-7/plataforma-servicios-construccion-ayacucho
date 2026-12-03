import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { cuenta, origen, SesionApi } from '../solicitudes-cotizaciones/apoyo.js';

export { captura, comprobarAncho, entrar, marcaDe, origen, SesionApi } from '../solicitudes-cotizaciones/apoyo.js';

/** Cotización definitiva con todo lo que una contratación necesita: precio, plazo y condiciones de pago. */
export const definitiva = (extra: object = {}) => ({
  tipo: 'DEFINITIVA', alcance: 'Levantar el muro con acabado pulido, incluye retiro de escombros.', precioCentimos: 120000, plazoDias: 5, condicionesPago: '50 % al iniciar y 50 % al entregar.',
  formaCalculo: 'S/ 85 por metro cuadrado', ...extra,
});

export interface ContratacionApi { contratacionId: string; estado: string; version: number }

/** Sesión por la API que además puede elegir una cotización (HU12), para preparar escenarios sin recorrer la interfaz. */
export async function elegirPorApi(request: APIRequestContext, clave: string, cotizacionId: string): Promise<ContratacionApi> {
  const c = await cuenta(clave);
  const sesion = await request.post(`${origen}/api/v1/sesiones`, { data: { correo: c.correo, contrasena: c.contrasena }, headers: { Origin: origen } });
  expect(sesion.status()).toBe(200);
  const token = ((await sesion.json()) as { tokenAcceso: string }).tokenAcceso;
  const cabeceras = { Authorization: `Bearer ${token}`, Origin: origen };
  const cot = await request.get(`${origen}/api/v1/cotizaciones/${cotizacionId}`, { headers: cabeceras });
  expect(cot.status()).toBe(200);
  const r = await request.post(`${origen}/api/v1/contrataciones/aceptaciones`, {
    data: { cotizacionId, versionCotizacion: ((await cot.json()) as { version: number }).version }, headers: { ...cabeceras, 'Idempotency-Key': crypto.randomUUID() },
  });
  expect(r.status(), await r.text()).toBe(201);
  return await r.json() as ContratacionApi;
}

/** Segunda persona con su propia sesión y el mismo ancho de pantalla (el prestador, mientras `page` es el cliente). */
export async function otraPersona(browser: Browser, page: Page) {
  const contexto = await browser.newContext({ baseURL: origen, viewport: page.viewportSize() ?? { width: 1366, height: 900 } });
  return { contexto, pagina: await contexto.newPage() };
}

export { SesionApi as Sesion };
