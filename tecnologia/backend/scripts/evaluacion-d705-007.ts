import { createHash } from 'node:crypto';
import type { ClasificacionVigente007, Propuesta007 } from '../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { esperaExternaMaximaMs007, presupuestoBackendMs007 } from '../src/modulos/catalogo/aplicacion/plazos-interpretacion-007.js';
import { limiteEntradaTokens007 } from '../src/modulos/catalogo/aplicacion/validar-descripcion-asistida.js';
import type { CalibracionVocabulario007 } from '../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import {
  maximoSalidaTokens007, partesFijas007, type RespuestaTransporte007, type Transporte007, urlInteracciones007,
} from '../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import {
  componerEvaluacionAislada007, minutoGlobalEvaluacion007, precioNanoPorToken007, prefijoCuentaFicticia007, reservaNanoEvaluacion007, ventanaMinutoMs007,
} from '../src/composicion/evaluacion-aislada-007.js';
import { type CorpusD705, type DesenlaceD705, puntuarEjecucion } from '../test/soporte/asistente-ia/evaluacion-d705.js';
import { modeloCalibracion007, pausaEntreSolicitudesMs007 } from './calibracion-tokens-007.js';
import { type ErrorProveedor007, sanearError007, type UsoInteraccion007 } from './contraste-interacciones-007.js';
import type { ArchivoEvidencia007 } from './proteccion-calibracion-007.js';

/**
 * T052/T053 · Evaluación D-705 con Gemini, **preparada el 2026-12-12 y no autorizada**.
 *
 * - Dos ejecuciones independientes del corpus fijo `d705-corpus-v1` (30 casos ficticios): **60 envíos en total**, con el mismo modelo y la misma
 *   configuración (una sola huella para ambas).
 * - Cada caso recorre el caso de uso real compuesto en `evaluacion-aislada-007.ts` (T051 limitada) y se puntúa con `puntuarEjecucion`, la misma función
 *   que la validación simulada de T041: las expectativas del corpus no se tocan.
 * - Ritmo: un envío cada 6,1 s como mínimo y, además, la ventana deslizante de 10 envíos por minuto de la admisión (D-704, T044).
 * - Evidencia: identificadores de caso, estados, nombres oficiales del catálogo ficticio, números de uso, duración y error del proveedor saneado.
 *   Nunca la clave, cabeceras, cuerpos, descripciones ni datos de cuentas reales.
 * - Detención: ante cualquier HTTP 4xx (incluido 429), uso real mayor que la cota o fuera de D-704, un caso sin envío o 3 fallos seguidos. Una ejecución
 *   detenida queda **incompleta**: no aprueba y no se repite sin autorización nueva.
 */
export const ejecucionesD705 = 2;
export const casosPorEjecucionD705 = 30;
export const cupoTotalD705 = ejecucionesD705 * casosPorEjecucionD705;
export const pausaEntreEnviosD705Ms = pausaEntreSolicitudesMs007;
export const maximoFallosSeguidosD705 = 3;
export type NumeroEjecucionD705 = 1 | 2;
export const cuentaFicticiaD705 = (n: NumeroEjecucionD705) => `${prefijoCuentaFicticia007}e${n}`;

/** Huella del contenido canónico del corpus (la misma que fija `corpus-d705.spec.ts`). */
export function huellaCorpusD705(corpus: CorpusD705): string {
  return createHash('sha256').update(JSON.stringify(corpus)).digest('hex');
}

/** Huella de todo lo que determina la evaluación. Es igual para las dos ejecuciones; el número de ejecución no forma parte de ella. */
export function huellaEvaluacionD705(corpus: CorpusD705, calibracion: CalibracionVocabulario007): string {
  return createHash('sha256').update(JSON.stringify({
    tipo: 'evaluacion-d705', url: urlInteracciones007, modelo: modeloCalibracion007, partesFijas: partesFijas007().huella, maximoSalida: maximoSalidaTokens007,
    corpus: { version: corpus.version, huella: huellaCorpusD705(corpus) }, ejecuciones: ejecucionesD705, cupo: cupoTotalD705,
    ritmo: { pausaMs: pausaEntreEnviosD705Ms, minutoGlobal: minutoGlobalEvaluacion007 },
    plazos: { backendMs: presupuestoBackendMs007, esperaExternaMs: esperaExternaMaximaMs007 }, detencion: { fallosSeguidos: maximoFallosSeguidosD705 },
    calibracion: { huellaBase: calibracion.huellaBase, tokensBase: calibracion.tokensBase, margen: calibracion.margenPorEntrada },
  })).digest('hex');
}

