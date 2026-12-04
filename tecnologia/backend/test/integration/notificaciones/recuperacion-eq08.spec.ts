import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { puertosDeAvisos006 } from '../../../src/composicion/avisos-006.js';
import type { EnvioCorreo, TransporteCorreo } from '../../../src/modulos/notificaciones/aplicacion/puertos/correo-seguridad.js';
import { recuperacion } from '../../../src/modulos/notificaciones/dominio/reglas-entrega.js';
import { WorkerAvisosNegocio } from '../../../src/modulos/notificaciones/infraestructura/worker-avisos-negocio.js';
import { montar006, type Entorno006 } from '../../soporte/notificaciones/escenarios.js';

// T073 y T074 · EQ-08: recuperación automática de entregas FALLIDAS por fallos transitorios (H1). Reloj inyectado: la caída de 8,5 min y los intervalos de 240 s se simulan sin esperas reales.
const urlPublica = 'https://wasimaki.example.invalid';
let e: Entorno006;
beforeAll(async () => { e = await montar006({ worker: false }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

class Transporte implements TransporteCorreo {
  enviados: EnvioCorreo[] = []; intentos = 0; falla = false;
  async enviar(c: EnvioCorreo): Promise<void> { this.intentos += 1; if (this.falla) throw new Error('SMTP caído'); this.enviados.push(c); }
}
let ms = 0; const reloj = () => ms; const paso10 = 10_000;
const cuenta = () => e.datos.clientes.clienteUno;
const sql = async (texto: string, ...p: unknown[]) => await e.db.query(texto, p) as Record<string, unknown>[];
const crear = (t: Transporte) => { const p = puertosDeAvisos006(e.db); return new WorkerAvisosNegocio(e.db, t, p.directorio, p.plazos, { urlPublica, ahora: reloj }); };
const cuentaDe = async (estado: string) => Number((await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo = $1`, estado))[0]!['n']);

/** Inserta avisos en el estado indicado; los FALLIDO llevan 8 intentos como los deja el proceso de envío. */
async function insertar(n: number, o: { estado?: string; motivo?: string; horas?: number; recuperaciones?: number } = {}): Promise<string[]> {
  const estado = o.estado ?? 'PENDIENTE';
  const r = await sql(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id, entrega_correo, proximo_intento_en, motivo_entrega, intentos_entrega, recuperaciones, creado_en)
    SELECT $1::uuid, 'CIERRE_SOLICITADO', gen_random_uuid(), 'CIERRE_SOLICITADO:' || g.c::text || ':' || $1::uuid::text, g.c, $2::text,
      CASE WHEN $2::text = 'PENDIENTE' THEN clock_timestamp() - interval '1 second' WHEN $2::text = 'FALLIDO' THEN clock_timestamp() END, $3::text,
      CASE WHEN $2::text = 'FALLIDO' THEN 8 ELSE 0 END, $4::int, clock_timestamp() - ($5::numeric * interval '1 hour')
    FROM (SELECT gen_random_uuid() AS c FROM generate_series(1, $6::int)) g RETURNING id`, cuenta().cuentaId, estado, estado === 'FALLIDO' || estado === 'OMITIDO' ? o.motivo ?? 'SMTP_NO_DISPONIBLE' : null, o.recuperaciones ?? 0, o.horas ?? 0, n);
  return r.map(f => f.id as string);
}
/** Deja al proceso con un envío exitoso reciente (proveedor sano) sin dejar avisos pendientes. */
async function sano(w: WorkerAvisosNegocio, t: Transporte) { await insertar(1); await w.paso(); expect(t.enviados.length).toBeGreaterThanOrEqual(1); }

beforeEach(async () => {
  ms = 1_800_000_000_000;
  await e.db.query(`ALTER TABLE avisos_negocio DISABLE TRIGGER USER; DELETE FROM avisos_negocio WHERE entrega_correo IN ('PENDIENTE','ENVIANDO','FALLIDO','OMITIDO'); ALTER TABLE avisos_negocio ENABLE TRIGGER USER;`);
});

describe('EQ-08 · recuperación tras restablecerse el SMTP', () => {
  test('tras una caída de 8,5 minutos, el primer correo sale en menos de 5 minutos y el resto de los avisos le sigue', async () => {
    const t = new Transporte(); t.falla = true; const w = crear(t); const ids = await insertar(6);
    // Caída de al menos 8,5 minutos: cada paso de 10 s intenta (con las suspensiones de 30 s) hasta que los avisos agotan sus 8 intentos y quedan FALLIDO.
    for (let s = 0; s < 90 && (s < 51 || (await cuentaDe('FALLIDO')) < 6); s++) { await sql(`UPDATE avisos_negocio SET proximo_intento_en = clock_timestamp() - interval '1 second' WHERE entrega_correo = 'PENDIENTE'`); await w.paso(); ms += paso10; }
    expect(t.enviados).toHaveLength(0); expect(await cuentaDe('FALLIDO')).toBe(6); expect(await cuentaDe('PENDIENTE')).toBe(0);
    // El SMTP se restablece: el reloj avanza de 10 s en 10 s y se mide cuándo sale el primer correo.
    t.falla = false; const restablecido = ms; let primero: number | undefined; let todos: number | undefined;
    for (let s = 0; s <= 40 && todos === undefined; s++) {
      await w.paso(); const hora = ms - restablecido;
      if (primero === undefined && t.enviados.length > 0) primero = hora;
      if (t.enviados.length === 6) todos = hora;
      ms += paso10;
    }
    expect(primero).toBeDefined(); expect(primero!).toBeLessThanOrEqual(300_000); expect(todos).toBeDefined(); expect(todos!).toBeLessThanOrEqual(300_000);
    expect(new Set(t.enviados.map(c => c.messageId)).size).toBe(6); expect(await cuentaDe('ENVIADO')).toBeGreaterThanOrEqual(6);
    expect(ids).toHaveLength(6);
  }, 120000);

  test('con el SMTP aún caído solo se intenta una sonda de un envío por intervalo y los avisos no se agotan ni saturan', async () => {
    await insertar(50, { estado: 'FALLIDO' }); const t = new Transporte(); t.falla = true; const w = crear(t);
    for (let s = 0; s < 96; s++) { await w.paso(); ms += paso10; } // 16 minutos
    expect(t.intentos).toBeLessThanOrEqual(Math.ceil(960_000 / recuperacion.sondaMs) + 1); expect(t.intentos).toBeGreaterThanOrEqual(3);
    expect(await cuentaDe('FALLIDO')).toBe(50); expect(await cuentaDe('PENDIENTE')).toBe(0);
    expect(Number((await sql(`SELECT max(recuperaciones)::int AS m FROM avisos_negocio WHERE entrega_correo = 'FALLIDO'`))[0]!['m'])).toBe(0);
  }, 60000);

  test('los fallos permanentes (OMITIDO) y los motivos permanentes nunca se reintentan', async () => {
    await insertar(3, { estado: 'OMITIDO', motivo: 'SIN_CORREO' }); await insertar(2, { estado: 'OMITIDO', motivo: 'PLAZO_VENCIDO' }); await insertar(2, { estado: 'FALLIDO', motivo: 'SIN_CORREO' });
    const t = new Transporte(); const w = crear(t); await sano(w, t); const antes = t.enviados.length;
    for (let s = 0; s < 40; s++) { ms += paso10; await w.paso(); }
    expect(t.enviados.length).toBe(antes); expect(await cuentaDe('OMITIDO')).toBe(5); expect(await cuentaDe('FALLIDO')).toBe(2);
  }, 60000);

  test('cada aviso se libera como máximo 3 veces y solo dentro de las 24 horas siguientes a su creación', async () => {
    const t = new Transporte(); const w = crear(t); await sano(w, t);
    const [agotado] = await insertar(1, { estado: 'FALLIDO', recuperaciones: recuperacion.maximoPorAviso }); const [viejo] = await insertar(1, { estado: 'FALLIDO', horas: 25 });
    const [libre] = await insertar(1, { estado: 'FALLIDO', recuperaciones: 2 }); const [nuevo] = await insertar(1, { estado: 'FALLIDO' });
    ms += 15_000; await w.paso();
    const de = async (id: string) => (await sql('SELECT entrega_correo, recuperaciones FROM avisos_negocio WHERE id = $1', id))[0]!;
    expect((await de(agotado!))['entrega_correo']).toBe('FALLIDO'); expect((await de(viejo!))['entrega_correo']).toBe('FALLIDO');
    expect(await de(libre!)).toEqual({ entrega_correo: 'ENVIADO', recuperaciones: 3 }); expect(await de(nuevo!)).toEqual({ entrega_correo: 'ENVIADO', recuperaciones: 1 });
  }, 60000);

  test('una liberación toma como máximo 100 avisos y respeta el intervalo de 10 s', async () => {
    const t = new Transporte(); const w = crear(t); await sano(w, t); await insertar(250, { estado: 'FALLIDO' });
    ms += 11_000; expect(await w.recuperar()).toBe(100);
    expect(await w.recuperar()).toBe(0); // dentro de los 10 s no libera de nuevo
    ms += 11_000; t.falla = true; expect(await w.recuperar()).toBe(100);
    expect(await cuentaDe('PENDIENTE')).toBe(200);
  }, 60000);

  test('un envío exitoso reciente es lo que habilita la liberación por tandas; sin él solo hay sonda', async () => {
    const t = new Transporte(); t.falla = true; const w = crear(t); await insertar(20, { estado: 'FALLIDO' });
    expect(await w.recuperar()).toBe(1); ms += 11_000; expect(await w.recuperar()).toBe(0);
    ms += recuperacion.sondaMs; expect(await w.recuperar()).toBe(1);
  });

  test('dos procesos recuperando a la vez no duplican ningún envío', async () => {
    const ta = new Transporte(); const tb = new Transporte(); const a = crear(ta); const b = crear(tb); await sano(a, ta); await sano(b, tb);
    const ids = await insertar(120, { estado: 'FALLIDO' }); const previos = ta.enviados.length + tb.enviados.length;
    for (let s = 0; s < 20; s++) { ms += 11_000; await Promise.all([a.paso(), b.paso()]); }
    const vistos = [...ta.enviados, ...tb.enviados].map(c => c.messageId); expect(vistos.length - previos).toBe(120);
    expect(new Set(vistos).size).toBe(vistos.length);
    expect(Number((await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE id = ANY($1::uuid[]) AND entrega_correo = 'ENVIADO' AND recuperaciones = 1`, ids))[0]!['n'])).toBe(120);
  }, 120000);
});
