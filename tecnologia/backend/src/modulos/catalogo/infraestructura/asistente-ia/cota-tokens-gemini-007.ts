import { limiteEntradaTokens007 } from '../../aplicacion/validar-descripcion-asistida.js';

/**
 * T047 · Cota local de tokens de entrada para el adaptador de Gemini (D-704a: 2 048 tokens totales de entrada, incluidos instrucciones, esquema y vocabulario
 * cerrado de la decisión I-4).
 *
 * Google no publica un tokenizador local para `gemini-3.5-flash-lite` y `countTokens` es una operación remota (research R-703 descarta usarla por
 * solicitud). Por eso la cota no estima: acota por arriba. Supuesto documentado en
 * `specs/007-asistente-ia/evidencia/preintegracion/cota-tokens.md`: el tokenizador es de subpalabras con respaldo por bytes, de modo que cada token
 * cubre al menos un byte UTF-8 del texto normalizado. Para no depender de la normalización interna se toma el máximo entre NFC y NFKC, cada espacio
 * cuenta como el marcador de 3 bytes que usan los tokenizadores SentencePiece y se añade un token por el posible prefijo.
 *
 * El vocabulario cambia con el catálogo. La cota se compone por partes:
 *   base (instrucciones y esqueleto del esquema) + envoltura del turno + Σ entradas del vocabulario + texto.
 * Una calibración autorizada puede sustituir la base (con la envoltura incluida) y el coste de cada etiqueta medida. Las etiquetas sin calibrar usan
 * la cota por bytes. Solo con todo calibrado se considera acreditada.
 */
export { limiteEntradaTokens007 };
/** Reserva para la envoltura del turno que añade el servicio. Supuesto conservador pendiente de calibración autorizada. */
export const reservaEnvolturaTokens007 = 64;

const espacio = /\s/u;

/** Cota superior de tokens de un texto bajo el supuesto de respaldo por bytes. No hace llamadas. */
export function cotaTextoTokens007(texto: string): number {
  const porForma = (forma: 'NFC' | 'NFKC') => {
    let total = 1;
    for (const c of texto.normalize(forma)) total += espacio.test(c) ? 3 : Buffer.byteLength(c, 'utf8');
    return total;
  };
  return Math.max(porForma('NFC'), porForma('NFKC'));
}

/**
 * Calibración medida con autorización. `tokensBase` cubre instrucciones, esqueleto del esquema y envoltura. `tokensPorEtiqueta` da el coste de cada
 * etiqueta del vocabulario, y `margenPorEntrada` el de las comillas y el separador de cada valor del `enum`. `huellaBase` es el SHA-256 de las
 * instrucciones y del esqueleto medidos: si cambian, la base calibrada deja de aplicarse.
 */
export interface CalibracionVocabulario007 {
  /** Modelo con el que se midió. Una calibración solo vale para su modelo: el tokenizador puede cambiar entre versiones. */
  readonly modelo: string;
  readonly huellaBase: string;
  readonly tokensBase: number;
  readonly tokensPorEtiqueta: Readonly<Record<string, number>>;
  readonly margenPorEntrada: number;
  /** Referencia a la evidencia de la medición, sin claves ni cuerpos. */
  readonly evidencia: string;
}

export interface PartesFijas007 {
  readonly instrucciones: string;
  /** Esquema serializado con el `enum` de nombres vacío. */
  readonly esqueleto: string;
  readonly huella: string;
}

export interface CotaEntradaGemini007 {
  /** Cota de la solicitud completa con las etiquetas del vocabulario indicadas. */
  cota(texto: string, etiquetas: readonly string[]): number;
  /** `true` solo si la base coincide con la calibrada y todas las etiquetas están calibradas. */
  acreditada(etiquetas: readonly string[]): boolean;
}

const enteroPositivo = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 1;

export function crearCotaEntrada007(partes: PartesFijas007, calibracion?: CalibracionVocabulario007): CotaEntradaGemini007 {
  if (calibracion) {
    const valida = typeof calibracion.modelo === 'string' && calibracion.modelo.trim() !== '' && /^[0-9a-f]{64}$/.test(calibracion.huellaBase) && enteroPositivo(calibracion.tokensBase)
      && Number.isSafeInteger(calibracion.margenPorEntrada) && calibracion.margenPorEntrada >= 0 && calibracion.evidencia.trim() !== ''
      && Object.values(calibracion.tokensPorEtiqueta).every(enteroPositivo);
    if (!valida) throw new Error('Calibración del vocabulario no válida.');
  }
  const baseCalibrada = calibracion !== undefined && calibracion.huellaBase === partes.huella;
  const base = baseCalibrada ? calibracion.tokensBase
    : cotaTextoTokens007(partes.instrucciones) + cotaTextoTokens007(partes.esqueleto) + reservaEnvolturaTokens007;
  const medida = (e: string) => (baseCalibrada ? calibracion.tokensPorEtiqueta[e] : undefined);
  const entrada = (e: string) => {
    const m = medida(e);
    // Sin calibrar: la etiqueta serializada (con comillas y escapes) más un token por el separador.
    return m !== undefined ? m + calibracion!.margenPorEntrada : cotaTextoTokens007(JSON.stringify(e)) + 1;
  };
  return {
    cota: (texto, etiquetas) => base + etiquetas.reduce((s, e) => s + entrada(e), 0) + cotaTextoTokens007(texto),
    acreditada: etiquetas => baseCalibrada && etiquetas.every(e => medida(e) !== undefined),
  };
}