export interface ResultadoCasoD705 {
  readonly id: string;
  readonly grupo: 'clara' | 'tratamiento';
  readonly esperado: string;
  readonly estado: Propuesta007['estado'] | 'FALLO';
  readonly alternativas: readonly string[];
  readonly correcto: boolean;
  readonly enviado: boolean;
  readonly http: number | null;
  readonly estadoInteraccion: string | null;
  readonly uso: UsoInteraccion007;
  readonly cota: number;
  readonly costeNano: number;
  readonly duracionMs: number;
  /** Código público del caso de uso cuando el desenlace es FALLO (p. ej., ASISTENCIA_NO_DISPONIBLE). */
  readonly motivo?: string;
  readonly error?: ErrorProveedor007;
}

export interface EjecucionD705 {
  readonly tipo: 'evaluacion-d705';
  readonly simulada: boolean;
  readonly ejecucion: NumeroEjecucionD705;
  readonly modelo: string;
  readonly huellaConfiguracion: string;
  readonly corpus: { readonly version: string; readonly huella: string };
  readonly envios: number;
  readonly completa: boolean;
  readonly detenida?: { readonly id: string; readonly motivo: string };
  readonly resumen: { readonly claras: number; readonly tratamientos: number; readonly umbralesCumplidos: boolean };
  readonly consumo: {
    readonly reservaNano: number; readonly costeEstimadoNano: number; readonly entrada: number; readonly salida: number; readonly pensamiento: number;
    readonly maximoEnviosEnUnMinuto: number;
  };
  readonly resultados: readonly ResultadoCasoD705[];
}

interface Registro { http?: number; estado?: string | null; uso?: UsoInteraccion007; error?: ErrorProveedor007 }

/** Captura estado HTTP, estado de la interacción, uso (`total_*`) y error saneado; devuelve al adaptador una respuesta equivalente. */
function instrumentar(enviar: Transporte007, registro: () => Registro, clave: string): Transporte007 {
  return async (url, peticion) => {
    const r = await enviar(url, peticion);
    const texto = await r.text();
    const reg = registro();
    reg.http = r.status;
    try {
      const datos = JSON.parse(texto) as Record<string, unknown>;
      reg.estado = typeof datos['status'] === 'string' ? datos['status'] : null;
      if (r.status !== 200) { const e = sanearError007(datos, clave); if (e) reg.error = e; }
      const uso = datos['usage'];
      if (uso && typeof uso === 'object') {
        reg.uso = Object.fromEntries(Object.entries(uso as Record<string, unknown>).filter(([k, v]) => k.startsWith('total_') && typeof v === 'number')) as UsoInteraccion007;
      }
    } catch { reg.estado = null; }
    const copia: RespuestaTransporte007 = { status: r.status, headers: r.headers, text: async () => texto };
    return copia;
  };
}

/** Mayor número de envíos en cualquier ventana de 60 s. */
export function maximoEnUnMinuto(instantes: readonly number[]): number {
  let max = 0;
  for (const t of instantes) max = Math.max(max, instantes.filter(x => x >= t && x - t < ventanaMinutoMs007).length);
  return max;
}

export const costeNanoD705 = (uso: UsoInteraccion007) =>
  (uso['total_input_tokens'] ?? 0) * precioNanoPorToken007.entrada + ((uso['total_output_tokens'] ?? 0) + (uso['total_thought_tokens'] ?? 0)) * precioNanoPorToken007.salida;

export interface OpcionesEjecucionD705 {
  readonly ejecucion: NumeroEjecucionD705;
  readonly simulada: boolean;
  readonly clave: string;
  readonly calibracion: CalibracionVocabulario007;
  readonly huella: string;
  readonly transporte: Transporte007;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly esperar?: (ms: number) => Promise<void>;
  readonly ahora?: () => number;
}

