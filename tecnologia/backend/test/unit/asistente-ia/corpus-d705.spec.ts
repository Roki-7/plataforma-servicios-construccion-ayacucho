import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { InterpretarBusqueda } from '../../../src/modulos/catalogo/aplicacion/interpretar-busqueda.js';
import type { AdmisionAsistencia007, ClasificacionVigente007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { maximoAlternativas007, ResolverClasificacionesAsistidas } from '../../../src/modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import { validarDescripcionAsistida } from '../../../src/modulos/catalogo/aplicacion/validar-descripcion-asistida.js';
import { normalizarNombre } from '../../../src/modulos/catalogo/dominio/gestion-clasificaciones.js';
import { evaluarPrivacidad } from '../../../src/modulos/catalogo/infraestructura/privacidad-descripcion.js';
import { type CasoD705, type DesenlaceD705, leerCorpusD705, puntuarEjecucion, rutaCorpusD705 } from '../../soporte/asistente-ia/evaluacion-d705.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';

/**
 * T041 · Corpus D-705 fijo y su validación con simuladores. No hay red ni base de datos: el intérprete es un simulador y el catálogo de referencia
 * (manifiesto del catálogo de construcción aprobado provisionalmente el 2026-11-25) se sirve en memoria por el puerto de lectura. Cada caso recorre el
 * caso de uso real: entrada, privacidad, contrato de salida y resolución contra el catálogo.
 */
const corpus = leerCorpusD705();
/** Huella del contenido canónico del corpus v1. Cambiar una expectativa exige una versión nueva del corpus, nunca editar la v1. */
const HUELLA_CORPUS_V1 = '1c4197c40b950d463c5d88033ecaa51871881b787ee03a52b03af5e238fd40c4';
const raiz = new URL('../../../../../', import.meta.url);
/** Manifiesto local (no versionado) del que se tomó la referencia. Solo se compara si existe en esta máquina. */
const manifiestoLocal = new URL('tecnologia/.local/propuesta-catalogo/revision/manifiesto-catalogo-propuesto.json', raiz);

const ref = corpus.catalogoReferencia;
const idDe = new Map(ref.clasificaciones.map((c, i) => [c.nombre, `00000000-0000-4000-8000-${String(7050 + i).padStart(12, '0')}`] as const));
const referencia: ClasificacionVigente007[] = ref.clasificaciones.map(c => ({
  id: idDe.get(c.nombre)!, nombre: c.nombre, categoriaPadreId: c.padre === null ? null : idDe.get(c.padre)!, nombrePadre: c.padre,
}));
const ondaDe = new Map(ref.clasificaciones.map(c => [normalizarNombre(c.nombre), c.onda] as const));
const padreDe = new Map(ref.clasificaciones.map(c => [c.nombre, c.padre] as const));
const claras = corpus.casos.filter(c => c.grupo === 'clara');
const tratamientos = corpus.casos.filter(c => c.grupo === 'tratamiento');
const nombresEsperados = (c: CasoD705): string[] => {
  const e = c.esperado;
  if (e.estado !== 'PROPUESTA') return [];
  return 'primera' in e ? [e.primera] : [...e.pertinentes, ...e.requeridas];
};
const nombre = (fragmento: string) => ref.clasificaciones.find(c => c.nombre.startsWith(fragmento))!.nombre;
const GRIFERIAS = nombre('Instalación de aparatos sanitarios');
const PINTURA = nombre('Pintura de interiores');
const ELECTRICAS = nombre('Instalaciones eléctricas interiores');

type Respuesta = (caso: CasoD705) => unknown;
/** Simulador que devuelve, como lo haría un proveedor correcto, solo descriptores sin autoridad (nombre sugerido). */
const oraculo: Respuesta = caso => {
  const e = caso.esperado;
  if (e.estado !== 'PROPUESTA') return { estado: e.estado };
  const nombres = 'primera' in e ? [e.primera] : (e.requeridas.length ? e.requeridas : e.pertinentes).slice(0, maximoAlternativas007);
  return { estado: 'PROPUESTA', sugerencias: nombres.map(n => ({ filtro: 'categoria', nombre: n })) };
};
/** Otra clasificación vigente del catálogo de referencia, distinta de las esperadas para el caso. */
const otra = (caso: CasoD705) => ref.clasificaciones.map(c => c.nombre).find(n => !nombresEsperados(caso).some(x => normalizarNombre(x) === normalizarNombre(n)))!;
const conErrores = (ids: readonly string[]): Respuesta => caso => ids.includes(caso.id)
  ? { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: caso.esperado.estado === 'PROPUESTA' ? otra(caso) : GRIFERIAS }] }
  : oraculo(caso);

