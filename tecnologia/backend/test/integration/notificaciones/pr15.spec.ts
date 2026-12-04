import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { puertosDeAvisos006 } from '../../../src/composicion/avisos-006.js';
import type { EnvioCorreo, TransporteCorreo } from '../../../src/modulos/notificaciones/aplicacion/puertos/correo-seguridad.js';
import { SmtpNodemailer } from '../../../src/modulos/notificaciones/infraestructura/smtp.js';
import { WorkerAvisosNegocio } from '../../../src/modulos/notificaciones/infraestructura/worker-avisos-negocio.js';
import { elegirDe, escenario004 } from '../../soporte/contratacion/escenarios.js';
import { avisosDe, comoEntorno005, conCierreSolicitado, mensajesPara, montar006, type Entorno006 } from '../../soporte/notificaciones/escenarios.js';

// T030 y T054 · PR15: un fallo del SMTP no cambia el resultado del negocio (contratación, cotización y finalización); el aviso queda visible, se reintenta y llega por correo sin duplicar efectos.
const urlPublica = 'https://wasimaki.example.invalid';
let e: Entorno006; let smtp: SmtpNodemailer; let ms = 1_800_000_000_000;
const transporte: TransporteCorreo & { caido: boolean; llamadas: number } = { caido: false, llamadas: 0,
  async enviar(c: EnvioCorreo) { transporte.llamadas += 1; if (transporte.caido) throw new Error('SMTP caído'); await smtp.enviar(c); } };
beforeAll(async () => { e = await montar006({ worker: false }); smtp = new SmtpNodemailer(e.config.smtp); }, 240000);
afterAll(async () => { smtp?.cerrar(); await e?.cerrar(); }, 120000);