/** Ejecuta una de las dos ejecuciones D-705. Nunca envía más de 30 solicitudes. */
export async function ejecutarEvaluacionD705(corpus: CorpusD705, vigentes: readonly ClasificacionVigente007[], o: OpcionesEjecucionD705): Promise<EjecucionD705> {
  if (corpus.casos.length !== casosPorEjecucionD705) throw new Error('El corpus no tiene los 30 casos aprobados.');
  const esperar = o.esperar ?? (ms => new Promise<void>(r => setTimeout(r, ms)));
  const ahora = o.ahora ?? Date.now;
  let actual: Registro = {};
  const { caso, admision, interprete } = componerEvaluacionAislada007({
    env: o.env, claveApi: o.clave, modelo: modeloCalibracion007, calibracion: o.calibracion, vigentes,
    transporte: instrumentar(o.transporte, () => actual, o.clave), cupo: casosPorEjecucionD705, ahora,
  });
  const vocabularioCompleto = vigentes.map(v => ({ nombre: v.nombre, padre: v.nombrePadre }));
  const resultados: ResultadoCasoD705[] = [];
  const desenlaces = new Map<string, DesenlaceD705>();
  let detenida: { id: string; motivo: string } | undefined;
  let fallosSeguidos = 0;
  for (const c of corpus.casos) {
    if (admision.envios.length > 0) await esperar(pausaEntreEnviosD705Ms);
    while (admision.enVentana() >= minutoGlobalEvaluacion007) await esperar(1000);
    actual = {};
    const enviosAntes = admision.envios.length;
    const inicio = ahora();
    let desenlace: DesenlaceD705;
    let motivo: string | undefined;
    try {
      desenlace = await caso.ejecutar(cuentaFicticiaD705(o.ejecucion), `d705-e${o.ejecucion}-${c.id}`, { descripcion: c.descripcion });
    } catch (e) {
      desenlace = { estado: 'FALLO' };
      motivo = typeof (e as { codigo?: unknown })?.codigo === 'string' ? (e as { codigo: string }).codigo : 'ERROR_INTERNO';
    }
    const enviado = admision.envios.length > enviosAntes;
    desenlaces.set(c.id, desenlace);
    const uso = actual.uso ?? {};
    const cota = interprete.cotaEntrada(c.descripcion, vocabularioCompleto);
    const puntuado = puntuarEjecucion({ ...corpus, casos: [c] }, new Map([[c.id, desenlace]])).porCaso[0]!;
    resultados.push({
      id: c.id, grupo: c.grupo, esperado: c.esperado.estado, estado: desenlace.estado, alternativas: puntuado.alternativas, correcto: puntuado.correcto,
      enviado, http: actual.http ?? null, estadoInteraccion: actual.estado ?? null, uso, cota, costeNano: costeNanoD705(uso), duracionMs: Math.round(ahora() - inicio),
      ...(motivo ? { motivo } : {}), ...(actual.error ? { error: actual.error } : {}),
    });
    fallosSeguidos = desenlace.estado === 'FALLO' ? fallosSeguidos + 1 : 0;
    const entrada = uso['total_input_tokens'];
    const salida = (uso['total_output_tokens'] ?? 0) + (uso['total_thought_tokens'] ?? 0);
    const regla = !enviado ? 'sin-envio'
      : actual.http === 429 ? 'saturacion-429'
        : actual.http !== undefined && actual.http >= 400 && actual.http < 500 ? `http-${actual.http}`
          : typeof entrada === 'number' && entrada > cota ? 'uso-real-mayor-que-la-cota'
            : (typeof entrada === 'number' && entrada > limiteEntradaTokens007) || salida > maximoSalidaTokens007 ? 'consumo-fuera-de-d704'
              : fallosSeguidos >= maximoFallosSeguidosD705 ? 'fallos-seguidos' : undefined;
    if (regla) { detenida = { id: c.id, motivo: regla }; break; }
  }
  if (admision.envios.length > casosPorEjecucionD705) throw new Error('Se superó el cupo de envíos de la ejecución.');
  const resumen = puntuarEjecucion(corpus, desenlaces);
  const completa = !detenida && resultados.length === casosPorEjecucionD705;
  const suma = (campo: string) => resultados.reduce((s, r) => s + (r.uso[campo] ?? 0), 0);
  return {
    tipo: 'evaluacion-d705', simulada: o.simulada, ejecucion: o.ejecucion, modelo: modeloCalibracion007, huellaConfiguracion: o.huella,
    corpus: { version: corpus.version, huella: huellaCorpusD705(corpus) }, envios: admision.envios.length, completa, ...(detenida ? { detenida } : {}),
    resumen: { claras: resumen.claras, tratamientos: resumen.tratamientos, umbralesCumplidos: completa && resumen.aprobada },
    consumo: {
      reservaNano: admision.envios.length * reservaNanoEvaluacion007, costeEstimadoNano: resultados.reduce((s, r) => s + r.costeNano, 0),
      entrada: suma('total_input_tokens'), salida: suma('total_output_tokens'), pensamiento: suma('total_thought_tokens'),
      maximoEnviosEnUnMinuto: maximoEnUnMinuto(admision.envios.map(e => e.instante)),
    },
    resultados,
  };
}