function admision(): AdmisionAsistencia007 & { despachos: number } {
  let n = 0;
  const a = {
    despachos: 0,
    admitir: async () => ({ tipo: 'reservada' as const, id: `intento-${++n}` }),
    async despachar<T>(_id: string, iniciar: () => Promise<T>) { a.despachos++; return { enviado: true as const, resultado: iniciar() }; },
    finalizar: async () => undefined,
    abandonar: async () => undefined,
  };
  return a;
}

async function ejecutar(responder: Respuesta) {
  const porTexto = new Map(corpus.casos.map(c => [c.descripcion, c] as const));
  const interprete = interpreteSimulado({ responder: texto => responder(porTexto.get(texto)!) });
  const a = admision();
  const caso = new InterpretarBusqueda({
    interprete, admision: a, privacidad: evaluarPrivacidad, esperaExternaMs: 1000,
    resolver: new ResolverClasificacionesAsistidas({ vigentes: async () => referencia }),
  });
  const desenlaces = new Map<string, DesenlaceD705>();
  for (const c of corpus.casos) {
    try { desenlaces.set(c.id, await caso.ejecutar('cuenta-ficticia-d705', `clave-${c.id}`, { descripcion: c.descripcion })); }
    catch { desenlaces.set(c.id, { estado: 'FALLO' }); }
  }
  return { resumen: puntuarEjecucion(corpus, desenlaces), llamadas: interprete.llamadas(), despachos: a.despachos };
}

let fetchEspiado: ReturnType<typeof jest.spyOn>;
beforeAll(() => { fetchEspiado = jest.spyOn(globalThis, 'fetch').mockImplementation(() => { throw new Error('T041 no admite llamadas de red.'); }); });
afterAll(() => {
  expect(fetchEspiado).not.toHaveBeenCalled();
  fetchEspiado.mockRestore();
});

describe('T041 · corpus D-705 fijo', () => {
  it('conserva el contenido aprobado de la versión 1 (sin cambios retroactivos)', () => {
    const canonico = JSON.stringify(JSON.parse(readFileSync(rutaCorpusD705, 'utf8')));
    expect([corpus.version, createHash('sha256').update(canonico).digest('hex')]).toEqual(['d705-corpus-v1', HUELLA_CORPUS_V1]);
  });

  it('tiene exactamente 30 casos con identificadores correlativos y descripciones distintas', () => {
    expect(corpus.casos.map(c => c.id)).toEqual(Array.from({ length: 30 }, (_, i) => `D705-${String(i + 1).padStart(2, '0')}`));
    expect(new Set(corpus.casos.map(c => normalizarNombre(c.descripcion))).size).toBe(30);
  });

  it('separa 20 descripciones claras y 10 casos de tratamiento de los cuatro tipos', () => {
    expect([claras.length, tratamientos.length]).toEqual([20, 10]);
    for (const c of claras) expect([c.id, c.tratamiento, 'primera' in c.esperado]).toEqual([c.id, undefined, true]);
    const porTipo = Object.groupBy(tratamientos, c => c.tratamiento ?? 'ninguno');
    expect(Object.fromEntries(Object.entries(porTipo).map(([k, v]) => [k, v!.length]))).toEqual({ ambigua: 3, varios_trabajos: 2, incompleta: 3, sin_clasificacion: 2 });
    for (const c of tratamientos) {
      const e = c.esperado;
      const forma = c.tratamiento === 'incompleta' ? e.estado === 'ACLARACION_NECESARIA'
        : c.tratamiento === 'sin_clasificacion' ? e.estado === 'SIN_CLASIFICACION'
          : e.estado === 'PROPUESTA' && 'pertinentes' in e && (c.tratamiento === 'ambigua' ? e.requeridas.length === 0 && e.pertinentes.length >= 2 : e.requeridas.length >= 2);
      expect([c.id, forma]).toEqual([c.id, true]);
    }
  });

  it('cubre construcción, reparación y mantenimiento', () => {
    expect(new Set(corpus.casos.map(c => c.tipoTrabajo))).toEqual(new Set(['construccion', 'reparacion', 'mantenimiento']));
  });

  it('fija los umbrales aprobados de D-705 y SC-707 en cada una de dos ejecuciones', () => {
    expect(corpus.umbrales).toEqual({ claras: { minimo: 18, total: 20 }, tratamientos: { minimo: 9, total: 10 }, ejecucionesIndependientes: 2 });
    const spec = readFileSync(new URL('specs/007-asistente-ia/spec.md', raiz), 'utf8');
    expect(spec).toContain('al menos 18 clasificaciones correctas de 20 descripciones claras y 9 tratamientos correctos de 10 casos');
  });
});

