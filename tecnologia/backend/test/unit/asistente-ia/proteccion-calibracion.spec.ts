import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modeloCalibracion007, planCalibracion007 } from '../../../scripts/calibracion-tokens-007.js';
import {
  type ArchivoEvidencia007, adquirirBloqueo007, calibracionPrevia007, comprobarRepeticion007, ejecucionCompletada007, huellaConfiguracion007, leerEvidencias007, nombreBloqueo007,
} from '../../../scripts/proteccion-calibracion-007.js';
import { partesFijas007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { leerCorpusD705 } from '../../soporte/asistente-ia/evaluacion-d705.js';

/** T061 · Protección contra repeticiones y ejecuciones simultáneas de la calibración (decisión del PO del 2026-12-11). Sin red ni clave. */
const corpus = leerCorpusD705();
const vocabulario = corpus.catalogoReferencia.clasificaciones.map(c => ({ nombre: c.nombre, padre: c.padre }));
const texto = corpus.casos.map(c => c.descripcion).reduce((a, b) => (b.length > a.length ? b : a));
const plan = planCalibracion007(vocabulario, texto);
const huella = huellaConfiguracion007(plan);
const base = partesFijas007().huella;

const resultadosDe = (p = plan) => p.map(m => ({ id: m.id, tipo: m.tipo, ...(m.etiqueta === undefined ? {} : { etiqueta: m.etiqueta }), totalTokens: 7 }));
const archivo = (nombre: string, datos: unknown): ArchivoEvidencia007 => ({ nombre, contenido: JSON.stringify(datos) });
const completa = (extra: Record<string, unknown> = {}) => ({ modelo: modeloCalibracion007, solicitudes: plan.length, resultados: resultadosDe(), ...extra });
const propuesta = (huellaBase = base) => ({ provisional: true, calibracion: { modelo: modeloCalibracion007, huellaBase } });

describe('huella de la configuración', () => {
  it('es estable y cambia si cambian el catálogo o el texto', () => {
    expect(huellaConfiguracion007(planCalibracion007(vocabulario, texto))).toBe(huella);
    expect(huella).toMatch(/^[0-9a-f]{64}$/);
    expect(huellaConfiguracion007(planCalibracion007(vocabulario.slice(1), texto))).not.toBe(huella);
    expect(huellaConfiguracion007(planCalibracion007(vocabulario, `${texto}.`))).not.toBe(huella);
  });
});

describe('detección de una calibración ya completada', () => {
  it('sin evidencias o con solo un plan, no hay calibración completada', () => {
    expect(ejecucionCompletada007([], plan, huella, base)).toBeNull();
    expect(ejecucionCompletada007([archivo('plan-x.json', { huellaConfiguracion: huella })], plan, huella, base)).toBeNull();
  });

  it('reconoce una ejecución nueva completa con la misma huella', () => {
    expect(ejecucionCompletada007([archivo('ejecucion-a.json', completa({ huellaConfiguracion: huella }))], plan, huella, base)).toBe('ejecucion-a.json');
  });

  it.each([
    ['con fallo', completa({ huellaConfiguracion: huella, fallo: { id: 'E070', motivo: 'transporte' } })],
    ['de otra configuración', completa({ huellaConfiguracion: 'b'.repeat(64) })],
    ['de otro modelo', completa({ huellaConfiguracion: huella, modelo: 'gemini-3.1-flash-lite' })],
    ['incompleta', { ...completa({ huellaConfiguracion: huella }), resultados: resultadosDe().slice(0, 72) }],
  ])('no cuenta una ejecución %s', (_n, datos) => {
    expect(ejecucionCompletada007([archivo('ejecucion-a.json', datos)], plan, huella, base)).toBeNull();
  });

  it('reconoce una ejecución anterior a la protección (sin huella) por sus mediciones y la huella base de su propuesta', () => {
    const archivos = [archivo('ejecucion-s1.json', completa()), archivo('propuesta-s1.json', propuesta())];
    expect(ejecucionCompletada007(archivos, plan, huella, base)).toBe('ejecucion-s1.json');
  });

  it.each([
    ['sin propuesta', [archivo('ejecucion-s1.json', completa())]],
    ['con propuesta de otras instrucciones', [archivo('ejecucion-s1.json', completa()), archivo('propuesta-s1.json', propuesta('c'.repeat(64)))]],
    ['con la propuesta de otro sello', [archivo('ejecucion-s1.json', completa()), archivo('propuesta-s2.json', propuesta())]],
    ['con otras etiquetas', [archivo('ejecucion-s1.json', { ...completa(), resultados: resultadosDe(planCalibracion007(vocabulario.slice(1), texto)) }), archivo('propuesta-s1.json', propuesta())]],
  ])('no reconoce una ejecución anterior %s', (_n, archivos) => {
    expect(ejecucionCompletada007(archivos, plan, huella, base)).toBeNull();
  });

  it('una evidencia ilegible bloquea (cierre seguro)', () => {
    expect(() => ejecucionCompletada007([{ nombre: 'ejecucion-roto.json', contenido: '{' }], plan, huella, base)).toThrow('ilegible');
  });

  const carpetaReal = fileURLToPath(new URL('../../../../.local/evidencia/007/calibracion-tokens/', import.meta.url));
  (existsSync(carpetaReal) ? it : it.skip)('las evidencias reales del 2026-12-10 siguen bloqueando una nueva calibración aunque el esquema haya cambiado', () => {
    const archivos = leerEvidencias007(carpetaReal);
    // Al quitar minItems/maxItems (2026-12-11) la huella base cambió: ya no es una calibración «equivalente»...
    expect(ejecucionCompletada007(archivos, plan, huella, base)).toBeNull();
    // ...pero sí una calibración previa del mismo modelo, que exige autorización explícita para repetir.
    expect(calibracionPrevia007(archivos, plan, huella, base)).toMatch(/^ejecucion-2026-12-10T2\d-\d\d-\d\d-\d{3}Z\.json$/);
  });
});

describe('calibración previa con otra configuración', () => {
  it('una ejecución del mismo modelo con otra huella o incompleta también obliga a autorizar', () => {
    expect(calibracionPrevia007([archivo('ejecucion-a.json', completa({ huellaConfiguracion: 'f'.repeat(64) }))], plan, huella, base)).toBe('ejecucion-a.json');
    expect(calibracionPrevia007([archivo('ejecucion-b.json', { modelo: modeloCalibracion007, resultados: resultadosDe(plan.slice(0, 3)) })], plan, huella, base)).toBe('ejecucion-b.json');
  });

  it('no cuenta otro modelo, ejecuciones sin resultados ni archivos que no son ejecuciones', () => {
    expect(calibracionPrevia007([archivo('ejecucion-a.json', completa({ modelo: 'otro-modelo' }))], plan, huella, base)).toBeNull();
    expect(calibracionPrevia007([archivo('ejecucion-b.json', { modelo: modeloCalibracion007, resultados: [] })], plan, huella, base)).toBeNull();
    expect(calibracionPrevia007([archivo('propuesta-c.json', completa())], plan, huella, base)).toBeNull();
  });
});

describe('autorización explícita para repetir', () => {
  it('sin calibración completada no exige nada', () => {
    expect(() => comprobarRepeticion007(null, huella, undefined)).not.toThrow();
  });

  it('con calibración completada se niega y muestra la huella exacta que habría que autorizar', () => {
    expect(() => comprobarRepeticion007('ejecucion-a.json', huella, undefined)).toThrow(`AUTORIZO_REPETIR_CALIBRACION_007=${huella}`);
    expect(() => comprobarRepeticion007('ejecucion-a.json', huella, undefined)).toThrow('ejecucion-a.json');
  });

  it.each([['si'], ['true'], [huella.slice(0, 12)], ['d'.repeat(64)], ['']])('una autorización que no es la huella exacta (%s) no basta', aut => {
    expect(() => comprobarRepeticion007('ejecucion-a.json', huella, aut)).toThrow('ya completada');
  });

  it('solo la huella completa de esta configuración autoriza la repetición', () => {
    expect(() => comprobarRepeticion007('ejecucion-a.json', huella, huella)).not.toThrow();
  });
});

describe('bloqueo contra ejecuciones simultáneas', () => {
  let carpeta: string;
  beforeEach(() => { carpeta = mkdtempSync(join(tmpdir(), 'calibracion-007-')); });
  afterEach(() => { rmSync(carpeta, { recursive: true, force: true }); });

  it('crea el bloqueo con pid, inicio y huella, y lo retira al liberar (liberar dos veces no falla)', () => {
    const liberar = adquirirBloqueo007(carpeta, huella, new Date('2026-12-11T10:00:00Z'));
    const contenido = JSON.parse(readFileSync(join(carpeta, nombreBloqueo007), 'utf8')) as Record<string, unknown>;
    expect(contenido).toEqual({ pid: process.pid, inicio: '2026-12-11T10:00:00.000Z', huella });
    liberar();
    liberar();
    expect(existsSync(join(carpeta, nombreBloqueo007))).toBe(false);
  });

  it('una segunda ejecución se rechaza sin retirar el bloqueo de la primera; tras liberarlo se puede volver a adquirir', () => {
    const liberar = adquirirBloqueo007(carpeta, huella);
    expect(() => adquirirBloqueo007(carpeta, huella)).toThrow('otra calibración en curso');
    expect(existsSync(join(carpeta, nombreBloqueo007))).toBe(true);
    liberar();
    adquirirBloqueo007(carpeta, huella)();
  });

  it('entre varios intentos simultáneos solo uno obtiene el bloqueo', async () => {
    const intentos = await Promise.allSettled(Array.from({ length: 8 }, async () => adquirirBloqueo007(carpeta, huella)));
    expect(intentos.filter(i => i.status === 'fulfilled')).toHaveLength(1);
    expect(intentos.filter(i => i.status === 'rejected')).toHaveLength(7);
  });

  it('el bloqueo no se considera evidencia: no altera la detección de calibraciones', () => {
    adquirirBloqueo007(carpeta, huella);
    expect(leerEvidencias007(carpeta)).toEqual([]);
  });
});
