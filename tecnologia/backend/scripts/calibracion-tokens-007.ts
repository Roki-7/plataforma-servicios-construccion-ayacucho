import type { CandidataVocabulario007 } from '../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import {
  type CalibracionVocabulario007, crearCotaEntrada007, reservaEnvolturaTokens007,
} from '../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import {
  esquemaSalida007, etiquetasVocabulario007, type ModeloGemini007, partesFijas007,
} from '../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';

/**
 * T045/T047 · Calibración de tokens con `countTokens` (fase 1 autorizada por el PO el 2026-12-10: hasta 90 solicitudes, solo datos ficticios).
 *
 * - Host y ruta fijos (`v1beta`, la única versión con `countTokens` documentada), clave solo en la cabecera `x-goog-api-key`, sin redirecciones.
 * - Tope duro de 90 solicitudes por ejecución; se detiene en el primer fallo y nunca reintenta.
 * - Solo se registra el número `totalTokens` de cada medición: ni cuerpos de respuesta, ni cabeceras, ni la clave.
 * - El resultado es **provisional**: Google no documenta que `countTokens` cuente el esquema de salida, así que la cota solo se acredita al
 *   contrastarla con `usage.total_input_tokens` de interacciones reales, que requieren otra autorización (decision-i4.md §5 d).
 */
export const modeloCalibracion007: ModeloGemini007 = 'gemini-3.5-flash-lite';
export const urlCountTokens007 = `https://generativelanguage.googleapis.com/v1beta/models/${modeloCalibracion007}:countTokens`;
/** Revisión que muestra el ejemplo oficial de `countTokens` (página «Tokens», consultada el 2026-12-10). */
export const revisionApi007 = '2026-05-20';
export const maximoSolicitudes007 = 90;
/**
 * Separación entre solicitudes: 6,1 s → como máximo 10 por minuto, el tope global de WasiMaki y por debajo de las 15 RPM del proyecto (T044). Google
 * indica que `countTokens` no consume cuota de inferencia, pero no publica su límite propio: se aplica el mismo ritmo. 90 solicitudes ≈ 9 min.
 */
export const pausaEntreSolicitudesMs007 = 6_100;
/** Margen sobre la base medida, por la envoltura del turno que `countTokens` puede no reflejar. */
export const margenBase007 = 0.1;

export type TipoMedicion007 = 'instrucciones' | 'esqueleto' | 'lista' | 'solicitud' | 'solicitud-esquema' | 'etiqueta';
export interface Medicion007 {
  readonly id: string;
  readonly tipo: TipoMedicion007;
  readonly etiqueta?: string;
  readonly cuerpo: Readonly<Record<string, unknown>>;
}

const comoTexto = (texto: string) => ({ contents: [{ role: 'user', parts: [{ text: texto }] }] });

/** Plan fijo de mediciones. Lanza un error si superaría el tope autorizado. */
export function planCalibracion007(vocabulario: readonly CandidataVocabulario007[], textoFicticio: string): Medicion007[] {
  const partes = partesFijas007();
  const etiquetas = [...etiquetasVocabulario007(vocabulario).keys()];
  const solicitud = {
    model: `models/${modeloCalibracion007}`,
    systemInstruction: { parts: [{ text: partes.instrucciones }] },
    contents: [{ role: 'user', parts: [{ text: textoFicticio }] }],
  };
  const plan: Medicion007[] = [
    { id: 'M01', tipo: 'instrucciones', cuerpo: comoTexto(partes.instrucciones) },
    { id: 'M02', tipo: 'esqueleto', cuerpo: comoTexto(partes.esqueleto) },
    { id: 'M03', tipo: 'lista', cuerpo: comoTexto(JSON.stringify(etiquetas)) },
    // Las etiquetas van antes que las solicitudes completas: si `generateContentRequest` no se admite, la base y las etiquetas ya están medidas.
    ...etiquetas.map((etiqueta, i): Medicion007 => ({ id: `E${String(i + 1).padStart(3, '0')}`, tipo: 'etiqueta', etiqueta, cuerpo: comoTexto(etiqueta) })),
    { id: 'M04', tipo: 'solicitud', cuerpo: { generateContentRequest: solicitud } },
    {
      id: 'M05', tipo: 'solicitud-esquema',
      cuerpo: { generateContentRequest: { ...solicitud, generationConfig: { responseMimeType: 'application/json', responseJsonSchema: esquemaSalida007(etiquetas) } } },
    },
  ];
  if (plan.length > maximoSolicitudes007) throw new Error(`El plan requiere ${plan.length} solicitudes y el tope autorizado es ${maximoSolicitudes007}.`);
  return plan;
}

export interface RespuestaHttp007 { readonly status: number; json(): Promise<unknown> }
export type Fetch007 = (url: string, init: {
  method: 'POST'; headers: Record<string, string>; body: string; redirect: 'error'; signal: AbortSignal;
}) => Promise<RespuestaHttp007>;

export interface ResultadoMedicion007 { readonly id: string; readonly tipo: TipoMedicion007; readonly etiqueta?: string; readonly totalTokens: number }
export interface EjecucionCalibracion007 {
  readonly modelo: string;
  readonly solicitudes: number;
  readonly resultados: readonly ResultadoMedicion007[];
  /** Primer fallo, sin contenido: identificador de la medición y clase de error. La ejecución se detiene en él. */
  readonly fallo?: { readonly id: string; readonly motivo: string };
}