describe('T041 · expectativas contra el catálogo de referencia', () => {
  it('la referencia contiene las 85 clasificaciones cargables del manifiesto (14 categorías y 71 subcategorías) en dos niveles y sin homónimos', () => {
    const raices = ref.clasificaciones.filter(c => c.padre === null);
    expect([ref.manifiesto, ref.version, ref.clasificaciones.length, raices.length]).toEqual(['catalogo-construccion-ayacucho', '0.1.0-propuesta', 85, 14]);
    const nombresRaiz = new Set(raices.map(c => c.nombre));
    expect(ref.clasificaciones.filter(c => c.padre !== null && !nombresRaiz.has(c.padre)).map(c => c.nombre)).toEqual([]);
    expect(new Set(ref.clasificaciones.map(c => normalizarNombre(c.nombre))).size).toBe(85);
    expect(new Set(ref.clasificaciones.map(c => c.onda))).toEqual(new Set([1, 2, 3]));
  });

  (existsSync(manifiestoLocal) ? it : it.skip)('coincide con el manifiesto local aprobado (archivo, versión y entradas de las ondas 1 a 3)', () => {
    const bytes = readFileSync(manifiestoLocal);
    const m = JSON.parse(bytes.toString('utf8')) as { version: string; huella_sha256_de_la_jerarquia: string; entradas: { clave: string; padre: string | null; nombre: string; onda: number }[] };
    const porClave = new Map(m.entradas.map(e => [e.clave, e.nombre] as const));
    expect([createHash('sha256').update(bytes).digest('hex'), m.version, m.huella_sha256_de_la_jerarquia]).toEqual([ref.sha256Archivo, ref.version, ref.huellaJerarquiaDeclarada]);
    expect(m.entradas.filter(e => e.onda !== 9).map(e => ({ nombre: e.nombre, padre: e.padre === null ? null : porClave.get(e.padre)!, onda: e.onda }))).toEqual(ref.clasificaciones);
  });

  it('cada clasificación esperada o pertinente existe, pertenece a las ondas 1 o 2 y resuelve de forma única', async () => {
    const resolver = new ResolverClasificacionesAsistidas({ vigentes: async () => referencia });
    for (const c of corpus.casos) {
      for (const n of nombresEsperados(c)) {
        expect([c.id, n, [1, 2].includes(ondaDe.get(normalizarNombre(n)) ?? 0)]).toEqual([c.id, n, true]);
        const r = await resolver.resolver([{ filtro: 'categoria', nombre: n }]);
        expect([c.id, n, r.map(a => a.nombre)]).toEqual([c.id, n, [n]]);
      }
    }
    for (const c of tratamientos) if (c.esperado.estado === 'PROPUESTA' && 'pertinentes' in c.esperado) {
      const { pertinentes, requeridas } = c.esperado;
      expect([c.id, requeridas.every(r => pertinentes.includes(r)), pertinentes.length <= maximoAlternativas007]).toEqual([c.id, true, true]);
    }
  });

  it('las expectativas claras son subcategorías de al menos ocho categorías distintas', () => {
    const esperadas = claras.map(c => nombresEsperados(c)[0]!);
    expect(esperadas.filter(n => padreDe.get(n) === null)).toEqual([]);
    expect(new Set(esperadas.map(n => padreDe.get(n))).size).toBeGreaterThanOrEqual(8);
  });

  it('cada descripción es elegible: pasa la validación de entrada, la privacidad local y la cota de tokens', () => {
    for (const c of corpus.casos) {
      expect([c.id, evaluarPrivacidad(c.descripcion)]).toEqual([c.id, 'apta']);
      expect(validarDescripcionAsistida({ descripcion: c.descripcion }, evaluarPrivacidad, t => 128 + [...t].length)).toBe(c.descripcion);
    }
  });
});

