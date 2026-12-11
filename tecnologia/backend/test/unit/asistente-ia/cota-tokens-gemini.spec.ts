import { describe, expect, it } from '@jest/globals';
import { limiteEntradaTokens007 } from '../../../src/modulos/catalogo/aplicacion/validar-descripcion-asistida.js';
import {
  type CalibracionVocabulario007, cotaTextoTokens007, crearCotaEntrada007, reservaEnvolturaTokens007,
} from '../../../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import {
  esquemaSalida007, etiquetasVocabulario007, GeminiInteractions007, instruccionSistema007, partesFijas007,
} from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { leerCorpusD705 } from '../../soporte/asistente-ia/evaluacion-d705.js';

/**
 * T047 y decisión I-4 · Cota local de tokens de entrada (D-704a: 2 048) sin llamadas al proveedor. Comprueba la cota del texto con variantes Unicode,
 * la composición por partes con un vocabulario dinámico, la calibración por etiqueta y la medición de referencia del catálogo D-705.
 */
const bytes = (t: string) => Buffer.byteLength(t, 'utf8');
const corpus = leerCorpusD705();
const referencia = corpus.catalogoReferencia.clasificaciones.map(c => ({ nombre: c.nombre, padre: c.padre }));
const raices = referencia.filter(c => c.padre === null);
const gemini = (calibracion?: CalibracionVocabulario007) => new GeminiInteractions007({
  claveApi: 'CLAVE-FICTICIA-0123456789-NO-REAL', modelo: 'gemini-3.5-flash-lite', transporte: async () => { throw new Error('sin red'); },
  ...(calibracion ? { calibracion } : {}),
});

describe('cota del texto (supuesto de respaldo por bytes)', () => {
  it.each([
    ['ASCII', 'Quiero levantar un muro de ladrillo'],
    ['tildes y eñe en NFC', 'Reparación de la cañería del baño'],
    ['tildes en NFD (marcas combinantes)', 'Reparación de la cañería'],
    ['emoji de 4 bytes', 'Arreglar el techo 🏠🔧'],
    ['compatibilidad que se expande en NFKC', '㍿ ﬁ ① ﷺ'],
    ['espacios y tabuladores', 'a\tb  c d　e'],
    ['quechua', 'Wasiyta allichanaypaq yanapaway'],
  ])('acota por arriba los bytes de NFC y de NFKC: %s', (_caso, texto) => {
    const cota = cotaTextoTokens007(texto);
    expect(cota).toBeGreaterThanOrEqual(bytes(texto.normalize('NFC')));
    expect(cota).toBeGreaterThanOrEqual(bytes(texto.normalize('NFKC')));
    expect(cota).toBeGreaterThanOrEqual([...texto].length + 1);
  });

  it('cuenta cada espacio como un marcador de 3 bytes y añade el prefijo', () => {
    expect(cotaTextoTokens007('')).toBe(1);
    expect(cotaTextoTokens007('a')).toBe(2);
    expect(cotaTextoTokens007('a b')).toBe(1 + 1 + 3 + 1);
  });

  it('es monótona al añadir texto', () => {
    const frase = [...'Necesito pintar la fachada de mi casa en Huamanga ñ 🏠'];
    for (let i = 1; i <= frase.length; i++) {
      expect(cotaTextoTokens007(frase.slice(0, i).join(''))).toBeGreaterThan(cotaTextoTokens007(frase.slice(0, i - 1).join('')));
    }
  });
});

