import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { montar006, type Entorno006 } from '../../soporte/notificaciones/escenarios.js';

// T056 · SC-601: con 1 000 avisos por cuenta, `GET /avisos` y `GET /avisos/resumen` responden con p95 < 500 ms por HTTP real, con otras 49 cuentas con 1 000 avisos cada una en la misma tabla (50 000 filas).
let e: Entorno006;
beforeAll(async () => { e = await montar006(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const p95 = (ms: number[]) => [...ms].sort((a, b) => a - b)[Math.ceil(ms.length * 0.95) - 1]!;

async function sembrar(cuentaId: string, n: number, desplazamiento: number) {
  await filas(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id, creado_en)
    SELECT $1::uuid, 'CIERRE_SOLICITADO', gen_random_uuid(), 'CIERRE_SOLICITADO:' || c.id::text || ':' || $1::uuid::text, c.id, timestamptz '2026-06-01T00:00:00Z' + ((g + $3::int) * interval '1 second')
    FROM (SELECT g, gen_random_uuid() AS id FROM generate_series(1, $2::int) g) c(g, id)`, cuentaId, n, desplazamiento);
}

describe('SC-601 · lectura con 1 000 avisos por cuenta y 50 cuentas', () => {
  test('lista, filtro de no leídos y resumen: p95 por debajo de 500 ms', async () => {
    const cuentas = [e.datos.clientes.clienteUno, e.datos.clientes.clienteDos, e.datos.prestadores.dario, e.datos.ambosPerfiles];
    for (const [i, c] of cuentas.entries()) await sembrar(c.cuentaId, 1000, i * 5000);
    // Otras 46 cuentas ficticias hasta completar 50 cuentas con 1 000 avisos cada una (sin sesión: solo pesan en la tabla y en los índices).
    for (let i = 0; i < 46; i += 1) await sembrar((await filas('SELECT gen_random_uuid()::text AS id'))[0]!['id'] as string, 1000, 100000 + i * 5000);
    await filas('ANALYZE avisos_negocio');
    expect(Number((await filas('SELECT count(*)::int AS n FROM avisos_negocio'))[0]!['n'])).toBeGreaterThanOrEqual(50000);

    const tokens = await Promise.all(cuentas.map(c => e.token(c)));
    const medidas: Record<'lista' | 'sinLeer' | 'resumen', number[]> = { lista: [], sinLeer: [], resumen: [] };
    const medir = async (clave: keyof typeof medidas, llamada: () => Promise<unknown>) => { const t = performance.now(); await llamada(); medidas[clave].push(performance.now() - t); };
    for (let ronda = 0; ronda < 15; ronda += 1) for (const tk of tokens) {
      await medir('lista', async () => (await e.avisos(tk, '?limite=50').expect(200)));
      await medir('sinLeer', async () => (await e.avisos(tk, '?limite=20&filtro=NO_LEIDOS').expect(200)));
      await medir('resumen', async () => (await e.resumen(tk).expect(200)));
    }
    const resumen = Object.fromEntries(Object.entries(medidas).map(([k, v]) => [k, { n: v.length, p95: Math.round(p95(v)), max: Math.round(Math.max(...v)) }]));
    process.stdout.write(`SC-601 ${JSON.stringify(resumen)}\n`);
    for (const [clave, v] of Object.entries(medidas)) expect([clave, p95(v) < 500]).toEqual([clave, true]);
  }, 600000);
});
