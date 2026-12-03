import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, confirmada, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// PR09 · SC-501 · concurrencia de cierre, observaciones y conformidad (FR-519). Cada ronda crea su propia contratación: no comparten filas.
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const SIMULTANEAS = 10;
const RONDAS = 100;
const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const una = async (sql: string, ...p: unknown[]) => (await filas(sql, ...p))[0]!;
const admitidos = [200, 201, 409, 422];

/** Invariante global: jamás existe una contratación FINALIZADA con una observación ABIERTA, y FINALIZADA va siempre con su solicitud COMPLETADA. */
async function invariante(contratacionId: string, solicitudId: string) {
  const c = (await una('SELECT estado FROM contrataciones WHERE id = $1', contratacionId))['estado'];
  const abiertas = (await una("SELECT count(*)::int AS n FROM seguimiento_observaciones WHERE contratacion_id = $1 AND estado = 'ABIERTA'", contratacionId))['n'] as number;
  const sol = (await una('SELECT estado FROM solicitudes WHERE id = $1', solicitudId))['estado'];
  if (c === 'FINALIZADA') { expect(abiertas).toBe(0); expect(sol).toBe('COMPLETADA'); }
  else { expect(sol).toBe('CONTRATADA'); }
  return { estado: c as string, abiertas };
}

describe('SC-501 · rondas simultáneas', () => {
  test(`${RONDAS} rondas × ${SIMULTANEAS} peticiones mezcladas de conformidad y observación sobre una misma contratación: nunca FINALIZADA con una ABIERTA`, async () => {
    let finalizadas = 0; let conObservacion = 0;
    for (let ronda = 0; ronda < RONDAS; ronda += 1) {
      const c = await conCierreSolicitado(e);
      const peticiones = Array.from({ length: SIMULTANEAS }, (_, i) => i % 2 === 0
        ? e.conformidad(c.clienteToken, c.contratacionId, { version: c.version })
        : e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(i) }));
      const rs = await Promise.all(peticiones);
      for (const r of rs) expect([ronda, admitidos.includes(r.status), r.status < 500]).toEqual([ronda, true, true]);
      const conformidades = rs.filter((_, i) => i % 2 === 0); const observaciones = rs.filter((_, i) => i % 2 === 1);
      expect(conformidades.filter(r => r.status === 200).length).toBeLessThanOrEqual(1);
      const { estado, abiertas } = await invariante(c.contratacionId, c.solicitudId);
      if (estado === 'FINALIZADA') {
        finalizadas += 1;
        expect(conformidades.filter(r => r.status === 200)).toHaveLength(1);
        // Las observaciones que ganaron la carrera ya estaban resueltas por conformidad o rechazadas por el estado; ninguna creada después.
        for (const r of observaciones.filter(x => x.status !== 201)) expect(['ESTADO_INCOMPATIBLE', 'CONFLICTO_CONCURRENTE']).toContain(r.body.codigo);
        expect(abiertas).toBe(0);
      } else {
        conObservacion += 1;
        expect(conformidades.every(r => r.status !== 200)).toBe(true);
        for (const r of conformidades) expect(['OBSERVACIONES_ABIERTAS', 'CONFLICTO_CONCURRENTE']).toContain(r.body.codigo);
      }
    }
    // La mezcla debe haber ejercitado ambos desenlaces o, al menos, el invariante en todas las rondas.
    expect(finalizadas + conObservacion).toBe(RONDAS);
  }, 900000);

  test('20 rondas × 10 solicitudes simultáneas de cierre: exactamente una tiene éxito y deja una sola transición', async () => {
    for (let ronda = 0; ronda < 20; ronda += 1) {
      const c = await confirmada(e);
      const rs = await Promise.all(Array.from({ length: SIMULTANEAS }, () => e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version })));
      expect([ronda, rs.filter(r => r.status === 200).length]).toEqual([ronda, 1]);
      for (const r of rs.filter(x => x.status !== 200)) expect([ronda, r.status]).toEqual([ronda, 409]);
      expect((await una("SELECT count(*)::int AS n FROM contrataciones_transiciones WHERE contratacion_id = $1 AND hacia = 'CIERRE_SOLICITADO'", c.contratacionId))['n']).toBe(1);
    }
  }, 600000);

  test('20 rondas × 10 conformidades simultáneas: exactamente una finaliza y deja una sola transición, una sola bitácora y un solo aviso', async () => {
    for (let ronda = 0; ronda < 20; ronda += 1) {
      const c = await conCierreSolicitado(e);
      const rs = await Promise.all(Array.from({ length: SIMULTANEAS }, () => e.conformidad(c.clienteToken, c.contratacionId, { version: c.version })));
      expect([ronda, rs.filter(r => r.status === 200).length]).toEqual([ronda, 1]);
      for (const r of rs.filter(x => x.status !== 200)) expect([ronda, r.status]).toEqual([ronda, 409]);
      expect((await una("SELECT count(*)::int AS n FROM contrataciones_transiciones WHERE contratacion_id = $1 AND hacia = 'FINALIZADA'", c.contratacionId))['n']).toBe(1);
      expect((await una("SELECT count(*)::int AS n FROM solicitudes_bitacora WHERE solicitud_id = $1 AND tipo = 'COMPLETADA'", c.solicitudId))['n']).toBe(1);
      expect((await una("SELECT count(*)::int AS n FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'CONTRATACION_FINALIZADA'", c.contratacionId))['n']).toBe(1);
    }
  }, 600000);
});

