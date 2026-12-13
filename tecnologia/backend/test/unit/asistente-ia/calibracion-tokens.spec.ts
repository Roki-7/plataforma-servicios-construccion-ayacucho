import {
  type Fetch007, ejecutarCalibracion007, maximoSolicitudes007, pausaEntreSolicitudesMs007, planCalibracion007, proponerCalibracion007, revisionApi007, urlCountTokens007,
} from '../../../scripts/calibracion-tokens-007.js';
import { partesFijas007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { GeminiInteractions007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { leerCorpusD705 } from '../../soporte/asistente-ia/evaluacion-d705.js';

/** T045/T047 · Herramienta de calibración con `countTokens`, verificada sin red ni clave real. */
const CLAVE = 'CLAVE-FICTICIA-0123456789-NO-REAL';
const corpus = leerCorpusD705();
const vocabulario = corpus.catalogoReferencia.clasificaciones.map(c => ({ nombre: c.nombre, padre: c.padre }));
const texto = corpus.casos.map(c => c.descripcion).reduce((a, b) => (b.length > a.length ? b : a));
const sinEspera = { esperar: async () => {} };

function simulado(tokens: (cuerpo: Record<string, unknown>, n: number) => { status: number; cuerpo?: unknown }) {
  const llamadas: { url: string; headers: Record<string, string>; redirect: string; cuerpo: Record<string, unknown> }[] = [];
  const enviar: Fetch007 = async (url, init) => {
    const cuerpo = JSON.parse(init.body) as Record<string, unknown>;
    llamadas.push({ url, headers: init.headers, redirect: init.redirect, cuerpo });
    const r = tokens(cuerpo, llamadas.length);
    return { status: r.status, json: async () => r.cuerpo };
  };
  return { enviar, llamadas };
}
const textoDe = (c: Record<string, unknown>) => (c['contents'] as { parts: { text: string }[] }[] | undefined)?.[0]?.parts[0]?.text ?? '';
/** Simula ~4 caracteres por token; el esquema en `generateContentRequest` no se cuenta (caso que el PO pidió no presuponer). */
const cuatro = (c: Record<string, unknown>) => ({ status: 200, cuerpo: { totalTokens: Math.max(1, Math.ceil((c['generateContentRequest'] ? 700 : textoDe(c).length) / 4)) } });

describe('plan de calibración (fase 1 autorizada: hasta 90 countTokens, datos ficticios)', () => {
  it('cabe exactamente en el tope: base, lista, 85 etiquetas y 2 solicitudes completas, con las etiquetas antes de las solicitudes', () => {
    const plan = planCalibracion007(vocabulario, texto);
    expect(plan).toHaveLength(maximoSolicitudes007);
    expect(plan.filter(m => m.tipo === 'etiqueta')).toHaveLength(85);
    expect(plan.slice(-2).map(m => m.tipo)).toEqual(['solicitud', 'solicitud-esquema']);
    expect(new Set(plan.map(m => m.id)).size).toBe(plan.length);
  });

  it('un catálogo que exigiría más de 90 solicitudes no se planifica', () => {
    const grande = [...vocabulario, ...Array.from({ length: 6 }, (_, i) => ({ nombre: `Ficticia ${i}`, padre: null }))];
    expect(() => planCalibracion007(grande, texto)).toThrow('tope autorizado');
  });

  it('solo envía instrucciones, esquema, nombres del catálogo y el texto sintético del corpus', () => {
    const permitido = new Set([partesFijas007().instrucciones, partesFijas007().esqueleto, texto, ...vocabulario.map(v => v.nombre)]);
    for (const m of planCalibracion007(vocabulario, texto)) {
      const t = m.cuerpo['generateContentRequest'] ? (m.cuerpo['generateContentRequest'] as Record<string, unknown>) : m.cuerpo;
      const valor = textoDe(t);
      if (m.tipo !== 'lista') expect(permitido.has(valor)).toBe(true);
    }
  });
});

describe('ejecución de la calibración (transporte simulado)', () => {
  it('usa el host y la ruta fijos, la clave solo en cabecera, sin redirecciones; no registra la clave ni cuerpos', async () => {
    const { enviar, llamadas } = simulado(cuatro);
    const e = await ejecutarCalibracion007(planCalibracion007(vocabulario, texto), CLAVE, enviar, sinEspera);
    expect(e.solicitudes).toBe(90);
    expect(e.fallo).toBeUndefined();
    expect(new Set(llamadas.map(l => l.url))).toEqual(new Set([urlCountTokens007]));
    expect(urlCountTokens007).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:countTokens');
    for (const l of llamadas) {
      expect([l.redirect, l.headers['x-goog-api-key'], l.headers['api-revision']]).toEqual(['error', CLAVE, revisionApi007]);
      expect(JSON.stringify(l.cuerpo)).not.toContain(CLAVE);
    }
    expect(JSON.stringify(e)).not.toContain(CLAVE);
    expect(Object.keys(e.resultados[0]!).sort()).toEqual(['id', 'tipo', 'totalTokens']);
  });

  it.each([
    ['HTTP 429', () => ({ status: 429, cuerpo: { error: { message: 'secreto del proveedor' } } }), 'http-429'],
    ['respuesta sin totalTokens', () => ({ status: 200, cuerpo: { otra: 1 } }), 'respuesta'],
    ['totalTokens no entero', () => ({ status: 200, cuerpo: { totalTokens: 1.5 } }), 'respuesta'],
  ])('se detiene en el primer fallo (%s), sin reintentar ni copiar el cuerpo', async (_n, r, motivo) => {
    const { enviar, llamadas } = simulado((c, n) => (n === 3 ? r() : cuatro(c)));
    const e = await ejecutarCalibracion007(planCalibracion007(vocabulario, texto), CLAVE, enviar, sinEspera);
    expect([llamadas.length, e.solicitudes, e.resultados.length, e.fallo]).toEqual([3, 3, 2, { id: 'M03', motivo }]);
    expect(JSON.stringify(e)).not.toContain('secreto');
  });

  it('respeta como máximo 10 solicitudes por minuto (tope global y 15 RPM del proyecto), aunque se pida una pausa menor', async () => {
    const esperas: number[] = [];
    const { enviar } = simulado(cuatro);
    await ejecutarCalibracion007(planCalibracion007(vocabulario, texto), CLAVE, enviar, { pausaMs: 10, esperar: async ms => { esperas.push(ms); } });
    expect(esperas).toHaveLength(89);
    expect(Math.min(...esperas)).toBe(pausaEntreSolicitudesMs007);
    expect(Math.floor(60_000 / pausaEntreSolicitudesMs007) + 1).toBeLessThanOrEqual(10);
  });

  it('un fallo de transporte también detiene la ejecución', async () => {
    const e = await ejecutarCalibracion007(planCalibracion007(vocabulario, texto), CLAVE, async () => { throw new Error(`fallo ${CLAVE}`); }, sinEspera);
    expect([e.solicitudes, e.fallo]).toEqual([1, { id: 'M01', motivo: 'transporte' }]);
    expect(JSON.stringify(e)).not.toContain(CLAVE);
  });

  it('rechaza una clave con formato inválido y un plan mayor que el tope sin enviar nada', async () => {
    const { enviar, llamadas } = simulado(cuatro);
    await expect(ejecutarCalibracion007(planCalibracion007(vocabulario, texto), 'corta', enviar, sinEspera)).rejects.toThrow('formato');
    const largo = [...planCalibracion007(vocabulario, texto), ...planCalibracion007(vocabulario, texto).slice(0, 1)];
    await expect(ejecutarCalibracion007(largo, CLAVE, enviar, sinEspera)).rejects.toThrow('tope');
    expect(llamadas).toHaveLength(0);
  });
});

describe('propuesta de calibración (provisional hasta contrastar con interacciones autorizadas)', () => {
  it('deriva base con margen, etiquetas y margen por entrada; detecta que el esquema no se contabilizó', async () => {
    const { enviar } = simulado(cuatro);
    const e = await ejecutarCalibracion007(planCalibracion007(vocabulario, texto), CLAVE, enviar, sinEspera);
    const p = proponerCalibracion007(e, vocabulario, texto, 'evidencia ficticia');
    expect(p.provisional).toBe(true);
    expect(p.calibracion.modelo).toBe('gemini-3.5-flash-lite');
    expect(p.calibracion.huellaBase).toBe(partesFijas007().huella);
    expect(p.calibracion.tokensBase).toBe(Math.ceil((p.analisis.instrucciones + p.analisis.esqueleto + 64) * 1.1));
    expect(p.calibracion.margenPorEntrada).toBeGreaterThanOrEqual(2);
    expect(p.analisis.efectoEsquema).toBe(0);
    expect(p.analisis.pendiente).toContain('interacciones reales autorizadas');
    // La propuesta es utilizable por el adaptador y, con ~4 c/token, acredita el catálogo completo dentro de 2 048.
    const g = new GeminiInteractions007({ claveApi: CLAVE, modelo: 'gemini-3.5-flash-lite', transporte: async () => { throw new Error('sin red'); }, calibracion: p.calibracion });
    expect(g.cotaAcreditada(vocabulario)).toBe(true);
    expect(p.analisis.cotaCalibradaReferencia).toBeLessThanOrEqual(2048);
  });

  it('sin todas las etiquetas no propone calibración; con fallo solo en M05 sí (efecto del esquema desconocido)', async () => {
    const parcial = simulado((c, n) => (n === 10 ? { status: 500 } : cuatro(c)));
    const e1 = await ejecutarCalibracion007(planCalibracion007(vocabulario, texto), CLAVE, parcial.enviar, sinEspera);
    expect(() => proponerCalibracion007(e1, vocabulario, texto, 'x')).toThrow('Faltan mediciones');
    const sinEsquema = simulado((c, n) => (n === 90 ? { status: 400 } : cuatro(c)));
    const e2 = await ejecutarCalibracion007(planCalibracion007(vocabulario, texto), CLAVE, sinEsquema.enviar, sinEspera);
    expect(e2.fallo).toEqual({ id: 'M05', motivo: 'http-400' });
    expect(proponerCalibracion007(e2, vocabulario, texto, 'x').analisis.efectoEsquema).toBeNull();
  });
});
