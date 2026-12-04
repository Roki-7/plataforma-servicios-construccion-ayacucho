import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { puertosDeAvisos006 } from '../../../src/composicion/avisos-006.js';
import type { EnvioCorreo, TransporteCorreo } from '../../../src/modulos/notificaciones/aplicacion/puertos/correo-seguridad.js';
import { SmtpNodemailer } from '../../../src/modulos/notificaciones/infraestructura/smtp.js';
import { WorkerAvisosNegocio } from '../../../src/modulos/notificaciones/infraestructura/worker-avisos-negocio.js';
import { mensajeCompleto, mensajesPara, montar006, type Entorno006 } from '../../soporte/notificaciones/escenarios.js';

// T031 a T040 · Entrega por correo con PostgreSQL real: un solo envío por aviso, reintentos, omisiones, prioridad, concurrencia de procesos, sin conexiones retenidas durante el SMTP y Mailpit.
const urlPublica = 'https://wasimaki.example.invalid';
let e: Entorno006;
beforeAll(async () => { e = await montar006({ worker: false }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

class Transporte implements TransporteCorreo {
  enviados: EnvioCorreo[] = []; falla = false; espera: Promise<void> | undefined; entrando = 0;
  async enviar(c: EnvioCorreo): Promise<void> { this.entrando += 1; if (this.espera) await this.espera; if (this.falla) throw new Error('SMTP caído'); this.enviados.push(c); }
}
let ms = 0; const reloj = () => ms;
const cuenta = () => e.datos.clientes.clienteUno;
const sql = async (texto: string, ...p: unknown[]) => await e.db.query(texto, p) as Record<string, unknown>[];
const crear = (t: Transporte, puertos = puertosDeAvisos006(e.db)) => new WorkerAvisosNegocio(e.db, t, puertos.directorio, puertos.plazos, { urlPublica, ahora: reloj });

async function insertar(n: number, o: { tipo?: string; prioridad?: 0 | 1; estado?: string; cuentaId?: string; } = {}): Promise<string[]> {
  const tipo = o.tipo ?? 'CIERRE_SOLICITADO'; const estado = o.estado ?? 'PENDIENTE';
  const r = await sql(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id, entrega_correo, prioridad, proximo_intento_en, motivo_entrega)
    SELECT $1::uuid, $2::text, gen_random_uuid(), $2::text || ':' || g.c::text || ':' || $1::uuid::text, g.c, $3::text, $4::int,
      CASE WHEN $3::text = 'NO_APLICA' THEN NULL ELSE clock_timestamp() - interval '1 second' END, CASE WHEN $3::text = 'FALLIDO' THEN 'SMTP_NO_DISPONIBLE' END
    FROM (SELECT gen_random_uuid() AS c FROM generate_series(1, $5::int)) g RETURNING id`, o.cuentaId ?? cuenta().cuentaId, tipo, estado, o.prioridad ?? 0, n);
  return r.map(f => f.id as string);
}
const adelantar = async () => { await sql(`UPDATE avisos_negocio SET proximo_intento_en = clock_timestamp() - interval '1 second' WHERE entrega_correo = 'PENDIENTE'`); };
const estadoDe = async (id: string) => (await sql('SELECT * FROM avisos_negocio WHERE id = $1', id))[0]!;

beforeEach(async () => {
  ms = 1_800_000_000_000;
  await e.db.query(`ALTER TABLE avisos_negocio DISABLE TRIGGER USER; DELETE FROM avisos_negocio WHERE entrega_correo IN ('PENDIENTE','ENVIANDO','FALLIDO'); ALTER TABLE avisos_negocio ENABLE TRIGGER USER;`);
});

describe('un envío por aviso (US2)', () => {
  test('envía el correo genérico con el Message-ID del aviso y registra ENVIADO sin guardar la dirección', async () => {
    const [id] = await insertar(1); const t = new Transporte(); await crear(t).paso();
    expect(t.enviados).toHaveLength(1); const c = t.enviados[0]!;
    expect(c.destinatario).toBe(cuenta().correo); expect(c.asunto).toBe('WasiMaki: tienes un aviso nuevo'); expect(c.messageId).toBe(`<${id}@wasimaki.example.invalid>`);
    expect(c.texto).toContain(`${urlPublica}/avisos`); expect(c.cabeceras).toMatchObject({ 'Auto-Submitted': 'auto-generated' });
    const f = await estadoDe(id!); expect(f['entrega_correo']).toBe('ENVIADO'); expect(f['enviado_en']).not.toBeNull(); expect(f['lease_hasta']).toBeNull(); expect(f['intentos_entrega']).toBe(1);
    expect(JSON.stringify(f)).not.toContain(cuenta().correo);
    await crear(t).paso(); expect(t.enviados).toHaveLength(1);
  });

  test('el correo no contiene datos del negocio ni identificadores', async () => {
    const [id] = await insertar(1); const t = new Transporte(); await crear(t).paso();
    const c = t.enviados[0]!; const todo = `${c.asunto}\n${c.texto}`;
    expect(todo).not.toContain(id!); expect(todo).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i); expect(todo).not.toContain(cuenta().correo); expect(todo).not.toMatch(/S\/|PEN|\$/);
  });

  test('los avisos históricos (NO_APLICA) nunca se envían', async () => {
    const [id] = await insertar(3, { estado: 'NO_APLICA' }); const t = new Transporte(); await crear(t).paso();
    expect(t.enviados).toHaveLength(0); expect((await estadoDe(id!))['entrega_correo']).toBe('NO_APLICA');
  });

  test('un aviso con proximo_intento_en futuro espera', async () => {
    const [id] = await insertar(1); await sql(`UPDATE avisos_negocio SET proximo_intento_en = clock_timestamp() + interval '1 hour' WHERE id = $1`, id);
    const t = new Transporte(); await crear(t).paso(); expect(t.enviados).toHaveLength(0);
  });

  test('el correo de seguridad de la 001 queda intacto: el proceso no toca avisos_pendientes', async () => {
    const antes = await sql('SELECT count(*)::int AS n, count(*) FILTER (WHERE estado <> \'PENDIENTE\')::int AS procesados FROM avisos_pendientes');
    await insertar(2); const t = new Transporte(); await crear(t).paso();
    expect(await sql('SELECT count(*)::int AS n, count(*) FILTER (WHERE estado <> \'PENDIENTE\')::int AS procesados FROM avisos_pendientes')).toEqual(antes);
  });
});

describe('fallos y reintentos (US4)', () => {
  test('un fallo SMTP deja el aviso PENDIENTE con espera creciente y motivo transitorio; luego se envía', async () => {
    const [id] = await insertar(1); const t = new Transporte(); t.falla = true; const w = crear(t);
    await w.paso(); let f = await estadoDe(id!);
    expect(f['entrega_correo']).toBe('PENDIENTE'); expect(f['motivo_entrega']).toBe('SMTP_NO_DISPONIBLE'); expect(f['intentos_entrega']).toBe(1);
    const [{ espera }] = await sql(`SELECT extract(epoch FROM proximo_intento_en - clock_timestamp()) AS espera FROM avisos_negocio WHERE id = $1`, id) as [{ espera: number }];
    expect(Number(espera)).toBeGreaterThan(0); expect(Number(espera)).toBeLessThanOrEqual(4);
    t.falla = false; await adelantar(); await w.paso(); f = await estadoDe(id!);
    expect(f['entrega_correo']).toBe('ENVIADO'); expect(f['motivo_entrega']).toBeNull(); expect(f['intentos_entrega']).toBe(2); expect(t.enviados).toHaveLength(1);
  });

  test('al octavo intento fallido queda FALLIDO y no se vuelve a intentar solo', async () => {
    const [id] = await insertar(1); const t = new Transporte(); t.falla = true; const w = crear(t);
    for (let i = 0; i < 8; i++) { ms += 61_000; await adelantar(); await w.paso(); }
    const f = await estadoDe(id!); expect(f['entrega_correo']).toBe('FALLIDO'); expect(f['intentos_entrega']).toBe(8); expect(f['motivo_entrega']).toBe('SMTP_NO_DISPONIBLE');
    const llamadas = t.entrando; ms += 10_000; await w.paso(); expect(t.entrando).toBe(llamadas);
  });

  test('tres fallos seguidos suspenden el proceso 30 s', async () => {
    await insertar(5); const t = new Transporte(); t.falla = true; const w = crear(t);
    await w.paso(); expect(t.entrando).toBe(3);
    await w.paso(); expect(t.entrando).toBe(3);
    ms += 31_000; await adelantar(); await w.paso(); expect(t.entrando).toBeGreaterThan(3);
  });

  test('sin dirección: OMITIDO / SIN_CORREO sin llamar al SMTP', async () => {
    const [id] = await insertar(1); const t = new Transporte(); const p = puertosDeAvisos006(e.db);
    await crear(t, { ...p, directorio: { correoDe: async () => null } }).paso();
    const f = await estadoDe(id!); expect(f['entrega_correo']).toBe('OMITIDO'); expect(f['motivo_entrega']).toBe('SIN_CORREO'); expect(t.entrando).toBe(0);
  });

  test('un fallo al resolver la dirección es transitorio y no consume un envío', async () => {
    const [id] = await insertar(1); const t = new Transporte(); const p = puertosDeAvisos006(e.db);
    await crear(t, { ...p, directorio: { correoDe: async () => { throw new Error('bd'); } } }).paso();
    const f = await estadoDe(id!); expect(f['entrega_correo']).toBe('PENDIENTE'); expect(t.entrando).toBe(0);
  });

  test('el aviso prioritario cuyo plazo venció se omite (PLAZO_VENCIDO); con el plazo abierto se envía', async () => {
    const vencido = (await insertar(1, { tipo: 'SELECCION_RECIBIDA', prioridad: 1 }))[0]!; const t = new Transporte(); const p = puertosDeAvisos006(e.db);
    await crear(t, { ...p, plazos: { abiertosPara: async () => new Map<string, Date>() } }).paso();
    let f = await estadoDe(vencido); expect(f['entrega_correo']).toBe('OMITIDO'); expect(f['motivo_entrega']).toBe('PLAZO_VENCIDO'); expect(t.entrando).toBe(0);
    const abierto = (await insertar(1, { tipo: 'SELECCION_RECIBIDA', prioridad: 1 }))[0]!; const contratacion = String((await estadoDe(abierto))['contratacion_id']);
    await crear(t, { ...p, plazos: { abiertosPara: async () => new Map([[contratacion.toLowerCase(), new Date(Date.now() + 3600000)]]) } }).paso();
    f = await estadoDe(abierto); expect(f['entrega_correo']).toBe('ENVIADO'); expect(t.enviados[0]!.texto).toMatch(/plazo/i);
  });

  test('los avisos prioritarios se entregan antes que los demás', async () => {
    await insertar(4); const [pri] = await insertar(1, { tipo: 'SELECCION_RECIBIDA', prioridad: 1 }); const contratacion = String((await estadoDe(pri!))['contratacion_id']);
    const t = new Transporte(); const p = puertosDeAvisos006(e.db);
    await crear(t, { ...p, plazos: { abiertosPara: async () => new Map([[contratacion.toLowerCase(), new Date(Date.now() + 3600000)]]) } }).paso();
    expect(t.enviados[0]!.messageId).toBe(`<${pri}@wasimaki.example.invalid>`);
  });
});

describe('concurrencia y conexiones (US2)', () => {
  test('dos procesos con 200 avisos: cada aviso se envía una sola vez', async () => {
    const ids = await insertar(200); const t = new Transporte(); const a = crear(t); const b = crear(t);
    const bucle = async (w: WorkerAvisosNegocio) => { for (let i = 0; i < 100; i++) { const [{ n }] = await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo IN ('PENDIENTE','ENVIANDO')`) as [{ n: number }]; if (n === 0) return; await w.paso(); } };
    await Promise.all([bucle(a), bucle(b)]);
    const vistos = t.enviados.map(c => c.messageId); expect(vistos).toHaveLength(200); expect(new Set(vistos).size).toBe(200);
    expect(new Set(vistos)).toEqual(new Set(ids.map(i => `<${i}@wasimaki.example.invalid>`)));
    expect(Number((await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE id = ANY($1::uuid[]) AND entrega_correo = 'ENVIADO' AND intentos_entrega = 1`, ids))[0]!['n'])).toBe(200);
  }, 120000);

  test('mientras el SMTP no responde no hay conexiones ni transacciones de PostgreSQL abiertas por el envío', async () => {
    await insertar(1); const t = new Transporte(); let soltar!: () => void; t.espera = new Promise<void>(r => { soltar = r; });
    const trabajo = crear(t).paso();
    for (let i = 0; i < 100 && t.entrando === 0; i++) await new Promise(r => setTimeout(r, 20));
    expect(t.entrando).toBe(1);
    const activas = await sql(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND (state LIKE 'idle in transaction%' OR (state = 'active'))`);
    expect(Number(activas[0]!['n'])).toBe(0);
    const [enviando] = await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo = 'ENVIANDO'`); expect(Number(enviando!['n'])).toBe(1);
    soltar(); await trabajo;
    expect(Number((await sql(`SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo = 'ENVIADO'`))[0]!['n'])).toBeGreaterThanOrEqual(1);
  });

  test('un proceso que se cuelga: otro reclama tras el arrendamiento, el reenvío repite el Message-ID y el rezagado no pisa el resultado', async () => {
    const [id] = await insertar(1); const lento = new Transporte(); let soltar!: () => void; lento.espera = new Promise<void>(r => { soltar = r; });
    const a = crear(lento); const trabajoA = a.paso();
    for (let i = 0; i < 100 && lento.entrando === 0; i++) await new Promise(r => setTimeout(r, 20));
    await sql(`UPDATE avisos_negocio SET lease_hasta = clock_timestamp() - interval '1 second' WHERE id = $1`, id);
    const rapido = new Transporte(); await crear(rapido).paso();
    expect(rapido.enviados).toHaveLength(1); expect(rapido.enviados[0]!.messageId).toBe(`<${id}@wasimaki.example.invalid>`);
    soltar(); await trabajoA;
    const f = await estadoDe(id!); expect(f['entrega_correo']).toBe('ENVIADO'); expect(f['intentos_entrega']).toBe(2);
    expect(lento.enviados[0]?.messageId).toBe(rapido.enviados[0]!.messageId);
  });

  test('un arrendamiento vencido en el octavo intento termina en FALLIDO / ENTREGA_NO_CONFIRMADA', async () => {
    const [id] = await insertar(1); await sql(`UPDATE avisos_negocio SET entrega_correo = 'ENVIANDO', intentos_entrega = 8, recuperaciones = 3, lease_hasta = clock_timestamp() - interval '1 second', motivo_entrega = NULL WHERE id = $1`, id); // con el tope de recuperaciones agotado, la recuperación automática no lo libera
    const t = new Transporte(); await crear(t).paso();
    const f = await estadoDe(id!); expect(f['entrega_correo']).toBe('FALLIDO'); expect(f['motivo_entrega']).toBe('ENTREGA_NO_CONFIRMADA'); expect(t.entrando).toBe(0);
  });
});

describe('entrega real con Mailpit', () => {
  test('el correo llega a Mailpit con asunto fijo, texto genérico y cabeceras de respuesta automática', async () => {
    const [id] = await insertar(1); const destino = `aviso-${randomUUID()}@example.invalid`; const p = puertosDeAvisos006(e.db);
    const smtp = new SmtpNodemailer(e.config.smtp);
    try {
      await crear(smtp as unknown as Transporte, { ...p, directorio: { correoDe: async () => destino } }).paso();
      let msgs = await mensajesPara(destino); for (let i = 0; i < 25 && msgs.length === 0; i++) { await new Promise(r => setTimeout(r, 200)); msgs = await mensajesPara(destino); }
      expect(msgs).toHaveLength(1); expect(msgs[0]!.Subject).toBe('WasiMaki: tienes un aviso nuevo');
      const m = await mensajeCompleto(msgs[0]!.ID);
      expect(m.Text).toContain('/avisos'); expect(m.Text).not.toContain(id!); expect(m.MessageID).toBe(`${id}@wasimaki.example.invalid`);
      expect(JSON.stringify(m.Headers ?? {})).toMatch(/auto-generated/i);
    } finally { smtp.cerrar(); }
    expect((await estadoDe(id!))['entrega_correo']).toBe('ENVIADO');
  }, 60000);
});
