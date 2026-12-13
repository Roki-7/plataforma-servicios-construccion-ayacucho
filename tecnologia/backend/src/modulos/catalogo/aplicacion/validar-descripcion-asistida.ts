import { datosInvalidos, ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import type { ComprobacionPrivacidad007 } from './puertos/asistencia-ia.js';

const mensajePrivacidad = 'Retire nombres completos, teléfonos, direcciones exactas, correos y documentos de identidad antes de volver a intentar.';

/**
 * Límite de tokens de entrada de la solicitud completa al intérprete: texto, instrucciones, esquema y vocabulario cerrado. Enmienda D-704a del 2026-12-10
 * (decisión I-4, opción A): pasa de 1 024 a 2 048 para admitir la lista cerrada del catálogo vigente. La salida sigue limitada a 256 tokens.
 */
export const limiteEntradaTokens007 = 2048;

/** Controles C0 y DEL salvo tabulador, salto de línea y retorno de carro (mismo conjunto que la clase [\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]). */
function tieneControlProhibido(texto: string) {
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    if ((c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) || c === 0x7f) return true;
  }
  return false;
}

/**
 * Forma y privacidad de la descripción, sin la cota de tokens. Los 400 de la descripción llevan siempre el detalle `campo: descripcion`. La interfaz
 * distingue así un rechazo de la 007 del 400 sin detalles con el que una composición sin la 007 responde a una ruta sin contrato (D-706B).
 */
export function validarTextoAsistido(entrada: unknown, evaluarPrivacidad: ComprobacionPrivacidad007): string {
  if (typeof entrada !== 'object' || entrada === null || !('descripcion' in entrada) || Object.keys(entrada).length !== 1) {
    throw datosInvalidos('Introduzca una sola descripción del trabajo.', [{ campo: 'descripcion', motivo: 'requerida' }]);
  }
  const bruto = entrada.descripcion;
  if (typeof bruto !== 'string' || !bruto.isWellFormed() || tieneControlProhibido(bruto)
      || [...bruto].length > 500 || !bruto.trim()) {
    throw datosInvalidos('Introduzca una descripción de hasta 500 caracteres.', [{ campo: 'descripcion', motivo: 'formato' }]);
  }
  const texto = bruto.normalize('NFC').trim();
  let privacidad: ReturnType<ComprobacionPrivacidad007>;
  try { privacidad = evaluarPrivacidad(texto); }
  catch { privacidad = 'dudoso'; }
  if (privacidad !== 'apta') throw new ErrorAplicacion(422, 'DESCRIPCION_REQUIERE_CORRECCION', mensajePrivacidad);
  return texto;
}

export const cotaAdmitida007 = (tokens: number) => Number.isSafeInteger(tokens) && tokens >= 1 && tokens <= limiteEntradaTokens007;

export function comprobarCotaEntrada(tokens: number): void {
  if (!cotaAdmitida007(tokens)) {
    throw new ErrorAplicacion(422, 'LIMITE_ENTRADA_INTERPRETACION', 'Reduzca la descripción para ajustarla al límite de tokens.');
  }
}

export function validarDescripcionAsistida(entrada: unknown, evaluarPrivacidad: ComprobacionPrivacidad007, cotaEntrada: (texto: string) => number) {
  const texto = validarTextoAsistido(entrada, evaluarPrivacidad);
  comprobarCotaEntrada(cotaEntrada(texto));
  return texto;
}
