import { expect, type APIRequestContext } from '@playwright/test';
import { cuenta } from '../solicitudes-cotizaciones/apoyo.js';
import { definitiva, elegirPorApi, SesionApi } from '../contratacion/apoyo.js';

export { auditar, revisar } from '../solicitudes-cotizaciones/auditoria.js';
export { captura, comprobarAncho, entrar, marcaDe, origen } from '../contratacion/apoyo.js';
export { confirmadaPorApi } from '../seguimiento/apoyo.js';

/** Panel HTTP de Mailpit del entorno integrado. Solo lectura de los mensajes de una dirección de prueba ficticia. */
const mailpit = process.env['MAILPIT_API'] ?? 'http://127.0.0.1:8027';
export interface MensajeDeCorreo { ID: string; Subject: string }
export async function mensajesDe(request: APIRequestContext, clave: string): Promise<MensajeDeCorreo[]> {
  const c = await cuenta(clave);
  const r = await request.get(`${mailpit}/api/v1/search?limit=500&query=${encodeURIComponent(`to:${c.correo}`)}`);
  expect(r.ok()).toBe(true);
  return ((await r.json()) as { messages?: MensajeDeCorreo[] }).messages ?? [];
}
export async function textoDeMensaje(request: APIRequestContext, id: string): Promise<string> {
  const r = await request.get(`${mailpit}/api/v1/message/${id}`); expect(r.ok()).toBe(true);
  return ((await r.json()) as { Text: string }).Text;
}

export interface SeleccionPreparada { solicitudId: string; cotizacionId: string; contratacionId: string }
/** Una selección `EN_CONFIRMACION` creada solo con la API: solicitud del cliente uno, cotización definitiva de Beto y elección. Beto recibe el aviso prioritario. */
export async function seleccionadaPorApi(request: APIRequestContext, etiqueta: string): Promise<SeleccionPreparada> {
  const cliente = await SesionApi.entrar(request, 'clienteUno');
  const solicitud = await cliente.publicar(`Avisos ${etiqueta}: muro de ladrillo en el patio.`);
  const cotizacion = await (await SesionApi.entrar(request, 'beto')).cotizar(solicitud.solicitudId, solicitud.versionTrabajo, definitiva());
  const elegida = await elegirPorApi(request, 'clienteUno', cotizacion.cotizacionId);
  return { solicitudId: solicitud.solicitudId, cotizacionId: cotizacion.cotizacionId, contratacionId: elegida.contratacionId };
}
