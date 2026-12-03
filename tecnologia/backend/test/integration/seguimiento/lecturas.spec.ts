import { performance } from 'node:perf_hooks';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { SEGUIMIENTO_API_005 } from '../../../src/composicion/seguimiento-005.js';
import type { SeguimientoApi } from '../../../src/modulos/seguimiento/api-publica.js';
import { conCierreSolicitado, confirmada, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// Lecturas del seguimiento (FR-509, FR-511, FR-517, SC-506): paginación, privacidad, consulta de cierres pendientes con su índice y latencia.
let e: Entorno005;
beforeAll(async () => { e = await montar005({ seguimiento: { limiteDeAbiertas: 100 } }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);
const api = () => e.app.app.get<SeguimientoApi>(SEGUIMIENTO_API_005);
const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];

describe('consulta del seguimiento', () => {
  test('pagina por número ascendente, informa totales y respeta el tamaño pedido', async () => {
    const c = await conCierreSolicitado(e);
    for (let n = 1; n <= 7; n++) await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(n) }).expect(201);
    const p1 = await e.seguimiento(c.clienteToken, c.contratacionId, '?pagina=1&tamano=3').expect(200);
    const p3 = await e.seguimiento(c.clienteToken, c.contratacionId, '?pagina=3&tamano=3').expect(200);
    expect(p1.body).toMatchObject({ total: 7, pagina: 1, tamano: 3, estado: 'CIERRE_SOLICITADO', rol: 'CLIENTE' });
    expect(p1.body.elementos.map((o: { numero: number }) => o.numero)).toEqual([1, 2, 3]);
    expect(p3.body.elementos.map((o: { numero: number }) => o.numero)).toEqual([7]);
    expect(p1.body.resumen).toMatchObject({ abiertas: 7, atendidas: 0, resueltas: 0, total: 7 });
    expect(p1.body.resumen.cierreSolicitadoEn).toEqual(expect.any(String));
    expect(p1.body.resumen.finalizadaEn).toBeNull();
  });
  test('un tamaño o una página fuera de rango es 400 y no se devuelve nada', async () => {
    const c = await conCierreSolicitado(e);
    for (const consulta of ['?tamano=0', '?tamano=101', '?pagina=0', '?pagina=abc', '?tamano=2.5']) expect([consulta, (await e.seguimiento(c.clienteToken, c.contratacionId, consulta)).status]).toEqual([consulta, 400]);
  });
  test('cliente y prestador ven lo mismo, con acciones distintas; nunca cuentas, correos ni teléfonos', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    const cliente = await e.seguimiento(c.clienteToken, c.contratacionId).expect(200);
    const prestador = await e.seguimiento(c.prestadorToken, c.contratacionId).expect(200);
    expect(cliente.body.elementos).toEqual(prestador.body.elementos);
    expect(cliente.body.acciones).toEqual(['REGISTRAR_OBSERVACION', 'RESOLVER_OBSERVACION', 'DAR_CONFORMIDAD']);
    expect(prestador.body.acciones).toEqual([]);
    for (const r of [cliente, prestador]) {
      expect(r.headers['cache-control']).toBe('no-store');
      expect(JSON.stringify(r.body)).not.toMatch(/cuenta|correo|email|tel[eé]fono|@|clienteId|prestadorId/i);
    }
  });
  test('una contratación sin cierre solicitado devuelve su estado y ninguna observación; una finalizada conserva el historial y no ofrece acciones', async () => {
    const c = await confirmada(e);
    const antes = await e.seguimiento(c.prestadorToken, c.contratacionId).expect(200);
    expect(antes.body).toMatchObject({ estado: 'CONFIRMADA', total: 0, elementos: [], acciones: ['SOLICITAR_CIERRE'] });
    const d = await conCierreSolicitado(e);
    const o = await e.observar(d.clienteToken, d.contratacionId, { texto: textoValido() }).expect(201);
    await e.atender(d.prestadorToken, d.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    await e.conformidad(d.clienteToken, d.contratacionId, { version: d.version }).expect(200);
    for (const token of [d.clienteToken, d.prestadorToken]) {
      const r = await e.seguimiento(token, d.contratacionId).expect(200);
      expect(r.body).toMatchObject({ estado: 'FINALIZADA', acciones: [], total: 1 });
      expect(r.body.elementos[0]).toMatchObject({ estado: 'RESUELTA', resolucion: 'CONFORMIDAD' });
      expect(r.body.resumen.finalizadaEn).toEqual(expect.any(String));
    }
  });
});