// ─── Protección del cupo de 60 (solo ejecuciones reales) ───────────────────────────────────────────────────────────────────────────────────────────────

const reInicio = /^d705-inicio-e([12])-.+\.json$/;
const reResultado = /^d705-e([12])-.+\.json$/;
const leer = (a: ArchivoEvidencia007): Record<string, unknown> => {
  try {
    const d = JSON.parse(a.contenido) as unknown;
    if (typeof d !== 'object' || d === null) throw new Error();
    return d as Record<string, unknown>;
  } catch { throw new Error(`Evidencia ilegible en ${a.nombre}: revísela antes de continuar.`); }
};

/**
 * Envíos consumidos del cupo de 60. Cada ejecución deja `d705-inicio-e<n>-<sello>.json` antes del primer envío y `d705-e<n>-<sello>.json` al terminar.
 * Una marca sin resultado cuenta 30 (cierre seguro). Una evidencia simulada en esta carpeta, o ilegible, bloquea.
 */
export function enviosConsumidosD705(archivos: readonly ArchivoEvidencia007[]): number {
  const resultados = new Map<string, Record<string, unknown>>();
  for (const a of archivos.filter(x => reResultado.test(x.nombre))) {
    const d = leer(a);
    if (d['simulada'] !== false) throw new Error(`${a.nombre} no es una ejecución real: las simulaciones van en otra carpeta.`);
    resultados.set(a.nombre.slice('d705-'.length), d);
  }
  let total = 0;
  const contados = new Set<string>();
  for (const a of archivos.filter(x => reInicio.test(x.nombre))) {
    leer(a);
    const sello = a.nombre.slice('d705-inicio-'.length);
    const n = resultados.get(sello)?.['envios'];
    total += typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : casosPorEjecucionD705;
    contados.add(sello);
  }
  for (const [sello, r] of resultados) {
    if (contados.has(sello)) continue;
    const n = r['envios'];
    total += typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : casosPorEjecucionD705;
  }
  return total;
}

/**
 * Lanza un error si la ejecución real no puede empezar. Exige **siempre** `AUTORIZO_EVALUACION_D705_007=<huella>`: a 2026-12-12 las 60 llamadas no están
 * autorizadas. Cada número de ejecución se realiza una sola vez con la misma huella, y el cupo total de 60 no se supera.
 */
export function comprobarAutorizacionD705(
  archivos: readonly ArchivoEvidencia007[], huella: string, ejecucion: NumeroEjecucionD705, autorizacion: string | undefined,
): void {
  if (autorizacion === undefined || autorizacion !== huella) {
    throw new Error(`La evaluación D-705 con Gemini no está autorizada para esta configuración. Hace falta la autorización expresa del PO: AUTORIZO_EVALUACION_D705_007=${huella}`);
  }
  for (const a of archivos.filter(x => reInicio.test(x.nombre) || reResultado.test(x.nombre))) {
    const d = leer(a);
    const n = Number((reInicio.exec(a.nombre) ?? reResultado.exec(a.nombre))![1]);
    if (n === ejecucion && d['huellaConfiguracion'] === huella) {
      throw new Error(`La ejecución ${ejecucion} ya se inició con esta configuración (${a.nombre}): no se repite. Hace falta una autorización nueva del PO.`);
    }
  }
  const consumidos = enviosConsumidosD705(archivos);
  if (consumidos + casosPorEjecucionD705 > cupoTotalD705) {
    throw new Error(`Cupo agotado: ${consumidos} de ${cupoTotalD705} envíos consumidos; una ejecución necesita ${casosPorEjecucionD705}.`);
  }
}

