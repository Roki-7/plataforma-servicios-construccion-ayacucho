import { mkdirSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, montar004, relojControlable, type Entorno004, type Escenario004 } from '../../soporte/contratacion/escenarios.js';

// SC-407 · latencia REAL de las lecturas de la 004 con un volumen cargado por la API: cada medición cronometra la petición HTTP completa (autenticación, autorización,
// consulta y serialización) con `performance.now()`. El contador de sentencias no sustituye a esta medición. Los resultados quedan en tecnologia/.local/evidencia/004/.
const CONTRATACIONES = 120; const MUESTRAS = 200; const CONCURRENCIA = 5; const LIMITE_P95_MS = 2000;
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const percentil = (valores: number[], p: number): number => { const o = [...valores].sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.ceil(p / 100 * o.length) - 1)]!; };
const resumen = (valores: number[]) => ({ muestras: valores.length, minMs: Math.min(...valores), p50Ms: percentil(valores, 50), p95Ms: percentil(valores, 95), p99Ms: percentil(valores, 99), maxMs: Math.max(...valores),
  mediaMs: valores.reduce((a, b) => a + b, 0) / valores.length });
async function medir(n: number, concurrencia: number, peticion: (i: number) => Promise<{ status: number }>): Promise<number[]> {
  const tiempos: number[] = []; let siguiente = 0;
  await Promise.all(Array.from({ length: concurrencia }, async () => {
    for (let i = siguiente++; i < n; i = siguiente++) {
      const t = performance.now(); const r = await peticion(i); const dt = performance.now() - t;
      if (r.status !== 200) throw new Error(`Respuesta inesperada ${r.status} en la medición ${i}`);
      tiempos.push(dt);
    }
  }));
  return tiempos;
}

describe('SC-407 · p95 de lista, detalle e historial por debajo de 2 s', () => {
  test(`con ${CONTRATACIONES} contrataciones de un mismo cliente y de un mismo prestador, en los cuatro estados`, async () => {
    const escenarios: { s: Escenario004; id: string }[] = [];
    const inicio = performance.now();
    for (let i = 0; i < CONTRATACIONES; i += 1) {
      const s = await escenario004(e, { cliente: 'clienteUno' });
      const r = await elegirDe(e, s, 'ana').expect(201);
      escenarios.push({ s, id: r.body.contratacionId });
      const v = i % 4;
      if (v === 1) await e.confirmar(s.cotizaciones.ana!.token, r.body.contratacionId, { version: 1 }).expect(200);
      else if (v === 2) await e.rechazar(s.cotizaciones.ana!.token, r.body.contratacionId, { version: 1 }).expect(200);
      else if (v === 3) await e.retirar(s.clienteToken, r.body.contratacionId, { version: 1 }).expect(200);
    }
    const cargaMs = performance.now() - inicio;
    const cliente = escenarios[0]!.s.clienteToken; const prestador = escenarios[0]!.s.cotizaciones.ana!.token;
    const total = (await e.contrataciones(cliente).expect(200)).body.total as number;
    expect(total).toBeGreaterThanOrEqual(CONTRATACIONES);

    const casos: [string, number, (i: number) => Promise<{ status: number }>][] = [
      ['lista del cliente (20 por página)', 1, () => e.contrataciones(cliente)],
      ['lista del cliente (50 por página)', 1, () => e.contrataciones(cliente, '?tamano=50')],
      ['lista del prestador filtrada por estado', 1, () => e.contrataciones(prestador, '?rol=PRESTADOR&estado=CONFIRMADA')],
      ['detalle', 1, i => e.contratacion(cliente, escenarios[i % escenarios.length]!.id)],
      ['historial', 1, i => e.historial(prestador, escenarios[i % escenarios.length]!.id)],
      [`lista con ${CONCURRENCIA} clientes simultáneos`, CONCURRENCIA, () => e.contrataciones(cliente, '?tamano=50')],
      [`detalle con ${CONCURRENCIA} lecturas simultáneas`, CONCURRENCIA, i => e.contratacion(prestador, escenarios[i % escenarios.length]!.id)],
    ];
    const resultados: Record<string, ReturnType<typeof resumen>> = {};
    await medir(20, 1, () => e.contrataciones(cliente));   // calentamiento: abre conexiones y compila las sentencias
    for (const [nombre, concurrencia, peticion] of casos) resultados[nombre] = resumen(await medir(MUESTRAS, concurrencia, peticion));

    mkdirSync(new URL('../../../../.local/evidencia/004/', import.meta.url), { recursive: true });
    writeFileSync(new URL('../../../../.local/evidencia/004/sc407-latencia.json', import.meta.url), JSON.stringify({
      criterio: 'SC-407: p95 < 2000 ms', fecha: new Date().toISOString(), node: process.version, contratacionesDelCliente: total, contratacionesCreadas: CONTRATACIONES, cargaMs: Math.round(cargaMs),
      muestrasPorCaso: MUESTRAS, metodo: 'performance.now() alrededor de la petición HTTP completa contra la aplicación real y PostgreSQL real; incluye autenticación y autorización', resultados,
    }, null, 2));
    for (const [nombre, r] of Object.entries(resultados)) expect([nombre, r.p95Ms < LIMITE_P95_MS]).toEqual([nombre, true]);
  }, 900000);
});