describe('parejas de carrera', () => {
  test('observar × conformidad en ambos órdenes de lanzamiento: el desenlace es siempre coherente', async () => {
    for (let ronda = 0; ronda < 10; ronda += 1) {
      const c = await conCierreSolicitado(e);
      const observar = () => e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() });
      const conformidad = () => e.conformidad(c.clienteToken, c.contratacionId, { version: c.version });
      const [a, b] = (ronda % 2 === 0 ? await Promise.all([observar(), conformidad()]) : (await Promise.all([conformidad(), observar()])).reverse()) as [Awaited<ReturnType<typeof observar>>, Awaited<ReturnType<typeof conformidad>>];
      const { estado } = await invariante(c.contratacionId, c.solicitudId);
      if (a.status === 201) { expect(b.status).toBe(409); expect(b.body.codigo).toBe('OBSERVACIONES_ABIERTAS'); expect(estado).toBe('CIERRE_SOLICITADO'); }
      else { expect(b.status).toBe(200); expect(['ESTADO_INCOMPATIBLE']).toContain(a.body.codigo); expect(estado).toBe('FINALIZADA'); }
    }
  }, 300000);

  test('atender × conformidad: gana la conformidad (OBSERVACIONES_ABIERTAS) o gana la respuesta y la conformidad la resuelve por CONFORMIDAD', async () => {
    for (let ronda = 0; ronda < 10; ronda += 1) {
      const c = await conCierreSolicitado(e);
      const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
      const [atendida, conf] = await Promise.all([e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }), e.conformidad(c.clienteToken, c.contratacionId, { version: c.version })]);
      const { estado } = await invariante(c.contratacionId, c.solicitudId);
      const fila = await una('SELECT estado, resolucion FROM seguimiento_observaciones WHERE id = $1', o.body.observacionId);
      if (conf.status === 200) { expect(estado).toBe('FINALIZADA'); expect(atendida.status).toBe(200); expect(fila).toEqual({ estado: 'RESUELTA', resolucion: 'CONFORMIDAD' }); }
      else { expect(conf.body.codigo).toBe('OBSERVACIONES_ABIERTAS'); expect(estado).toBe('CIERRE_SOLICITADO'); expect(fila['estado']).toBe('ATENDIDA'); }
    }
  }, 300000);

  test('resolver × conformidad sobre una atendida: la observación queda RESUELTA una sola vez, por el cliente o por la conformidad', async () => {
    for (let ronda = 0; ronda < 10; ronda += 1) {
      const c = await conCierreSolicitado(e);
      const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
      await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
      const [res, conf] = await Promise.all([e.resolver(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 2 }), e.conformidad(c.clienteToken, c.contratacionId, { version: c.version })]);
      await invariante(c.contratacionId, c.solicitudId);
      const fila = await una('SELECT estado, resolucion, version FROM seguimiento_observaciones WHERE id = $1', o.body.observacionId);
      expect(fila['estado']).toBe('RESUELTA'); expect(fila['version']).toBe(3);
      if (res.status === 200) expect(fila['resolucion']).toBe('CLIENTE'); else { expect(fila['resolucion']).toBe('CONFORMIDAD'); expect(conf.status).toBe(200); expect(['ESTADO_INCOMPATIBLE', 'OBSERVACION_NO_ATENDIDA', 'CONFLICTO_CONCURRENTE']).toContain(res.body.codigo); }
    }
  }, 300000);
});