describe('T041 · validación simulada de la puntuación (sin Gemini)', () => {
  it('un simulador que responde lo esperado obtiene 20/20 y 10/10 por el flujo real, con un envío por caso', async () => {
    const r = await ejecutar(oraculo);
    expect(r.resumen.porCaso.filter(x => !x.correcto)).toEqual([]);
    expect([r.resumen.claras, r.resumen.tratamientos, r.resumen.aprobada, r.llamadas, r.despachos]).toEqual([20, 10, true, 30, 30]);
  });

  it('una propuesta que no resuelve contra el catálogo se trata como sin clasificación y solo acierta donde corresponde', async () => {
    const r = await ejecutar(caso => caso.tratamiento === 'sin_clasificacion' ? { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Mecánica' }] } : oraculo(caso));
    expect([r.resumen.claras, r.resumen.tratamientos]).toEqual([20, 10]);
    const coloquial = await ejecutar(caso => caso.id === 'D705-01' ? { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Gasfitería' }] } : oraculo(caso));
    expect(coloquial.resumen.porCaso.find(x => x.id === 'D705-01')).toEqual({ id: 'D705-01', correcto: false, estado: 'SIN_CLASIFICACION', alternativas: [] });
  });

  it('una categoría raíz en lugar de la subcategoría esperada no cuenta como acierto en un caso claro', async () => {
    const r = await ejecutar(caso => caso.id === 'D705-03' ? { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: padreDe.get(nombresEsperados(caso)[0]!)! }] } : oraculo(caso));
    expect(r.resumen.porCaso.find(x => x.id === 'D705-03')?.correcto).toBe(false);
    expect(r.resumen.claras).toBe(19);
  });

  it('respeta el límite de las claras: 18/20 aprueba y 17/20 no', async () => {
    const dos = await ejecutar(conErrores(['D705-01', 'D705-16']));
    const tres = await ejecutar(conErrores(['D705-01', 'D705-16', 'D705-19']));
    expect([dos.resumen.claras, dos.resumen.aprobada, tres.resumen.claras, tres.resumen.aprobada]).toEqual([18, true, 17, false]);
  });

  it('respeta el límite de los tratamientos: 9/10 aprueba y 8/10 no', async () => {
    const uno = await ejecutar(conErrores(['D705-26']));
    const dos = await ejecutar(conErrores(['D705-26', 'D705-29']));
    expect([uno.resumen.tratamientos, uno.resumen.aprobada, dos.resumen.tratamientos, dos.resumen.aprobada]).toEqual([9, true, 8, false]);
  });

  it('las respuestas incorrectas por tipo de tratamiento se puntúan como fallos', async () => {
    const r = await ejecutar(caso => {
      switch (caso.id) {
        case 'D705-21': return { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: PINTURA }, { filtro: 'categoria', nombre: ELECTRICAS }] };
        case 'D705-24': return { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: GRIFERIAS }] };
        case 'D705-27': return { estado: 'SIN_CLASIFICACION' };
        case 'D705-30': return { estado: 'ACLARACION_NECESARIA' };
        case 'D705-05': return { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: PINTURA }, { filtro: 'categoria', nombre: ELECTRICAS }] };
        default: return oraculo(caso);
      }
    });
    expect(r.resumen.porCaso.filter(x => !x.correcto).map(x => x.id)).toEqual(['D705-05', 'D705-21', 'D705-24', 'D705-27', 'D705-30']);
    expect([r.resumen.claras, r.resumen.tratamientos, r.resumen.aprobada]).toEqual([19, 6, false]);
  });

  it('las salidas inválidas o un proveedor que solo dice «sin clasificación» no alcanzan los umbrales', async () => {
    const invalida = await ejecutar(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: GRIFERIAS }], enlace: 'https://x.invalid' }));
    expect([invalida.resumen.claras, invalida.resumen.tratamientos, invalida.resumen.porCaso.every(x => x.estado === 'FALLO')]).toEqual([0, 0, true]);
    const nada = await ejecutar(() => ({ estado: 'SIN_CLASIFICACION' }));
    expect([nada.resumen.claras, nada.resumen.tratamientos, nada.resumen.aprobada]).toEqual([0, 2, false]);
  });
});
