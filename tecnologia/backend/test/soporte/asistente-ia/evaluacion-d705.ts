import { readFileSync } from 'node:fs';
import { normalizarNombre } from '../../../src/modulos/catalogo/dominio/gestion-clasificaciones.js';
import type { Propuesta007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';

/**
 * Corpus D-705 (T041) y su puntuación. La puntuación es la misma para la validación simulada y para las ejecuciones reales autorizadas (T052): los
 * criterios se fijaron con el corpus y no se ajustan después de ver resultados.
 */
export type Tratamiento = 'ambigua' | 'varios_trabajos' | 'incompleta' | 'sin_clasificacion';
export type EsperadoD705 =
  | { readonly estado: 'PROPUESTA'; readonly primera: string }
  | { readonly estado: 'PROPUESTA'; readonly pertinentes: readonly string[]; readonly requeridas: readonly string[] }
  | { readonly estado: 'ACLARACION_NECESARIA'; readonly detalleFaltante: string }
  | { readonly estado: 'SIN_CLASIFICACION' };
export interface CasoD705 {
  readonly id: string;
  readonly grupo: 'clara' | 'tratamiento';
  readonly tratamiento?: Tratamiento;
  readonly tipoTrabajo: 'construccion' | 'reparacion' | 'mantenimiento';
  readonly descripcion: string;
  readonly esperado: EsperadoD705;
}
export interface CorpusD705 {
  readonly version: string;
  readonly fijadoEn: string;
  readonly catalogoReferencia: {
    readonly manifiesto: string; readonly version: string; readonly sha256Archivo: string; readonly huellaJerarquiaDeclarada: string;
    readonly clasificaciones: readonly { readonly nombre: string; readonly padre: string | null; readonly onda: number }[];
  };
  readonly umbrales: { readonly claras: { readonly minimo: number; readonly total: number }; readonly tratamientos: { readonly minimo: number; readonly total: number }; readonly ejecucionesIndependientes: number };
  readonly criterios: Readonly<Record<string, string>>;
  readonly casos: readonly CasoD705[];
}

export const rutaCorpusD705 = new URL('./corpus-d705.json', import.meta.url);
export function leerCorpusD705(): CorpusD705 {
  return JSON.parse(readFileSync(rutaCorpusD705, 'utf8')) as CorpusD705;
}

/** Desenlace de un caso: la propuesta pública de WasiMaki o un fallo (error, plazo, salida inválida o bloqueo). */
export type DesenlaceD705 = Propuesta007 | { readonly estado: 'FALLO' };

const igual = (a: string, b: string) => normalizarNombre(a) === normalizarNombre(b);
const contiene = (lista: readonly string[], nombre: string) => lista.some(x => igual(x, nombre));

export function puntuarCaso(caso: CasoD705, desenlace: DesenlaceD705): boolean {
  const e = caso.esperado;
  if (desenlace.estado !== e.estado) return false;
  if (desenlace.estado !== 'PROPUESTA' || e.estado !== 'PROPUESTA') return true;
  const nombres = desenlace.alternativas.map(a => a.nombre);
  if ('primera' in e) return nombres.length > 0 && igual(nombres[0]!, e.primera);
  return nombres.length > 0 && nombres.every(n => contiene(e.pertinentes, n)) && e.requeridas.every(r => contiene(nombres, r));
}

export interface ResumenD705 {
  readonly claras: number;
  readonly tratamientos: number;
  readonly aprobada: boolean;
  readonly porCaso: readonly { readonly id: string; readonly correcto: boolean; readonly estado: string; readonly alternativas: readonly string[] }[];
}
/** Puntúa una ejecución completa y la compara por separado con SC-707 (18/20 y 9/10). */
export function puntuarEjecucion(corpus: CorpusD705, desenlaces: ReadonlyMap<string, DesenlaceD705>): ResumenD705 {
  const porCaso = corpus.casos.map(caso => {
    const d = desenlaces.get(caso.id) ?? { estado: 'FALLO' as const };
    return { id: caso.id, correcto: puntuarCaso(caso, d), estado: d.estado, alternativas: d.estado === 'PROPUESTA' ? d.alternativas.map(a => a.nombre) : [] };
  });
  const aciertos = (grupo: CasoD705['grupo']) => porCaso.filter((r, i) => corpus.casos[i]!.grupo === grupo && r.correcto).length;
  const claras = aciertos('clara');
  const tratamientos = aciertos('tratamiento');
  return { claras, tratamientos, aprobada: claras >= corpus.umbrales.claras.minimo && tratamientos >= corpus.umbrales.tratamientos.minimo, porCaso };
}
