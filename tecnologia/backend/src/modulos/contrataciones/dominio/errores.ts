import { ErrorAplicacion, type DetalleError } from '../../../compartido/dominio/errores.js';
import { sqlstate, type CondicionBd } from '../../../compartido/dominio/condicion-bd.js';

// Errores de Contrataciones con los códigos y estados HTTP del contrato. Todos son `ErrorAplicacion`. Sin valores del cliente ni detalles internos.

/** Restricciones que respaldan las reglas de Contrataciones. La migración 1796000000004 las crea con estos nombres. */
export const restriccionesDeContrataciones = {
  /** Índice único parcial `(solicitud_id) WHERE estado IN (activos)`. */
  activaPorSolicitud: 'ux_contratacion_activa',
} as const;

const error = (http: number, codigo: string, mensaje: string, detalles: readonly DetalleError[] = []) => new ErrorAplicacion(http, codigo, mensaje, detalles);

export const datosInvalidos = (campo: string, motivo: string) => error(400, 'DATOS_INVALIDOS', 'Revise los datos enviados.', [{ campo, motivo }]);
export const recursoNoDisponible = () => error(404, 'RECURSO_NO_DISPONIBLE', 'El recurso no está disponible.');
export const sinPermiso = () => error(403, 'SIN_PERMISO', 'No tiene permiso para esta operación.');
export const versionDesactualizada = () => error(409, 'VERSION_DESACTUALIZADA', 'La contratación o la cotización cambió. Vuelva a cargarla.');
export const conflictoConcurrente = () => error(409, 'CONFLICTO_CONCURRENTE', 'Hubo un conflicto con otra operación simultánea. Intente de nuevo.');
export const contratacionActivaExistente = () => error(409, 'CONTRATACION_ACTIVA_EXISTENTE', 'La solicitud ya tiene una contratación activa.');
export const seleccionNoPendiente = () => error(409, 'SELECCION_NO_PENDIENTE', 'La selección ya no está pendiente.');
export const seleccionVencida = () => error(409, 'SELECCION_VENCIDA', 'El plazo para confirmar la selección terminó.');
/** Estado de la contratación incompatible con la operación de seguimiento (005): cierre, observación, respuesta, resolución o conformidad. */
export const estadoIncompatible = () => error(409, 'ESTADO_INCOMPATIBLE', 'El estado actual de la contratación no admite esta operación.');
export const solicitudNoAbierta = () => error(409, 'SOLICITUD_NO_ABIERTA', 'La solicitud no está abierta.');
export const cotizacionPropia = () => error(422, 'COTIZACION_PROPIA', 'No puede elegir su propia cotización.');
/** `motivos` son los valores de `MotivoNoAceptable` de la 003 (más los de la 004); no incluyen datos de personas. */
export const cotizacionNoAceptable = (motivos: readonly string[]) =>
  error(422, 'COTIZACION_NO_ACEPTABLE', 'La cotización no se puede elegir.', motivos.map(motivo => ({ campo: 'cotizacionId', motivo })));
export const dependenciaNoDisponible = () => error(503, 'DEPENDENCIA_NO_DISPONIBLE', 'Servicio temporalmente no disponible.');

/**
 * Traduce las condiciones de base de datos esperadas de Contrataciones:
 *  - 23505 sobre el índice de contratación activa → `CONTRATACION_ACTIVA_EXISTENTE`;
 *  - 55P03 (espera de bloqueo agotada) → `CONFLICTO_CONCURRENTE`.
 * Cualquier otra condición queda sin traducir: es un fallo inesperado y no se oculta.
 */
export function traducirCondicionContrataciones(condicion: CondicionBd): ErrorAplicacion | undefined {
  const { sqlstate: codigo, restriccion } = condicion;
  if (codigo === sqlstate.bloqueoNoDisponible) return conflictoConcurrente();
  if (codigo === sqlstate.violacionUnica && restriccion === restriccionesDeContrataciones.activaPorSolicitud) return contratacionActivaExistente();
  return undefined;
}
