import { expect, type APIRequestContext } from '@playwright/test';
import { cuenta, origen } from '../solicitudes-cotizaciones/apoyo.js';
import { definitiva, elegirPorApi, otraPersona as otraPersonaBase, SesionApi } from '../contratacion/apoyo.js';

export { captura, comprobarAncho, definitiva, entrar, marcaDe, origen, SesionApi } from '../contratacion/apoyo.js';

/**
 * Segundo navegador para la otra parte. En WebKit sobre Windows, cerrar un contexto secundario a veces se queda esperando sin fin; se espera como máximo 5 s
 * (el contexto lo libera el cierre del navegador al terminar la prueba). Es una limitación del arnés de pruebas, no de la aplicación.
 */
export async function otraPersona(...args: Parameters<typeof otraPersonaBase>) {
  const o = await otraPersonaBase(...args); const cerrar = o.contexto.close.bind(o.contexto);
  o.contexto.close = async (...a: Parameters<typeof cerrar>) => { await Promise.race([cerrar(...a), new Promise(r => setTimeout(r, 5000))]); };
  return o;
}

/** Sesión por la API para preparar y comprobar el seguimiento sin recorrer la interfaz. Solo cuentas ficticias de la semilla 003. */
export class Persona {
  private constructor(private readonly api: APIRequestContext, private readonly token: string) {}
  static async entrar(api: APIRequestContext, clave: string) {
    const c = await cuenta(clave);
    const r = await api.post(`${origen}/api/v1/sesiones`, { data: { correo: c.correo, contrasena: c.contrasena }, headers: { Origin: origen } });
    expect(r.status()).toBe(200);
    return new Persona(api, ((await r.json()) as { tokenAcceso: string }).tokenAcceso);
  }
  async enviar<T = Record<string, unknown>>(ruta: string, datos: object, esperado: number): Promise<T> {
    const r = await this.api.post(`${origen}/api/v1${ruta}`, { data: datos, headers: { Authorization: `Bearer ${this.token}`, Origin: origen, 'Idempotency-Key': crypto.randomUUID() } });
    expect(r.status(), await r.text()).toBe(esperado);
    return await r.json() as T;
  }
  async leer<T = Record<string, unknown>>(ruta: string): Promise<T> {
    const r = await this.api.get(`${origen}/api/v1${ruta}`, { headers: { Authorization: `Bearer ${this.token}` } });
    expect(r.status(), await r.text()).toBe(200);
    return await r.json() as T;
  }
}

export interface ContratacionPreparada { solicitudId: string; cotizacionId: string; contratacionId: string; version: number }
const texto = (n: number) => `Observación número ${n}: el acabado del muro norte quedó con irregularidades.`;
export const textoDeObservacion = texto;

/** Contratación `CONFIRMADA` creada solo con la API: solicitud del cliente uno, cotización definitiva de Beto, elección y confirmación. */
export async function confirmadaPorApi(request: APIRequestContext, etiqueta: string): Promise<ContratacionPreparada> {
  const cliente = await SesionApi.entrar(request, 'clienteUno');
  const solicitud = await cliente.publicar(`Seguimiento ${etiqueta}: muro de ladrillo en el patio.`);
  const cotizacion = await (await SesionApi.entrar(request, 'beto')).cotizar(solicitud.solicitudId, solicitud.versionTrabajo, definitiva());
  const elegida = await elegirPorApi(request, 'clienteUno', cotizacion.cotizacionId);
  const beto = await Persona.entrar(request, 'beto');
  const r = await beto.enviar<{ version: number }>(`/contrataciones/${elegida.contratacionId}/confirmacion`, { version: elegida.version }, 200);
  return { solicitudId: solicitud.solicitudId, cotizacionId: cotizacion.cotizacionId, contratacionId: elegida.contratacionId, version: r.version };
}

/** La misma contratación con el cierre ya solicitado por el prestador. */
export async function conCierrePorApi(request: APIRequestContext, etiqueta: string): Promise<ContratacionPreparada> {
  const c = await confirmadaPorApi(request, etiqueta);
  const r = await (await Persona.entrar(request, 'beto')).enviar<{ version: number }>(`/contrataciones/${c.contratacionId}/cierre`, { version: c.version }, 200);
  return { ...c, version: r.version };
}

export async function observarPorApi(request: APIRequestContext, contratacionId: string, n = 1): Promise<{ observacionId: string; version: number }> {
  return (await Persona.entrar(request, 'clienteUno')).enviar(`/contrataciones/${contratacionId}/observaciones`, { texto: texto(n) }, 201);
}
export async function atenderPorApi(request: APIRequestContext, contratacionId: string, observacionId: string, version: number): Promise<{ version: number }> {
  return (await Persona.entrar(request, 'beto')).enviar(`/contrataciones/${contratacionId}/observaciones/${observacionId}/respuesta`, { version, texto: 'Se corrigió el acabado y quedó pulido.' }, 200);
}