describe('cota de la solicitud con vocabulario dinámico', () => {
  const partes = partesFijas007();

  it('el límite aprobado es 2 048 (D-704a) y el esqueleto es el esquema con la lista vacía', () => {
    expect(limiteEntradaTokens007).toBe(2048);
    expect(partes.instrucciones).toBe(instruccionSistema007);
    expect(partes.esqueleto).toBe(JSON.stringify(esquemaSalida007([])));
    expect(partes.huella).toMatch(/^[0-9a-f]{64}$/);
  });

  it('sin calibración suma base por bytes, envoltura, cada etiqueta serializada más su separador y el texto', () => {
    const cota = crearCotaEntrada007(partes);
    const base = cotaTextoTokens007(partes.instrucciones) + cotaTextoTokens007(partes.esqueleto) + reservaEnvolturaTokens007;
    expect(cota.cota('abc', [])).toBe(base + cotaTextoTokens007('abc'));
    expect(cota.cota('abc', ['Pintura', 'Plomería'])).toBe(base + cotaTextoTokens007('"Pintura"') + 1 + cotaTextoTokens007('"Plomería"') + 1 + cotaTextoTokens007('abc'));
    expect(cota.acreditada(['Pintura'])).toBe(false);
  });

  it('con calibración de la misma base usa lo medido; una etiqueta sin medir usa la cota por bytes y deja la cota sin acreditar', () => {
    const calibracion: CalibracionVocabulario007 = { modelo: 'gemini-3.5-flash-lite', huellaBase: partes.huella, tokensBase: 300, tokensPorEtiqueta: { Pintura: 2 }, margenPorEntrada: 2, evidencia: 'ficticia' };
    const cota = crearCotaEntrada007(partes, calibracion);
    expect(cota.cota('abc', ['Pintura'])).toBe(300 + 2 + 2 + cotaTextoTokens007('abc'));
    expect(cota.acreditada(['Pintura'])).toBe(true);
    expect(cota.cota('abc', ['Pintura', 'Plomería'])).toBe(300 + 4 + cotaTextoTokens007('"Plomería"') + 1 + cotaTextoTokens007('abc'));
    expect(cota.acreditada(['Pintura', 'Plomería'])).toBe(false);
  });

  it('si las instrucciones o el esquema cambian (otra huella), la calibración no se aplica', () => {
    const calibracion: CalibracionVocabulario007 = { modelo: 'gemini-3.5-flash-lite', huellaBase: 'a'.repeat(64), tokensBase: 300, tokensPorEtiqueta: { Pintura: 2 }, margenPorEntrada: 2, evidencia: 'ficticia' };
    const cota = crearCotaEntrada007(partes, calibracion);
    expect(cota.acreditada(['Pintura'])).toBe(false);
    expect(cota.cota('abc', ['Pintura'])).toBe(crearCotaEntrada007(partes).cota('abc', ['Pintura']));
  });

  it.each([
    [{ modelo: 'gemini-3.5-flash-lite', huellaBase: 'x', tokensBase: 300, tokensPorEtiqueta: {}, margenPorEntrada: 2, evidencia: 'x' }],
    [{ modelo: ' ', huellaBase: 'a'.repeat(64), tokensBase: 300, tokensPorEtiqueta: {}, margenPorEntrada: 2, evidencia: 'x' }],
    [{ modelo: 'gemini-3.5-flash-lite', huellaBase: 'a'.repeat(64), tokensBase: 0, tokensPorEtiqueta: {}, margenPorEntrada: 2, evidencia: 'x' }],
    [{ modelo: 'gemini-3.5-flash-lite', huellaBase: 'a'.repeat(64), tokensBase: 300, tokensPorEtiqueta: { Pintura: 0 }, margenPorEntrada: 2, evidencia: 'x' }],
    [{ modelo: 'gemini-3.5-flash-lite', huellaBase: 'a'.repeat(64), tokensBase: 300, tokensPorEtiqueta: {}, margenPorEntrada: -1, evidencia: 'x' }],
    [{ modelo: 'gemini-3.5-flash-lite', huellaBase: 'a'.repeat(64), tokensBase: 300, tokensPorEtiqueta: {}, margenPorEntrada: 2, evidencia: '  ' }],
  ])('rechaza una calibración no válida %#', calibracion => {
    expect(() => crearCotaEntrada007(partes, calibracion)).toThrow('Calibración');
  });
});

describe('medición de referencia (catálogo D-705: 85 clasificaciones, 14 categorías)', () => {
  it('el catálogo no tiene homónimos: las 85 etiquetas son los nombres oficiales', () => {
    expect([...etiquetasVocabulario007(referencia).keys()]).toEqual(referencia.map(c => c.nombre));
  });

  it('la lista completa no cabe en 1 024 tokens ni siquiera con la estimación oficial de ~4 caracteres por token', () => {
    const enumCompleto = JSON.stringify(referencia.map(c => c.nombre));
    expect(enumCompleto.length).toBe(3764);
    expect(Math.ceil(enumCompleto.length / 4)).toBeGreaterThan(900);
  });

  it('sin calibración, la cota demostrable del catálogo completo supera 2 048 y solo caben las categorías', () => {
    const g = gemini();
    const textoMaximo = corpus.casos.map(c => c.descripcion).reduce((a, b) => (b.length > a.length ? b : a));
    expect(g.cotaEntrada(textoMaximo, referencia)).toBeGreaterThan(limiteEntradaTokens007);
    expect(g.cotaEntrada(textoMaximo, raices)).toBeLessThanOrEqual(limiteEntradaTokens007);
    expect(g.cotaAcreditada(referencia)).toBe(false);
  });

  it('sin vocabulario el adaptador no admite el envío', () => {
    expect(gemini().cotaEntrada('Reparar el caño')).toBeGreaterThan(limiteEntradaTokens007);
  });

  it('con una calibración de 4 caracteres por token, el catálogo completo y los 30 casos caben en 2 048', () => {
    const p = partesFijas007();
    const etiquetas = referencia.map(c => c.nombre);
    const calibracion: CalibracionVocabulario007 = {
      modelo: 'gemini-3.5-flash-lite', huellaBase: p.huella, tokensBase: Math.ceil(p.instrucciones.length / 4) + Math.ceil(p.esqueleto.length / 4) + reservaEnvolturaTokens007,
      tokensPorEtiqueta: Object.fromEntries(etiquetas.map(e => [e, Math.ceil(e.length / 4)])), margenPorEntrada: 2, evidencia: 'hipótesis de dimensionamiento',
    };
    const g = gemini(calibracion);
    expect(g.cotaAcreditada(referencia)).toBe(true);
    for (const c of corpus.casos) expect([c.id, g.cotaEntrada(c.descripcion, referencia) <= limiteEntradaTokens007]).toEqual([c.id, true]);
  });
});
