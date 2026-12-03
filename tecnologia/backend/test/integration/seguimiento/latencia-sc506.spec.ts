import { performance } from 'node:perf_hooks';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { SEGUIMIENTO_API_005 } from '../../../src/composicion/seguimiento-005.js';
import type { SeguimientoApi } from '../../../src/modulos/seguimiento/api-publica.js';
import { conCierreSolicitado, montar005, type Confirmada, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// SC-506 / T010 / T030 · Volumen: 120 contrataciones en cierre solicitado con 20 observaciones cada una (2 400 filas).
// Las contrataciones se crean con la API real; las observaciones, por SQL con el mismo trigger de numeración.
const CONTRATOS = 120; const OBSERVACIONES = 20;
let e: Entorno005; const contratos: (Confirmada & { versionCierre: number })[] = [];
beforeAll(async () => {
  e = await montar005();
  for (let i = 0; i < CONTRATOS; i += 10) contratos.push(...await Promise.all(Array.from({ length: Math.min(10, CONTRATOS - i) }, () => conCierreSolicitado(e))));
  for (const c of contratos) {
    await e.db.query(`INSERT INTO seguimiento_observaciones (id, contratacion_id, numero, autor_cuenta_id, texto, estado, respuesta, respondida_en, respondida_por_cuenta_id, version, creada_en, actualizada_en)
      SELECT gen_random_uuid(), $1, g, (SELECT cliente_cuenta_id FROM contrataciones WHERE id = $1), 'Observación de volumen número ' || g,
             CASE WHEN g % 4 = 0 THEN 'ATENDIDA' ELSE 'ABIERTA' END,
             CASE WHEN g % 4 = 0 THEN 'Respuesta de volumen número ' || g END, CASE WHEN g % 4 = 0 THEN now() END, CASE WHEN g % 4 = 0 THEN (SELECT prestador_cuenta_id FROM contrataciones WHERE id = $1) END, 1, now(), now() FROM generate_series(1, ${OBSERVACIONES}) g`, [c.contratacionId]);
  }
}, 900000);
afterAll(async () => { await e?.cerrar(); }, 120000);
const api = () => e.app.app.get<SeguimientoApi>(SEGUIMIENTO_API_005);
const p95 = (t: number[]) => [...t].sort((a, b) => a - b)[Math.ceil(t.length * 0.95) - 1]!;

describe('volumen de 120 contrataciones con 20 observaciones', () => {
  test('hay 2 400 observaciones repartidas de forma uniforme', async () => {
    const r = await e.db.query('SELECT count(*)::int AS n, count(DISTINCT contratacion_id)::int AS c FROM seguimiento_observaciones WHERE contratacion_id = ANY($1)', [contratos.map(c => c.contratacionId)]) as { n: number; c: number }[];
    expect(r[0]).toEqual({ n: CONTRATOS * OBSERVACIONES, c: CONTRATOS });
  }, 120000);
  test('la consulta de la primera página de 120 contrataciones distintas responde con p95 < 2 s y devuelve el total correcto', async () => {
    const tiempos: number[] = [];
    for (const [i, c] of contratos.entries()) {
      const t0 = performance.now();
      const r = await e.seguimiento(i % 2 ? c.clienteToken : c.prestadorToken, c.contratacionId, '?tamano=20').expect(200);
      tiempos.push(performance.now() - t0);
      expect(r.body.total).toBe(OBSERVACIONES); expect(r.body.elementos).toHaveLength(OBSERVACIONES);
    }
    console.log(`SC-506 consulta: p95=${p95(tiempos).toFixed(0)} ms, máx=${Math.max(...tiempos).toFixed(0)} ms (n=${tiempos.length})`);
    expect(p95(tiempos)).toBeLessThan(2000);
  }, 300000);
  test('cierresPendientes responde en menos de 2 s con más de 120 contrataciones pendientes y con conteos exactos', async () => {
    const t0 = performance.now(); const lista = await api().cierresPendientes(1000); const ms = performance.now() - t0;
    console.log(`SC-506 cierresPendientes: ${ms.toFixed(0)} ms (${lista.length} contrataciones)`);
    expect(ms).toBeLessThan(2000);
    expect(lista.length).toBeGreaterThanOrEqual(CONTRATOS);
    const una = lista.find(x => x.contratacionId === contratos[0]!.contratacionId);
    expect(una).toMatchObject({ abiertas: 15, atendidas: 5, resueltas: 0, total: 20 });
  }, 60000);
  test('el plan de consulta usa los índices con ese volumen', async () => {
    const plan = ((await e.db.query('EXPLAIN (COSTS OFF) SELECT estado, count(*) FROM seguimiento_observaciones WHERE contratacion_id = $1 GROUP BY estado', [contratos[0]!.contratacionId])) as Record<string, string>[]).map(f => f['QUERY PLAN']).join('\n');
    expect(plan).toMatch(/seguimiento_observaciones_(por_estado|numero_unico)/);
  });
});