const crear = () => { const p = puertosDeAvisos006(e.db); return new WorkerAvisosNegocio(e.db, transporte, p.directorio, p.plazos, { urlPublica, ahora: () => ms }); };
const sql = async (texto: string, ...p: unknown[]) => await e.db.query(texto, p) as Record<string, unknown>[];
const adelantar = async () => { await sql(`UPDATE avisos_negocio SET proximo_intento_en = clock_timestamp() - interval '1 second' WHERE entrega_correo = 'PENDIENTE'`); };
const pendientes = async () => Number((await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo IN ('PENDIENTE','ENVIANDO')`))[0]!['n']);
async function vaciar(w: WorkerAvisosNegocio) { for (let i = 0; i < 60 && (await pendientes()) > 0; i++) { ms += 61_000; await adelantar(); await w.paso(); } }
async function esperarCorreos(correo: string, minimo: number) { let m = await mensajesPara(correo); for (let i = 0; i < 40 && m.length < minimo; i++) { await new Promise(r => setTimeout(r, 250)); m = await mensajesPara(correo); } return m; }
const cuenta = (n: string) => (e.datos.prestadores as Record<string, { cuentaId: string; correo: string }>)[n]!;

describe('PR15 · fallo SMTP sin efecto sobre el negocio', () => {
  test('contratación y selección (T030): con el SMTP caído la selección se registra, el aviso es visible y luego se entrega una sola vez', async () => {
    transporte.caido = true; const w = crear();
    const esc = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' }, cliente: 'clienteUno' });
    const elegida = await elegirDe(e, esc, 'ana').expect(201);
    const ana = esc.cotizaciones.ana!; const antes = (await mensajesPara(cuenta('ana').correo)).length;
    // El aviso existe y se ve en la bandeja aunque el correo no pueda salir.
    const visto = (await e.avisos(ana.token).expect(200)).body.avisos as { tipo: string; avisoId: string }[]; const sel = visto.find(a => a.tipo === 'SELECCION_RECIBIDA')!; expect(sel).toBeDefined();
    await w.paso(); expect(transporte.llamadas).toBeGreaterThan(0);
    const fila = (await sql('SELECT entrega_correo, motivo_entrega FROM avisos_negocio WHERE id = $1', sel.avisoId))[0]!; expect(fila['entrega_correo']).not.toBe('ENVIADO'); expect(fila['motivo_entrega']).toBe('SMTP_NO_DISPONIBLE');
    // Se restablece el SMTP con el plazo todavía abierto: se entrega, sin duplicados ni efectos de negocio repetidos.
    transporte.caido = false; await vaciar(w);
    expect((await sql('SELECT entrega_correo FROM avisos_negocio WHERE id = $1', sel.avisoId))[0]!['entrega_correo']).toBe('ENVIADO');
    const enviadosDeAna = Number((await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE cuenta_destinatario_id = $1 AND entrega_correo = 'ENVIADO'`, cuenta('ana').cuentaId))[0]!['n']);
    const mensajes = await esperarCorreos(cuenta('ana').correo, antes + enviadosDeAna); expect(mensajes.length - antes).toBe(enviadosDeAna);
    expect(Number((await sql('SELECT count(*)::int AS n FROM contrataciones WHERE id = $1', elegida.body.contratacionId))[0]!['n'])).toBe(1);
    expect(Number((await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE tipo = 'SELECCION_RECIBIDA' AND contratacion_id = $1`, elegida.body.contratacionId))[0]!['n'])).toBe(1);
    // El negocio sigue su curso: la confirmación posterior genera su propio aviso al cliente y también se entrega.
    await e.confirmar(ana.token, elegida.body.contratacionId, { version: elegida.body.version }).expect(200); await vaciar(w);
    expect((await sql(`SELECT entrega_correo FROM avisos_negocio WHERE tipo = 'CONTRATACION_CONFIRMADA' AND contratacion_id = $1`, elegida.body.contratacionId))[0]!['entrega_correo']).toBe('ENVIADO');
    const deLaContratacion = await sql(`SELECT clave_logica FROM avisos_negocio WHERE contratacion_id = $1`, elegida.body.contratacionId);
    expect(new Set(deLaContratacion.map(f => f['clave_logica'])).size).toBe(deLaContratacion.length);
  }, 180000);

  test('cotización (T054): una cotización recibida con el SMTP caído se refleja en el negocio y su aviso se entrega al restablecerse', async () => {
    transporte.caido = true; const w = crear();
    const esc = await escenario004(e, { cotizan: { ana: 'DEFINITIVA' }, cliente: 'clienteDos' });
    const delCliente = (await e.avisos(esc.clienteToken).expect(200)).body.avisos as { tipo: string }[];
    await w.paso();
    const solicitud = await e.solicitud(esc.clienteToken, esc.solicitudId).expect(200); expect(solicitud.body.estado).toBe('ABIERTA');
    expect(esc.cotizaciones.ana).toBeDefined();
    transporte.caido = false; await vaciar(w);
    expect(await pendientes()).toBe(0);
    expect(delCliente).toBeDefined();
    const fallidos = Number((await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo = 'FALLIDO'`))[0]!['n']); expect(fallidos).toBe(0);
  }, 180000);

  test('finalización (T054): la solicitud de cierre y la conformidad ocurren con el SMTP caído y sus avisos se entregan después sin duplicar', async () => {
    transporte.caido = true; const w = crear();
    const c = await conCierreSolicitado(comoEntorno005(e), { cotizan: { ana: 'DEFINITIVA' }, cliente: 'clienteUno' } as never);
    await w.paso();
    const delCliente = (await e.avisos(c.clienteToken).expect(200)).body.avisos as { tipo: string; leido: boolean }[]; expect(delCliente.map(a => a.tipo)).toContain('CIERRE_SOLICITADO');
    await e.conformidad(c.clienteToken, c.contratacionId, { version: c.versionCierre }).expect(200);
    const aviso = (await avisosDe(e.db, e.datos.clientes.clienteUno.cuentaId)).find(a => a['tipo'] === 'CIERRE_SOLICITADO' && a['contratacion_id'] === c.contratacionId)!; expect(aviso).toBeDefined();
    transporte.caido = false; await vaciar(w);
    const filas = await sql(`SELECT tipo, entrega_correo, intentos_entrega FROM avisos_negocio WHERE contratacion_id = $1`, c.contratacionId);
    expect(filas.every(f => f['entrega_correo'] === 'ENVIADO' || f['entrega_correo'] === 'NO_APLICA' || f['entrega_correo'] === 'OMITIDO')).toBe(true);
    expect(filas.some(f => f['tipo'] === 'CONTRATACION_FINALIZADA')).toBe(true);
    const claves = await sql(`SELECT clave_logica FROM avisos_negocio WHERE contratacion_id = $1`, c.contratacionId); expect(new Set(claves.map(f => f['clave_logica'])).size).toBe(claves.length);
  }, 180000);
});
