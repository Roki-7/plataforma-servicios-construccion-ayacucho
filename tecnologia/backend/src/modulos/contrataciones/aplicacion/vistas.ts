import type { ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { accionesPermitidas, type Contratacion } from '../dominio/contratacion.js';
import type { RolContratacion } from '../dominio/estados.js';
import type { TerminosGuardados, TransicionGuardada } from './puertos/repositorio.js';

/** Papel de la cuenta en la contratación. Una cuenta no puede ser las dos partes: la base de datos lo impide. */
export const rolDe = (c: Contratacion, cuentaId: string): RolContratacion | null =>
  c.clienteCuentaId === cuentaId ? 'CLIENTE' : c.prestadorCuentaId === cuentaId ? 'PRESTADOR' : null;

/**
 * Vista de `C004Contratacion`. Nunca incluye cuentas, correos ni teléfonos. El nombre público del prestador solo se incluye para el cliente, que ya es participante.
 * `acciones` se calcula con la hora oficial del sistema: pasada la fecha límite no hay ninguna.
 */
export function vistaDeContratacion(c: Contratacion, rol: RolContratacion, precioCentimos: number, ahora: Date, nombrePublico?: string): { [campo: string]: ValorJson } {
  return {
    contratacionId: c.id, solicitudId: c.solicitudId, cotizacionId: c.cotizacionId, estado: c.estado, ...(c.causa ? { causa: c.causa } : {}), rol, prestadorId: c.prestadorId,
    ...(rol === 'CLIENTE' && nombrePublico ? { prestadorNombrePublico: nombrePublico } : {}), precioCentimos, fechaLimite: c.fechaLimite.toISOString(), version: c.version,
    acciones: [...accionesPermitidas(c.estado, rol, c.fechaLimite, ahora)], creadaEn: c.creadaEn.toISOString(), actualizadaEn: c.actualizadaEn.toISOString(),
  };
}

/** Vista de `C004Terminos`. */
export function vistaDeTerminos(t: TerminosGuardados, cotizacionId: string): { [campo: string]: ValorJson } {
  return {
    cotizacionId, versionCotizacion: t.cotizacionVersion, versionTrabajoSolicitud: t.versionTrabajoSolicitud, alcance: t.alcance,
    ...(t.exclusiones ? { exclusiones: t.exclusiones } : {}), ...(t.materiales ? { materiales: t.materiales } : {}), ...(t.manoDeObra ? { manoDeObra: t.manoDeObra } : {}),
    precioCentimos: t.precioCentimos, moneda: 'PEN', ...(t.formaCalculo ? { formaCalculo: t.formaCalculo } : {}), plazoDias: t.plazoDias, condicionesPago: t.condicionesPago,
    vigenteHasta: t.vigenteHasta.toISOString(), aceptadosEn: t.aceptadosEn.toISOString(),
  };
}

/** Vista de `C004Transicion`: el actor es solo su papel, nunca la cuenta. */
export const vistaDeTransicion = (t: TransicionGuardada): { [campo: string]: ValorJson } =>
  ({ desde: t.desde, hacia: t.hacia, causa: t.causa, actor: t.actor, creadaEn: t.creadaEn.toISOString() });
