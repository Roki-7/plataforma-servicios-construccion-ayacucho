import { ErrorAplicacion, type DetalleError } from '../../../compartido/dominio/errores.js';
import { textoPlano } from '../../../compartido/dominio/texto-plano.js';
import { datosInvalidosDe, observacionNoAbierta, observacionNoAtendida, versionDesactualizada } from './errores.js';

export const estadosDeObservacion = ['ABIERTA', 'ATENDIDA', 'RESUELTA'] as const;
export type EstadoObservacion = typeof estadosDeObservacion[number];
export const resolucionesDeObservacion = ['CLIENTE', 'CONFORMIDAD'] as const;
export type ResolucionObservacion = typeof resolucionesDeObservacion[number];

/**
 * Límites del texto y de las observaciones simultáneas (research.md R-04). 10 a 1000 caracteres: lo bastante para describir un detalle y para que no sea una observación
 * vacía de contenido. Hasta 10 `ABIERTA` a la vez: limita el abuso sin impedir una revisión detallada. NO hay límite del total (decisión del Product Owner): atendida o
 * resuelta una observación, el cliente puede seguir observando, de modo que la revisión nunca queda bloqueada.
 */
export const longitudMinimaDeTexto = 10;
export const longitudMaximaDeTexto = 1000;
export const limitePorOmisionDeAbiertas = 10;

/** Observación tal como la ve el dominio. Las cuentas solo se usan dentro del módulo y nunca se exponen en la API. */
export interface Observacion {
  readonly id: string;
  readonly contratacionId: string;
  readonly numero: number;
  readonly autorCuentaId: string;
  readonly texto: string;
  readonly estado: EstadoObservacion;
  readonly respuesta: string | null;
  readonly respondidaEn: Date | null;
  readonly respondidaPorCuentaId: string | null;
  readonly resolucion: ResolucionObservacion | null;
  readonly resueltaEn: Date | null;
  readonly resueltaPorCuentaId: string | null;
  readonly version: number;
  readonly creadaEn: Date;
  readonly actualizadaEn: Date;
}

/**
 * Valida y normaliza un texto de observación o de respuesta: texto plano multilínea sin marcado ni caracteres de control, recortado y de 10 a 1000 caracteres.
 * Devuelve el texto listo para guardar. No refleja el valor recibido en el error.
 */
export function normalizarTexto(campo: string, valor: unknown): string {
  const errores: DetalleError[] = [];
  const normalizado = typeof valor === 'string' ? valor.replace(/\r\n?/g, '\n').trim() : valor;
  const texto = textoPlano(campo, normalizado, longitudMaximaDeTexto, errores, true);
  if (errores.length === 0 && [...texto].length < longitudMinimaDeTexto) errores.push({ campo, motivo: `Escriba al menos ${longitudMinimaDeTexto} caracteres.` });
  if (errores.length > 0) throw datosInvalidosDe(errores);
  return texto;
}

/** `ABIERTA → ATENDIDA`. Una observación admite una única respuesta: estado primero y versión después. */
export function atender(o: Observacion, respuesta: string, versionEsperada: number, prestadorCuentaId: string, ahora: Date): Observacion {
  if (o.estado !== 'ABIERTA') throw observacionNoAbierta();
  if (o.version !== versionEsperada) throw versionDesactualizada();
  return { ...o, estado: 'ATENDIDA', respuesta, respondidaEn: ahora, respondidaPorCuentaId: prestadorCuentaId, version: o.version + 1, actualizadaEn: ahora };
}

/** `ATENDIDA → RESUELTA` con resolución `CLIENTE`. */
export function resolver(o: Observacion, versionEsperada: number, clienteCuentaId: string, ahora: Date): Observacion {
  if (o.estado !== 'ATENDIDA') throw observacionNoAtendida();
  if (o.version !== versionEsperada) throw versionDesactualizada();
  return { ...o, estado: 'RESUELTA', resolucion: 'CLIENTE', resueltaEn: ahora, resueltaPorCuentaId: clienteCuentaId, version: o.version + 1, actualizadaEn: ahora };
}

export type ErrorDeDominioSeguimiento = ErrorAplicacion;
