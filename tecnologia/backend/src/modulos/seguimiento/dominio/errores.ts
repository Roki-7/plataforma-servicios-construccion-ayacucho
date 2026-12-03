import { ErrorAplicacion, type DetalleError } from '../../../compartido/dominio/errores.js';
import { sqlstate, type CondicionBd } from '../../../compartido/dominio/condicion-bd.js';

// Errores de Seguimiento con los códigos y estados HTTP del contrato de la 005. Todos son `ErrorAplicacion`. Sin valores del cliente ni detalles internos.

/** Restricciones que respaldan las reglas de Seguimiento. La migración 1796000000011 las crea con estos nombres. */
export const restriccionesDeSeguimiento = { numeroUnico: 'seguimiento_observaciones_numero_unico' } as const;

const error = (http: number, codigo: string, mensaje: string, detalles: readonly DetalleError[] = []) => new ErrorAplicacion(http, codigo, mensaje, detalles);

export const datosInvalidos = (campo: string, motivo: string) => error(400, 'DATOS_INVALIDOS', 'Revise los datos enviados.', [{ campo, motivo }]);
export const datosInvalidosDe = (detalles: readonly DetalleError[]) => error(400, 'DATOS_INVALIDOS', 'Revise los datos enviados.', detalles);
export const recursoNoDisponible = () => error(404, 'RECURSO_NO_DISPONIBLE', 'El recurso no está disponible.');
export const sinPermiso = () => error(403, 'SIN_PERMISO', 'No tiene permiso para esta operación.');
export const versionDesactualizada = () => error(409, 'VERSION_DESACTUALIZADA', 'La contratación o la observación cambió. Vuelva a cargarla.');
export const conflictoConcurrente = () => error(409, 'CONFLICTO_CONCURRENTE', 'Hubo un conflicto con otra operación simultánea. Intente de nuevo.');
export const estadoIncompatible = () => error(409, 'ESTADO_INCOMPATIBLE', 'El estado actual de la contratación no admite esta operación.');
export const observacionesAbiertas = () => error(409, 'OBSERVACIONES_ABIERTAS', 'Hay observaciones abiertas. Espere la respuesta del prestador antes de dar su conformidad.');
export const observacionNoAbierta = () => error(409, 'OBSERVACION_NO_ABIERTA', 'La observación ya fue atendida.');
export const observacionNoAtendida = () => error(409, 'OBSERVACION_NO_ATENDIDA', 'La observación todavía no tiene respuesta o ya está resuelta.');
export const limiteDeObservaciones = () => error(422, 'LIMITE_DE_OBSERVACIONES', 'Hay demasiadas observaciones abiertas. Espere a que el prestador atienda alguna.', [{ campo: 'texto', motivo: 'ABIERTAS' }]);
export const dependenciaNoDisponible = () => error(503, 'DEPENDENCIA_NO_DISPONIBLE', 'Servicio temporalmente no disponible.');

/** Traduce 55P03 (espera de bloqueo agotada) y la violación del número único de observación (carrera) a `CONFLICTO_CONCURRENTE`. Lo demás queda sin traducir. */
export function traducirCondicionSeguimiento(condicion: CondicionBd): ErrorAplicacion | undefined {
  if (condicion.sqlstate === sqlstate.bloqueoNoDisponible) return conflictoConcurrente();
  if (condicion.sqlstate === sqlstate.violacionUnica && condicion.restriccion === restriccionesDeSeguimiento.numeroUnico) return conflictoConcurrente();
  return undefined;
}