describe('cierres pendientes para 011 y 012 (T010, FR-511)', () => {
  test('lista solo las contrataciones con cierre solicitado, de la más antigua a la más reciente, con sus conteos y sin textos ni cuentas', async () => {
    const a = await conCierreSolicitado(e); const b = await conCierreSolicitado(e); const fin = await conCierreSolicitado(e); const conf = await confirmada(e);
    const oa = await e.observar(a.clienteToken, a.contratacionId, { texto: textoValido() }).expect(201);
    await e.atender(a.prestadorToken, a.contratacionId, oa.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    await e.observar(a.clienteToken, a.contratacionId, { texto: textoValido(2) }).expect(201);
    await e.conformidad(fin.clienteToken, fin.contratacionId, { version: fin.version }).expect(200);
    const lista = await api().cierresPendientes(1000);
    const ids = lista.map(x => x.contratacionId);
    expect(ids).toEqual(expect.arrayContaining([a.contratacionId, b.contratacionId]));
    expect(ids).not.toContain(fin.contratacionId); expect(ids).not.toContain(conf.contratacionId);
    expect(ids.indexOf(a.contratacionId)).toBeLessThan(ids.indexOf(b.contratacionId));
    const fechas = lista.map(x => x.cierreSolicitadoEn.getTime()); expect([...fechas].sort((x, y) => x - y)).toEqual(fechas);
    expect(lista.find(x => x.contratacionId === a.contratacionId)).toMatchObject({ solicitudId: a.solicitudId, abiertas: 1, atendidas: 1, resueltas: 0, total: 2 });
    expect(lista.find(x => x.contratacionId === b.contratacionId)).toMatchObject({ abiertas: 0, atendidas: 0, resueltas: 0, total: 0 });
    expect(JSON.stringify(lista)).not.toMatch(/cuenta|texto|respuesta/i);
    expect(await api().cierresPendientes(1)).toHaveLength(1);
  });
  test('las consultas usan los índices de cierres pendientes y de observaciones por contratación, no recorridos completos', async () => {
    const q = e.db.createQueryRunner();
    await q.connect(); await q.startTransaction();
    try {
      await q.query('SET LOCAL enable_seqscan = off');
      const plan = async (sql: string, params: unknown[]) => ((await q.query(`EXPLAIN (COSTS OFF) ${sql}`, params)) as Record<string, string>[]).map(f => f['QUERY PLAN']).join('\n');
      const cierres = await plan(`SELECT c.id, c.solicitud_id, t.creada_en FROM contrataciones c JOIN contrataciones_transiciones t ON t.contratacion_id = c.id AND t.hacia = 'CIERRE_SOLICITADO'
        WHERE c.estado = 'CIERRE_SOLICITADO' ORDER BY t.creada_en, c.id LIMIT $1`, [100]);
      const conteos = await plan('SELECT estado, count(*) FROM seguimiento_observaciones WHERE contratacion_id = $1 GROUP BY estado', ['00000000-0000-4000-8000-000000000000']);
      console.log('PLAN cierres pendientes\n' + cierres + '\nPLAN conteos\n' + conteos);
      expect(cierres).toMatch(/contrataciones_transiciones_por_hacia|contrataciones_cierre_pendiente/);
      expect(conteos).toMatch(/seguimiento_observaciones_(por_estado|numero_unico)/);
    } finally { await q.rollbackTransaction(); await q.release(); }
  });
});

describe('latencia (SC-506)', () => {
  test('con 200 observaciones en una contratación, la consulta de la primera página responde con p95 < 2 s', async () => {
    const c = await conCierreSolicitado(e);
    await e.db.query(`INSERT INTO seguimiento_observaciones (id, contratacion_id, numero, autor_cuenta_id, texto, estado, version, creada_en, actualizada_en)
      SELECT gen_random_uuid(), $1, g, (SELECT cliente_cuenta_id FROM contrataciones WHERE id = $1), 'Observación de volumen número ' || g, 'ABIERTA', 1, now(), now() FROM generate_series(1, 200) g`, [c.contratacionId]);
    expect(await filas('SELECT count(*)::int AS n FROM seguimiento_observaciones WHERE contratacion_id = $1', c.contratacionId)).toEqual([{ n: 200 }]);
    const tiempos: number[] = [];
    for (let i = 0; i < 40; i++) {
      const t0 = performance.now();
      const r = await e.seguimiento(i % 2 ? c.clienteToken : c.prestadorToken, c.contratacionId, '?tamano=20').expect(200);
      tiempos.push(performance.now() - t0);
      expect(r.body.total).toBe(200); expect(r.body.elementos).toHaveLength(20);
    }
    tiempos.sort((x, y) => x - y);
    expect(tiempos[Math.ceil(tiempos.length * 0.95) - 1]).toBeLessThan(2000);
    const pend = performance.now(); await api().cierresPendientes(100); expect(performance.now() - pend).toBeLessThan(2000);
  }, 120000);
});