// ─── T053 · Aceptación ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ControlesSimuladosD705 {
  /** Las cuatro familias de SC-707 al 100 % (privacidad, catálogo, confirmación explícita y búsqueda manual). */
  readonly aprobados: boolean;
  readonly fuente: string;
}
export interface AceptacionD705 { readonly aceptada: boolean; readonly motivos: readonly string[] }

/**
 * T053: exige por separado, **en cada una** de las dos ejecuciones reales, completas y con la misma configuración, al menos 18/20 claras y 9/10
 * tratamientos (umbrales del corpus), y el 100 % de las cuatro familias simuladas. Cualquier incumplimiento se lista; no hay compensación entre ejecuciones.
 */
export function evaluarAceptacionD705(corpus: CorpusD705, ejecuciones: readonly EjecucionD705[], controles: ControlesSimuladosD705): AceptacionD705 {
  const motivos: string[] = [];
  const { claras, tratamientos } = corpus.umbrales;
  const numeros = ejecuciones.map(e => e.ejecucion).sort();
  if (ejecuciones.length !== corpus.umbrales.ejecucionesIndependientes || numeros.join() !== '1,2') motivos.push('Hacen falta exactamente las ejecuciones 1 y 2.');
  if (new Set(ejecuciones.map(e => e.huellaConfiguracion)).size > 1) motivos.push('Las ejecuciones no comparten la misma configuración.');
  if (new Set(ejecuciones.map(e => e.modelo)).size > 1) motivos.push('Las ejecuciones no usan el mismo modelo.');
  const huellaCorpus = huellaCorpusD705(corpus);
  for (const e of ejecuciones) {
    if (e.simulada) motivos.push(`Ejecución ${e.ejecucion}: es simulada; T053 solo acepta ejecuciones reales.`);
    if (e.corpus.huella !== huellaCorpus) motivos.push(`Ejecución ${e.ejecucion}: corpus distinto del aprobado.`);
    if (!e.completa) motivos.push(`Ejecución ${e.ejecucion}: incompleta${e.detenida ? ` (detenida en ${e.detenida.id}: ${e.detenida.motivo})` : ''}.`);
    if (e.resumen.claras < claras.minimo) motivos.push(`Ejecución ${e.ejecucion}: ${e.resumen.claras}/${claras.total} claras, por debajo de ${claras.minimo}.`);
    if (e.resumen.tratamientos < tratamientos.minimo) motivos.push(`Ejecución ${e.ejecucion}: ${e.resumen.tratamientos}/${tratamientos.total} tratamientos, por debajo de ${tratamientos.minimo}.`);
    if (e.consumo.maximoEnviosEnUnMinuto > minutoGlobalEvaluacion007) motivos.push(`Ejecución ${e.ejecucion}: superó ${minutoGlobalEvaluacion007} envíos por minuto.`);
  }
  if (!controles.aprobados) motivos.push(`Las cuatro familias simuladas no están al 100 % (${controles.fuente}).`);
  return { aceptada: motivos.length === 0, motivos };
}

// ─── Simulador del proveedor (sin red) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface EscenarioSimuladoD705 {
  /** Casos cuya respuesta es una clasificación vigente distinta de la esperada. */
  readonly errores?: readonly string[];
  /** Caso que recibe un HTTP con este estado y un error del proveedor. */
  readonly http?: { readonly id: string; readonly status: number };
  /** Casos sin respuesta (error de transporte). */
  readonly transporte?: readonly string[];
}

/**
 * Transporte que responde como Gemini (`completed`, uso y `model_output`) a partir de las expectativas del corpus. Solo se usa para probar el
 * procedimiento: nunca toca la red. Responde con etiquetas del `enum` enviado, como haría el proveedor.
 */
