import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { crearAplicacionCompleta005 } from '../../../src/composicion/aplicacion-005.js';
import { escenario004, elegirDe, montar004, type Escenario004, type OpcionesEscenario, type OpcionesMontaje004 } from '../contratacion/escenarios.js';

export { hora, relojControlable } from '../contratacion/escenarios.js';

/**
 * Aplicación real (Nest + PostgreSQL + Garage) con las 71 operaciones de la 005 sobre una base descartable `ayacucho_003_test_*`. Reutiliza el montaje de la 004 (mismas cuentas
 * ficticias, mismo reloj controlable) y añade los ayudantes de las seis operaciones de Seguimiento. No toca ninguna base preexistente.
 */
export async function montar005(opciones: Omit<OpcionesMontaje004, 'crear'> = {}) {
  const e = await montar004({ ...opciones, crear: crearAplicacionCompleta005 });
  const con = '/api/v1/contrataciones';
  const escritura = (t: request.Test, tk?: string, clave?: string) => { if (tk) t.set('Authorization', `Bearer ${tk}`); return t.set('Origin', e.config.origen).set('Idempotency-Key', clave ?? randomUUID()); };
  const lectura = (t: request.Test, tk?: string) => { if (tk) t.set('Authorization', `Bearer ${tk}`); return t; };
  return {
    ...e,
    solicitarCierre: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/cierre`), tk, clave).send(cuerpo),
    conformidad: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/conformidad`), tk, clave).send(cuerpo),
    observar: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/observaciones`), tk, clave).send(cuerpo),
    atender: (tk: string | undefined, id: string, observacionId: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/observaciones/${observacionId}/respuesta`), tk, clave).send(cuerpo),
    resolver: (tk: string | undefined, id: string, observacionId: string, cuerpo: object, clave?: string) => escritura(e.http.post(`${con}/${id}/observaciones/${observacionId}/resolucion`), tk, clave).send(cuerpo),
    seguimiento: (tk: string | undefined, id: string, consulta = '') => lectura(e.http.get(`${con}/${id}/observaciones${consulta}`), tk),
    sinOrigen: (tk: string, id: string) => e.http.post(`${con}/${id}/cierre`).set('Authorization', `Bearer ${tk}`).set('Idempotency-Key', randomUUID()).send({ version: 2 }),
  };
}
export type Entorno005 = Awaited<ReturnType<typeof montar005>>;

/** Una contratación `CONFIRMADA` creada con la API real: cliente, solicitud, cotización de Ana, selección y confirmación. */
export interface Confirmada {
  readonly escenario: Escenario004;
  readonly contratacionId: string;
  readonly clienteToken: string;
  readonly prestadorToken: string;
  readonly solicitudId: string;
  /** Versión de la contratación tras confirmarla (2). */
  readonly version: number;
}
export async function confirmada(e: Entorno005, opciones: OpcionesEscenario = {}): Promise<Confirmada> {
  const escenario = await escenario004(e, { cotizan: { ana: 'DEFINITIVA' }, ...opciones });
  const elegida = await elegirDe(e, escenario, 'ana').expect(201);
  const r = await e.confirmar(escenario.cotizaciones.ana!.token, elegida.body.contratacionId, { version: elegida.body.version }).expect(200);
  return { escenario, contratacionId: r.body.contratacionId, clienteToken: escenario.clienteToken, prestadorToken: escenario.cotizaciones.ana!.token, solicitudId: escenario.solicitudId, version: r.body.version };
}

/** Una contratación con el cierre ya solicitado (versión 3). */
export async function conCierreSolicitado(e: Entorno005, opciones: OpcionesEscenario = {}): Promise<Confirmada & { readonly versionCierre: number }> {
  const c = await confirmada(e, opciones);
  const r = await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }).expect(200);
  return { ...c, version: r.body.version, versionCierre: r.body.version };
}

export const textoValido = (n = 1) => `Observación número ${n}: falta revisar el acabado del muro norte.`;
export const respuestaValida = (n = 1) => `Respuesta número ${n}: se corrigió el acabado y queda listo para revisión.`;
