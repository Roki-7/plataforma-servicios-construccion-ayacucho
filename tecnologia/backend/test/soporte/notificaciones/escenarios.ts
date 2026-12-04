import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { crearAplicacionCompleta006 } from '../../../src/composicion/aplicacion-006.js';
import { montar004, type OpcionesMontaje004 } from '../contratacion/escenarios.js';
import type { Entorno005 } from '../seguimiento/escenarios.js';

export { hora, relojControlable } from '../contratacion/escenarios.js';
export { confirmada, conCierreSolicitado, textoValido, respuestaValida } from '../seguimiento/escenarios.js';

/**
 * Aplicación real (Nest + PostgreSQL + Garage) con las 74 operaciones de la 006 sobre una base descartable `ayacucho_003_test_*`. Reutiliza el montaje de la 004 y 005 (mismas
 * cuentas ficticias, mismo reloj controlable) y añade los ayudantes de la bandeja. El proceso de envío no arranca solo (`worker: false`): cada prueba lo ejecuta de forma controlada.
 */
export async function montar006(opciones: Omit<OpcionesMontaje004, 'crear'> = {}) {
  const e = await montar004({ ...opciones, crear: crearAplicacionCompleta006 as never });
  const con = '/api/v1/contrataciones'; const av = '/api/v1/avisos';
  const escritura = (t: request.Test, tk?: string, clave?: string) => { if (tk) t.set('Authorization', `Bearer ${tk}`); return t.set('Origin', e.config.origen).set('Idempotency-Key', clave ?? randomUUID()); };
  const lectura = (t: request.Test, tk?: string) => { if (tk) t.set('Authorization', `Bearer ${tk}`); return t; };
  return {
    ...e,
    solicitarCierre: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/cierre`), tk, clave).send(cuerpo),
    conformidad: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/conformidad`), tk, clave).send(cuerpo),
    observar: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/observaciones`), tk, clave).send(cuerpo),
    atender: (tk: string | undefined, id: string, observacionId: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/observaciones/${observacionId}/respuesta`), tk, clave).send(cuerpo),
    seguimiento: (tk: string | undefined, id: string, consulta = '') => lectura(e.http.get(`${con}/${id}/observaciones${consulta}`), tk),
    avisos: (tk: string | undefined, consulta = '') => lectura(e.http.get(`${av}${consulta}`), tk),
    resumen: (tk: string | undefined) => lectura(e.http.get(`${av}/resumen`), tk),
    leer: (tk: string | undefined, id: string, cuerpo: unknown = { leido: true }, clave?: string) => escritura(e.http.patch(`${av}/${id}`), tk, clave).send(cuerpo as object),
    sinOrigen: (tk: string, id: string) => e.http.patch(`${av}/${id}`).set('Authorization', `Bearer ${tk}`).set('Idempotency-Key', randomUUID()).send({ leido: true }),
  };
}
export type Entorno006 = Awaited<ReturnType<typeof montar006>>;
/** Compatibilidad estructural con los ayudantes de escenarios de la 005. */
export const comoEntorno005 = (e: Entorno006): Entorno005 => e as unknown as Entorno005;

/** Avisos de una cuenta tal como están en la base (para comprobar estados internos que la API no expone). */
export const avisosDe = async (db: DataSource, cuentaId: string) =>
  await db.query('SELECT * FROM avisos_negocio WHERE cuenta_destinatario_id = $1 ORDER BY creado_en, id', [cuentaId]) as Record<string, unknown>[];

/** Mailpit del entorno integrado (panel HTTP). Solo lectura de los mensajes de una dirección de prueba. */
const mailpit = (): string => process.env['MAILPIT_API'] ?? 'http://127.0.0.1:8027';
export async function mensajesPara(correo: string): Promise<{ ID: string; Subject: string; To: { Address: string }[] }[]> {
  const r = await fetch(`${mailpit()}/api/v1/search?query=${encodeURIComponent(`to:${correo}`)}`);
  if (!r.ok) throw new Error('Mailpit no disponible');
  return ((await r.json()) as { messages?: { ID: string; Subject: string; To: { Address: string }[] }[] }).messages ?? [];
}
export async function mensajeCompleto(id: string): Promise<{ Text: string; Subject: string; From: { Address: string }; Headers?: Record<string, string[]>; MessageID: string }> {
  const r = await fetch(`${mailpit()}/api/v1/message/${id}`); if (!r.ok) throw new Error('Mensaje no disponible');
  const m = await r.json() as { Text: string; Subject: string; From: { Address: string }; MessageID: string };
  const h = await fetch(`${mailpit()}/api/v1/message/${id}/headers`); const headers = h.ok ? await h.json() as Record<string, string[]> : undefined;
  return { ...m, ...(headers ? { Headers: headers } : {}) };
}