export async function ejecutarCalibracion007(
  plan: readonly Medicion007[], clave: string, enviar: Fetch007,
  opciones: { readonly pausaMs?: number; readonly plazoMs?: number; readonly esperar?: (ms: number) => Promise<void> } = {},
): Promise<EjecucionCalibracion007> {
  if (!/^[\x21-\x7e]{20,256}$/.test(clave)) throw new Error('La clave no tiene un formato admitido.');
  if (plan.length > maximoSolicitudes007) throw new Error('El plan supera el tope autorizado.');
  const esperar = opciones.esperar ?? (ms => new Promise<void>(r => setTimeout(r, ms)));
  const resultados: ResultadoMedicion007[] = [];
  let solicitudes = 0;
  for (const m of plan) {
    if (solicitudes > 0) await esperar(Math.max(opciones.pausaMs ?? pausaEntreSolicitudesMs007, pausaEntreSolicitudesMs007));
    if (solicitudes >= maximoSolicitudes007) throw new Error('Tope de solicitudes alcanzado.');
    solicitudes += 1;
    let r: RespuestaHttp007;
    try {
      r = await enviar(urlCountTokens007, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(opciones.plazoMs ?? 10_000), body: JSON.stringify(m.cuerpo),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': clave, 'api-revision': revisionApi007 },
      });
    } catch {
      return { modelo: modeloCalibracion007, solicitudes, resultados, fallo: { id: m.id, motivo: 'transporte' } };
    }
    if (r.status !== 200) return { modelo: modeloCalibracion007, solicitudes, resultados, fallo: { id: m.id, motivo: `http-${r.status}` } };
    let total: unknown;
    try { total = ((await r.json()) as { totalTokens?: unknown } | null)?.totalTokens; } catch { total = undefined; }
    if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 1) {
      return { modelo: modeloCalibracion007, solicitudes, resultados, fallo: { id: m.id, motivo: 'respuesta' } };
    }
    resultados.push({ id: m.id, tipo: m.tipo, ...(m.etiqueta === undefined ? {} : { etiqueta: m.etiqueta }), totalTokens: total });
  }
  return { modelo: modeloCalibracion007, solicitudes, resultados };
}

export interface PropuestaCalibracion007 {
  readonly provisional: true;
  readonly calibracion: CalibracionVocabulario007;
  readonly analisis: {
    readonly instrucciones: number; readonly esqueleto: number; readonly lista: number; readonly sumaEtiquetas: number;
    readonly solicitud: number | null; readonly solicitudConEsquema: number | null;
    /** `solicitudConEsquema − solicitud`. `0` indica que `countTokens` no contabilizó el esquema (o no lo admitió). */
    readonly efectoEsquema: number | null;
    /** Cota calibrada de la solicitud medida en M05. Debe ser ≥ el uso real que informe la interacción autorizada. */
    readonly cotaCalibradaReferencia: number;
    readonly pendiente: string;
  };
}

/** Deriva la calibración propuesta. Exige todas las mediciones de base y de etiquetas; las de solicitud son informativas. */
export function proponerCalibracion007(
  ejecucion: EjecucionCalibracion007, vocabulario: readonly CandidataVocabulario007[], textoFicticio: string, evidencia: string,
): PropuestaCalibracion007 {
  if (ejecucion.modelo !== modeloCalibracion007) throw new Error('La ejecución corresponde a otro modelo.');
  const uno = (tipo: TipoMedicion007) => ejecucion.resultados.find(r => r.tipo === tipo)?.totalTokens;
  const etiquetas = [...etiquetasVocabulario007(vocabulario).keys()];
  const porEtiqueta = new Map(ejecucion.resultados.filter(r => r.tipo === 'etiqueta').map(r => [r.etiqueta!, r.totalTokens]));
  const instrucciones = uno('instrucciones'); const esqueleto = uno('esqueleto'); const lista = uno('lista');
  if (instrucciones === undefined || esqueleto === undefined || lista === undefined || etiquetas.some(e => !porEtiqueta.has(e))) {
    throw new Error('Faltan mediciones obligatorias: no se propone calibración.');
  }
  const sumaEtiquetas = etiquetas.reduce((s, e) => s + porEtiqueta.get(e)!, 0);
  const margenPorEntrada = Math.max(2, Math.ceil(Math.max(0, lista - sumaEtiquetas) / etiquetas.length) + 1);
  const partes = partesFijas007();
  const calibracion: CalibracionVocabulario007 = {
    modelo: modeloCalibracion007,
    huellaBase: partes.huella,
    tokensBase: Math.ceil((instrucciones + esqueleto + reservaEnvolturaTokens007) * (1 + margenBase007)),
    tokensPorEtiqueta: Object.fromEntries(etiquetas.map(e => [e, porEtiqueta.get(e)!])),
    margenPorEntrada,
    evidencia,
  };
  const solicitud = uno('solicitud') ?? null; const solicitudConEsquema = uno('solicitud-esquema') ?? null;
  return {
    provisional: true,
    calibracion,
    analisis: {
      instrucciones, esqueleto, lista, sumaEtiquetas, solicitud, solicitudConEsquema,
      efectoEsquema: solicitud !== null && solicitudConEsquema !== null ? solicitudConEsquema - solicitud : null,
      cotaCalibradaReferencia: crearCotaEntrada007(partes, calibracion).cota(textoFicticio, etiquetas),
      pendiente: 'Acreditar con usage.total_input_tokens de interacciones reales autorizadas (decision-i4.md §5 d). Hasta entonces no se carga en el adaptador.',
    },
  };
}
