import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import type { ClasificacionVigente007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import type { CalibracionVocabulario007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import { partesFijas007, type Transporte007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { configurarAsistencia007 } from '../../../src/composicion/configuracion-asistencia-007.js';
import {
  AdmisionEvaluacion007, comprobarEntornoAislado007, componerEvaluacionAislada007, marcadoresEntornoNoAislado007, reservaNanoEvaluacion007,
} from '../../../src/composicion/evaluacion-aislada-007.js';
import {
  comprobarAutorizacionD705, cupoTotalD705, type EjecucionD705, ejecutarEvaluacionD705, enviosConsumidosD705, evaluarAceptacionD705, huellaCorpusD705,
  huellaEvaluacionD705, maximoEnUnMinuto, relojVirtualD705, transporteSimuladoD705, type EscenarioSimuladoD705, resumenMarkdownD705,
} from '../../../scripts/evaluacion-d705-007.js';
import type { ArchivoEvidencia007 } from '../../../scripts/proteccion-calibracion-007.js';
import { leerCorpusD705 } from '../../soporte/asistente-ia/evaluacion-d705.js';

/**
 * T051 limitada, T052 y T053 · Procedimiento de la evaluación D-705 verificado **solo con simuladores** (2026-12-12). Sin red, sin clave real y sin Gemini.
 */
const CLAVE = 'CLAVE-FICTICIA-0123456789-NO-REAL';
const ENV = { WASIMAKI_ESPECIFICACION: '007' } as const;
const corpus = leerCorpusD705();
const vigentes: ClasificacionVigente007[] = corpus.catalogoReferencia.clasificaciones.map(c => ({ id: c.nombre, nombre: c.nombre, categoriaPadreId: c.padre, nombrePadre: c.padre }));
const calibracion: CalibracionVocabulario007 = {
  modelo: 'gemini-3.5-flash-lite', huellaBase: partesFijas007().huella, tokensBase: 319, margenPorEntrada: 2, evidencia: 'prueba',
  tokensPorEtiqueta: Object.fromEntries(vigentes.map(v => [v.nombre, Math.ceil(v.nombre.length / 4)])),
};
const huella = huellaEvaluacionD705(corpus, calibracion);
const HUELLA_CORPUS_V1 = '1c4197c40b950d463c5d88033ecaa51871881b787ee03a52b03af5e238fd40c4';

async function ejecutar(n: 1 | 2, escenario: EscenarioSimuladoD705 = {}, transporte?: Transporte007) {
  const t = transporteSimuladoD705(corpus, escenario);
  const e = await ejecutarEvaluacionD705(corpus, vigentes, { ejecucion: n, simulada: true, clave: CLAVE, calibracion, huella, transporte: transporte ?? t, env: ENV, ...relojVirtualD705() });
  return { e, llamadas: t.llamadas() };
}
const real = (e: EjecucionD705): EjecucionD705 => ({ ...e, simulada: false });
const controles = { aprobados: true, fuente: 'prueba' };

let fetchEspiado: ReturnType<typeof jest.spyOn>;
beforeAll(() => { fetchEspiado = jest.spyOn(globalThis, 'fetch').mockImplementation(() => { throw new Error('La evaluación simulada no admite red.'); }); });
afterAll(() => { expect(fetchEspiado).not.toHaveBeenCalled(); fetchEspiado.mockRestore(); });

describe('T051 limitada · entorno aislado y uso público bloqueado', () => {
  it('exige WASIMAKI_ESPECIFICACION=007 y rechaza producción, Azure, identidad administrada y CI', () => {
    expect(() => comprobarEntornoAislado007(ENV)).not.toThrow();
    expect(() => comprobarEntornoAislado007({})).toThrow(/WASIMAKI_ESPECIFICACION=007/);
    expect(() => comprobarEntornoAislado007({ ...ENV, NODE_ENV: 'production' })).toThrow(/production/);
    for (const m of marcadoresEntornoNoAislado007) expect(() => comprobarEntornoAislado007({ ...ENV, [m]: 'x' })).toThrow(new RegExp(m));
    expect(() => comprobarEntornoAislado007({ ...ENV, CI: '' })).not.toThrow();
  });

  it('no compone nada fuera del entorno aislado ni sin cota acreditada para el catálogo completo', () => {
    const transporte: Transporte007 = async () => { throw new Error('no debe llamarse'); };
    const base = { claveApi: CLAVE, modelo: 'gemini-3.5-flash-lite' as const, calibracion, vigentes, transporte, cupo: 30 };
    expect(() => componerEvaluacionAislada007({ ...base, env: { ...ENV, WEBSITE_SITE_NAME: 'wasimaki' } })).toThrow(/WEBSITE_SITE_NAME/);
    const incompleta = { ...calibracion, tokensPorEtiqueta: Object.fromEntries(Object.entries(calibracion.tokensPorEtiqueta).slice(1)) };
    expect(() => componerEvaluacionAislada007({ ...base, env: ENV, calibracion: incompleta })).toThrow(/no está acreditada/);
    expect(componerEvaluacionAislada007({ ...base, env: ENV }).admision.envios).toEqual([]);
  });

  it('el modo real sigue sin ser seleccionable y ninguna pieza de la aplicación importa la composición de evaluación', () => {
    expect(() => configurarAsistencia007('gemini')).toThrow();
    const src = new URL('../../../src/', import.meta.url);
    const archivos = (d: string): string[] => readdirSync(d).flatMap(n => { const r = join(d, n); return statSync(r).isDirectory() ? archivos(r) : r.endsWith('.ts') ? [r] : []; });
    const todos = archivos(fileURLToPath(src));
    const importan = (patron: RegExp) => todos.filter(f => patron.test(readFileSync(f, 'utf8'))).map(f => f.replace(/\\/g, '/').replace(/^.*\/src\//, 'src/')).sort();
    expect(importan(/from '[^']*evaluacion-aislada-007\.js'/)).toEqual([]);
    // 2026-12-13: la demostración privada (`gemini-demo-privada`) es la única pieza de la aplicación que conecta el adaptador real.
    expect(importan(/from '[^']*asistente-ia\/gemini-interactions-007\.js'/)).toEqual(['src/composicion/asistencia-gemini-privada-007.ts', 'src/composicion/evaluacion-aislada-007.ts']);
  });
});

describe('T052 · admisión de la evaluación (D-704)', () => {
  it('solo admite cuentas ficticias de la evaluación', async () => {
    const a = new AdmisionEvaluacion007(30, () => 0);
    expect(await a.admitir('2f1c9a7e-0000-4000-8000-000000000001', 'k', 't')).toEqual({ tipo: 'indisponible' });
    expect((await a.admitir('cuenta-ficticia-d705-e1', 'k', 't')).tipo).toBe('reservada');
  });

  it('aplica 10 envíos por minuto en ventana deslizante y el cupo fijo', async () => {
    let t = 0;
    const a = new AdmisionEvaluacion007(12, () => t);
    for (let i = 0; i < 10; i++) { await a.admitir('cuenta-ficticia-d705-e1', `k${i}`, 't'); await a.despachar('x', async () => 1); t += 1000; }
    expect(await a.admitir('cuenta-ficticia-d705-e1', 'k10', 't')).toEqual({ tipo: 'limite', reintentarEnMs: 50_000 });
    t = 60_000;
    expect((await a.admitir('cuenta-ficticia-d705-e1', 'k11', 't')).tipo).toBe('reservada');
    expect((await a.admitir('cuenta-ficticia-d705-e1', 'k12', 't')).tipo).toBe('reservada');
    expect(await a.admitir('cuenta-ficticia-d705-e1', 'k13', 't')).toEqual({ tipo: 'presupuesto' });
    expect(a.presupuestoNano).toBe(12 * reservaNanoEvaluacion007);
  });

  it('mide el máximo de envíos en cualquier ventana de 60 s', () => {
    expect(maximoEnUnMinuto(Array.from({ length: 30 }, (_, i) => i * 6100))).toBe(10);
    expect(maximoEnUnMinuto(Array.from({ length: 11 }, (_, i) => i * 5000))).toBe(11);
  });
});

describe('T052 · ejecución con simulador por el caso de uso real', () => {
  it('un simulador correcto da 20/20 y 10/10 con 30 envíos, ≤ 10 por minuto y evidencia sin descripciones ni clave', async () => {
    const { e, llamadas } = await ejecutar(1);
    expect([e.envios, llamadas, e.completa, e.resumen, e.detenida]).toEqual([30, 30, true, { claras: 20, tratamientos: 10, umbralesCumplidos: true }, undefined]);
    expect(e.consumo.maximoEnviosEnUnMinuto).toBeLessThanOrEqual(10);
    expect(e.consumo.reservaNano).toBe(30 * reservaNanoEvaluacion007);
    expect(e.consumo.costeEstimadoNano).toBe(e.resultados.reduce((s, r) => s + r.uso['total_input_tokens']! * 300 + r.uso['total_output_tokens']! * 2500, 0));
    expect(e.resultados.every(r => r.enviado && r.http === 200 && r.uso['total_input_tokens']! <= r.cota)).toBe(true);
    const texto = JSON.stringify(e) + resumenMarkdownD705(e, 'x');
    expect(texto).not.toContain(CLAVE);
    for (const c of corpus.casos) expect([c.id, texto.includes(c.descripcion)]).toEqual([c.id, false]);
    expect(e.corpus).toEqual({ version: 'd705-corpus-v1', huella: HUELLA_CORPUS_V1 });
  });

  it('respeta los umbrales del corpus: 18/20 aprueba, 17/20 no; 9/10 aprueba, 8/10 no', async () => {
    const r18 = (await ejecutar(1, { errores: ['D705-01', 'D705-16'] })).e.resumen;
    const r17 = (await ejecutar(1, { errores: ['D705-01', 'D705-16', 'D705-19'] })).e.resumen;
    const t9 = (await ejecutar(1, { errores: ['D705-21'] })).e.resumen;
    const t8 = (await ejecutar(1, { errores: ['D705-21', 'D705-22'] })).e.resumen;
    expect([r18.claras, r18.umbralesCumplidos, r17.claras, r17.umbralesCumplidos]).toEqual([18, true, 17, false]);
    expect([t9.tratamientos, t9.umbralesCumplidos, t8.tratamientos, t8.umbralesCumplidos]).toEqual([9, true, 8, false]);
  });

  it('se detiene ante un 429 sin más envíos y la ejecución queda incompleta', async () => {
    const { e, llamadas } = await ejecutar(1, { http: { id: 'D705-12', status: 429 } });
    expect([e.envios, llamadas, e.completa, e.detenida, e.resumen.umbralesCumplidos]).toEqual([12, 12, false, { id: 'D705-12', motivo: 'saturacion-429' }, false]);
    expect(e.resultados.at(-1)).toMatchObject({ id: 'D705-12', estado: 'FALLO', http: 429, motivo: 'ASISTENCIA_NO_DISPONIBLE', error: { codigo: 429 } });
  });

  it('se detiene ante cualquier otro 4xx', async () => {
    const { e } = await ejecutar(2, { http: { id: 'D705-01', status: 400 } });
    expect([e.envios, e.detenida]).toEqual([1, { id: 'D705-01', motivo: 'http-400' }]);
  });

  it('un 500 aislado cuenta como fallo del caso y la ejecución continúa', async () => {
    const { e } = await ejecutar(1, { http: { id: 'D705-05', status: 500 } });
    expect([e.envios, e.completa, e.resumen.claras, e.resultados.find(r => r.id === 'D705-05')?.estado]).toEqual([30, true, 19, 'FALLO']);
  });

  it('tres fallos seguidos detienen la ejecución', async () => {
    const { e } = await ejecutar(1, { transporte: ['D705-03', 'D705-04', 'D705-05'] });
    expect([e.envios, e.detenida]).toEqual([5, { id: 'D705-05', motivo: 'fallos-seguidos' }]);
  });

  it('un uso real de entrada mayor que la cota detiene la ejecución', async () => {
    const t = transporteSimuladoD705(corpus);
    const inflado: Transporte007 = async (url, p) => {
      const r = await t(url, p);
      const d = JSON.parse(await r.text()) as { usage: Record<string, number> };
      d.usage['total_input_tokens'] = 2000;
      const texto = JSON.stringify(d);
      return { status: r.status, headers: { get: () => null }, text: async () => texto };
    };
    const { e } = await ejecutar(1, {}, inflado);
    expect([e.envios, e.detenida?.motivo]).toEqual([1, 'uso-real-mayor-que-la-cota']);
  });
});

describe('T052 · protección del cupo de 60 envíos reales', () => {
  const archivo = (nombre: string, d: unknown): ArchivoEvidencia007 => ({ nombre, contenido: JSON.stringify(d) });

  it('exige siempre la autorización expresa con la huella, también la primera vez', () => {
    expect(() => comprobarAutorizacionD705([], huella, 1, undefined)).toThrow(`AUTORIZO_EVALUACION_D705_007=${huella}`);
    expect(() => comprobarAutorizacionD705([], huella, 1, 'otra')).toThrow(/no está autorizada/);
    expect(() => comprobarAutorizacionD705([], huella, 1, huella)).not.toThrow();
  });

  it('no repite una ejecución ya iniciada, cuenta 30 por una marca sin resultado y no supera 60', () => {
    const inicio1 = archivo('d705-inicio-e1-s1.json', { huellaConfiguracion: huella, ejecucion: 1, envios: null });
    expect(() => comprobarAutorizacionD705([inicio1], huella, 1, huella)).toThrow(/ya se inició/);
    expect(enviosConsumidosD705([inicio1])).toBe(30);
    const res1 = archivo('d705-e1-s1.json', { simulada: false, huellaConfiguracion: huella, envios: 12 });
    expect(enviosConsumidosD705([inicio1, res1])).toBe(12);
    expect(() => comprobarAutorizacionD705([inicio1, res1], huella, 2, huella)).not.toThrow();
    const inicio2 = archivo('d705-inicio-e2-s2.json', { huellaConfiguracion: 'otra', ejecucion: 2, envios: null });
    const inicioB = archivo('d705-inicio-e1-s3.json', { huellaConfiguracion: 'otra', ejecucion: 1, envios: null });
    expect(enviosConsumidosD705([inicio1, inicio2, inicioB])).toBe(cupoTotalD705 + 30);
    expect(() => comprobarAutorizacionD705([inicio1, res1, inicio2], huella, 2, huella)).toThrow(/Cupo agotado/);
  });

  it('una evidencia simulada o ilegible en la carpeta real bloquea', () => {
    expect(() => enviosConsumidosD705([archivo('d705-e1-s1.json', { simulada: true })])).toThrow(/no es una ejecución real/);
    expect(() => enviosConsumidosD705([{ nombre: 'd705-inicio-e1-s1.json', contenido: '{' }])).toThrow(/ilegible/);
  });

  it('la huella es la misma para las dos ejecuciones y cambia con la calibración', () => {
    expect(huellaEvaluacionD705(corpus, calibracion)).toBe(huella);
    expect(huellaEvaluacionD705(corpus, { ...calibracion, tokensBase: 320 })).not.toBe(huella);
    expect(huellaCorpusD705(corpus)).toBe(HUELLA_CORPUS_V1);
  });
});

describe('T053 · aceptación', () => {
  it('acepta solo con las dos ejecuciones reales completas, misma configuración, umbrales en cada una y controles al 100 %', async () => {
    const e1 = real((await ejecutar(1, { errores: ['D705-01', 'D705-16'] })).e);
    const e2 = real((await ejecutar(2, { errores: ['D705-21'] })).e);
    expect(evaluarAceptacionD705(corpus, [e1, e2], controles)).toEqual({ aceptada: true, motivos: [] });
    const bajo = real((await ejecutar(2, { errores: ['D705-01', 'D705-16', 'D705-19'] })).e);
    expect(evaluarAceptacionD705(corpus, [e1, bajo], controles).motivos).toEqual(['Ejecución 2: 17/20 claras, por debajo de 18.']);
    expect(evaluarAceptacionD705(corpus, [e1], controles).aceptada).toBe(false);
    expect(evaluarAceptacionD705(corpus, [e1, { ...e2, simulada: true }], controles).motivos).toEqual(['Ejecución 2: es simulada; T053 solo acepta ejecuciones reales.']);
    expect(evaluarAceptacionD705(corpus, [e1, { ...e2, huellaConfiguracion: 'otra' }], controles).motivos).toEqual(['Las ejecuciones no comparten la misma configuración.']);
    expect(evaluarAceptacionD705(corpus, [e1, e2], { aprobados: false, fuente: 'x' }).aceptada).toBe(false);
    const detenida = real((await ejecutar(2, { http: { id: 'D705-30', status: 429 } })).e);
    expect(evaluarAceptacionD705(corpus, [e1, detenida], controles).motivos).toContain('Ejecución 2: incompleta (detenida en D705-30: saturacion-429).');
  });
});
