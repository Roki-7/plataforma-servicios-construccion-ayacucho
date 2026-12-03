export const rolesDeSeguimiento = ['CLIENTE', 'PRESTADOR'] as const;
export type RolSeguimiento = typeof rolesDeSeguimiento[number];

export const accionesDeSeguimiento = ['SOLICITAR_CIERRE', 'REGISTRAR_OBSERVACION', 'ATENDER_OBSERVACION', 'RESOLVER_OBSERVACION', 'DAR_CONFORMIDAD'] as const;
export type AccionSeguimiento = typeof accionesDeSeguimiento[number];

export interface ConteoDeObservaciones { readonly abiertas: number; readonly atendidas: number; readonly resueltas: number; readonly total: number }

/**
 * Acciones que el estado de la contratación, el papel y las observaciones permiten ahora (FR-501 a FR-509). Es la misma regla que aplican los casos de uso; la vista solo la
 * muestra para que la interfaz ofrezca lo que de verdad se puede hacer.
 *  - CONFIRMADA: el prestador puede solicitar el cierre.
 *  - CIERRE_SOLICITADO: el cliente puede observar (mientras haya menos de `limiteDeAbiertas` abiertas), resolver si hay atendidas y dar su conformidad si no hay abiertas;
 *    el prestador puede atender si hay abiertas.
 *  - Cualquier otro estado, incluidos los terminales: ninguna.
 */
export function accionesPermitidas(estado: string, rol: RolSeguimiento, conteo: ConteoDeObservaciones, limiteDeAbiertas: number): readonly AccionSeguimiento[] {
  if (estado === 'CONFIRMADA') return rol === 'PRESTADOR' ? ['SOLICITAR_CIERRE'] : [];
  if (estado !== 'CIERRE_SOLICITADO') return [];
  if (rol === 'PRESTADOR') return conteo.abiertas > 0 ? ['ATENDER_OBSERVACION'] : [];
  const acciones: AccionSeguimiento[] = [];
  if (conteo.abiertas < limiteDeAbiertas) acciones.push('REGISTRAR_OBSERVACION');
  if (conteo.atendidas > 0) acciones.push('RESOLVER_OBSERVACION');
  if (conteo.abiertas === 0) acciones.push('DAR_CONFORMIDAD');
  return acciones;
}
