import { datosInvalidos } from '../../../compartido/dominio/errores.js';

export interface PosicionDeAviso { readonly creadoEn: Date; readonly id: string }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

/**
 * Cursor opaco `(creadoEn, id)` en base64url. La fecha lleva microsegundos (precisión de PostgreSQL) para no repetir ni omitir avisos.
 * Un valor mal formado se rechaza sin reflejarlo.
 */
export const codificarCursor = (creadoEnMicros: string, id: string): string => Buffer.from(`${creadoEnMicros}|${id}`, 'utf8').toString('base64url');

export function decodificarCursor(cursor: string): { readonly creadoEnMicros: string; readonly id: string } {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(cursor)) throw datosInvalidos('Parámetro de consulta no válido.');
  const bruto = Buffer.from(cursor, 'base64url');
  if (bruto.toString('base64url') !== cursor) throw datosInvalidos('Parámetro de consulta no válido.');
  const partes = bruto.toString('utf8').split('|');
  const [fecha, id] = partes;
  if (partes.length !== 2 || !fecha || !id || !iso.test(fecha) || !uuid.test(id) || Number.isNaN(Date.parse(fecha.slice(0, 23) + 'Z'))) throw datosInvalidos('Parámetro de consulta no válido.');
  return { creadoEnMicros: fecha, id };
}