export function transporteSimuladoD705(corpus: CorpusD705, escenario: EscenarioSimuladoD705 = {}): Transporte007 & { readonly llamadas: () => number } {
  let n = 0;
  const porTexto = new Map(corpus.casos.map(c => [c.descripcion, c] as const));
  const nombres = corpus.catalogoReferencia.clasificaciones.map(c => c.nombre);
  const respuesta = (status: number, cuerpo: unknown): RespuestaTransporte007 => {
    const texto = JSON.stringify(cuerpo);
    return { status, headers: { get: (h: string) => (h.toLowerCase() === 'content-length' ? String(Buffer.byteLength(texto)) : null) }, text: async () => texto };
  };
  const f = (async (url: string, peticion: { body: string }) => {
    n += 1;
    if (url !== urlInteracciones007) throw new Error('URL inesperada en el simulador.');
    const cuerpo = JSON.parse(peticion.body) as { input: string; response_format: { schema: { properties: { sugerencias: { items: { properties: { nombre: { enum: string[] } } } } } } } };
    const caso = porTexto.get(cuerpo.input);
    if (!caso) throw new Error('Texto fuera del corpus en el simulador.');
    if (escenario.transporte?.includes(caso.id)) throw new Error('fallo de transporte simulado');
    if (escenario.http?.id === caso.id) return respuesta(escenario.http.status, { error: { code: escenario.http.status, status: 'SIMULADO', message: 'error simulado' } });
    const enumEnviado = cuerpo.response_format.schema.properties.sugerencias.items.properties.nombre.enum;
    const e = caso.esperado;
    const elegidos = e.estado !== 'PROPUESTA' ? []
      : escenario.errores?.includes(caso.id) ? [nombres.find(x => !('primera' in e ? [e.primera] : e.pertinentes).includes(x))!]
        : 'primera' in e ? [e.primera] : (e.requeridas.length ? e.requeridas : e.pertinentes).slice(0, 3);
    if (elegidos.some(x => !enumEnviado.includes(x))) throw new Error('El simulador eligió una etiqueta fuera del enum enviado.');
    const salida = e.estado === 'PROPUESTA' ? { estado: 'PROPUESTA', sugerencias: elegidos.map(x => ({ filtro: 'categoria', nombre: x })) } : { estado: e.estado };
    return respuesta(200, {
      status: 'completed', usage: { total_input_tokens: 140 + [...cuerpo.input].length / 4 | 0, total_output_tokens: 40, total_thought_tokens: 0 },
      steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(salida) }] }],
    });
  }) as unknown as Transporte007;
  return Object.assign(f, { llamadas: () => n });
}

/** Reloj virtual para la simulación: `esperar` avanza el tiempo sin dormir. */
export function relojVirtualD705(inicio = 1_800_000_000_000) {
  let t = inicio;
  return { ahora: () => t, esperar: async (ms: number) => { t += ms; } };
}

// ─── Informe ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Resumen en Markdown de una ejecución, sin descripciones ni datos personales, para `evidencia/evaluacion-d705.md`. */
export function resumenMarkdownD705(e: EjecucionD705, evidencia: string): string {
  const us = (nano: number) => `US$${(nano / 1e9).toFixed(6)}`;
  const filas = e.resultados.map(r => `| ${r.id} | ${r.grupo} | ${r.esperado} | ${r.estado}${r.motivo ? ` (${r.motivo})` : ''} | ${r.alternativas.join('; ') || '—'} | ${r.correcto ? 'sí' : '**no**'} | ${r.http ?? '—'} | ${r.uso['total_input_tokens'] ?? '—'}/${r.cota} | ${r.uso['total_output_tokens'] ?? '—'} | ${r.duracionMs} |`);
  return [
    `### Ejecución ${e.ejecucion}${e.simulada ? ' (SIMULADA)' : ''}`,
    '',
    `- Evidencia: \`${evidencia}\``,
    `- Modelo \`${e.modelo}\` · huella \`${e.huellaConfiguracion}\` · corpus \`${e.corpus.version}\` (\`${e.corpus.huella.slice(0, 16)}…\`)`,
    `- Envíos: ${e.envios} · completa: ${e.completa ? 'sí' : 'no'}${e.detenida ? ` · detenida en ${e.detenida.id} (${e.detenida.motivo})` : ''} · máximo en un minuto: ${e.consumo.maximoEnviosEnUnMinuto}`,
    `- **Claras ${e.resumen.claras}/20 · tratamientos ${e.resumen.tratamientos}/10 · umbrales ${e.resumen.umbralesCumplidos ? 'CUMPLIDOS' : 'NO cumplidos'}**`,
    `- Consumo D-704: reserva ${us(e.consumo.reservaNano)}; estimado con precios de pago ${us(e.consumo.costeEstimadoNano)} (nivel gratuito: US$0); tokens entrada ${e.consumo.entrada}, salida ${e.consumo.salida}, pensamiento ${e.consumo.pensamiento}`,
    '',
    '| Caso | Grupo | Esperado | Obtenido | Alternativas | Correcto | HTTP | Entrada/cota | Salida | ms |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...filas,
    '',
  ].join('\n');
}
