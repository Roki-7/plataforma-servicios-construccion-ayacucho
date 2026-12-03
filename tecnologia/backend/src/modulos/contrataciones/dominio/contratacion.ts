import {
  plazoMaximoDeConfirmacionHoras, transicionesPermitidas, type AccionContratacion, type CausaDeCancelacion, type EstadoContratacion, type RolContratacion,
} from './estados.js';
import { cotizacionNoAceptable, estadoIncompatible, seleccionNoPendiente, seleccionVencida } from './errores.js';

/** Contratación tal como la ve el dominio. Los instantes son `Date` en UTC; las cuentas solo se usan dentro del módulo y no se exponen en la API. */
export interface Contratacion {
  readonly id: string;
  readonly solicitudId: string;
  readonly cotizacionId: string;
  readonly clienteCuentaId: string;
  readonly prestadorId: string;
  readonly prestadorCuentaId: string;
  readonly estado: EstadoContratacion;
  readonly causa: CausaDeCancelacion | null;
  readonly fechaLimite: Date;
  readonly version: number;
  readonly creadaEn: Date;
  readonly actualizadaEn: Date;
}

const hora = 3_600_000;

/**
 * Fecha límite de confirmación: la menor entre `ahora + plazo` (24 h por omisión) y la vigencia de la cotización (D-04). Debe ser posterior a `ahora`: una cotización
 * ya vencida no se puede elegir (la 003 la declara no aceptable; esta guarda es la segunda barrera).
 */
export function calcularFechaLimite(ahora: Date, vigenteHasta: Date, plazoHoras: number = plazoMaximoDeConfirmacionHoras): Date {
  if (!Number.isFinite(plazoHoras) || plazoHoras < 1 || plazoHoras > plazoMaximoDeConfirmacionHoras) throw new RangeError('El plazo de confirmación debe estar entre 1 y 24 horas.');
  const limite = Math.min(ahora.getTime() + plazoHoras * hora, vigenteHasta.getTime());
  if (limite <= ahora.getTime()) throw cotizacionNoAceptable(['VENCIDA']);
  return new Date(limite);
}

/** `true` si la selección sigue dentro de su plazo: se puede responder hasta la fecha límite inclusive. */
export const dentroDePlazo = (fechaLimite: Date, ahora: Date): boolean => ahora.getTime() <= fechaLimite.getTime();

/**
 * Acciones que el estado, el papel y la hora permiten ahora (data-model.md §5). Pasada la fecha límite no hay ninguna: la selección vence aunque el proceso periódico
 * todavía no la haya marcado.
 */
export function accionesPermitidas(estado: EstadoContratacion, rol: RolContratacion, fechaLimite: Date, ahora: Date): readonly AccionContratacion[] {
  if (estado !== 'EN_CONFIRMACION' || !dentroDePlazo(fechaLimite, ahora)) return [];
  return rol === 'PRESTADOR' ? ['CONFIRMAR', 'RECHAZAR'] : ['RETIRAR'];
}

export const puedeTransicionar = (desde: EstadoContratacion, hacia: EstadoContratacion): boolean => transicionesPermitidas[desde].includes(hacia);

/** Exige que la contratación siga pendiente. Una ya resuelta responde `SELECCION_NO_PENDIENTE`. */
export function exigirPendiente(c: Pick<Contratacion, 'estado'>): void {
  if (c.estado !== 'EN_CONFIRMACION') throw seleccionNoPendiente();
}

/** Exige además que no haya pasado la fecha límite (confirmar y rechazar). */
export function exigirDentroDePlazo(c: Pick<Contratacion, 'estado' | 'fechaLimite'>, ahora: Date): void {
  // Una selección que ya venció (aunque el proceso periódico la haya marcado antes) responde igual que una a punto de marcarse.
  if (c.estado === 'VENCIDA') throw seleccionVencida();
  exigirPendiente(c);
  if (!dentroDePlazo(c.fechaLimite, ahora)) throw seleccionVencida();
}

/**
 * Transiciones de la 005 (FR-501, FR-502). Una contratación que no está en el estado de partida responde `ESTADO_INCOMPATIBLE`. No mutan la contratación; el actor lo
 * valida el caso de uso (solo el prestador solicita el cierre y solo el cliente da la conformidad) y lo repite la restricción de la base de datos.
 */
export function solicitarCierre(c: Contratacion, ahora: Date): Contratacion {
  if (c.estado !== 'CONFIRMADA') throw estadoIncompatible();
  return { ...c, estado: 'CIERRE_SOLICITADO', version: c.version + 1, actualizadaEn: ahora };
}
export function finalizar(c: Contratacion, ahora: Date): Contratacion {
  if (c.estado !== 'CIERRE_SOLICITADO') throw estadoIncompatible();
  return { ...c, estado: 'FINALIZADA', version: c.version + 1, actualizadaEn: ahora };
}

/** Resultado de una transición: el estado nuevo, su causa y la versión siguiente. No muta la contratación. */
export function transicionar(c: Contratacion, hacia: EstadoContratacion, ahora: Date, causa: CausaDeCancelacion | null = null): Contratacion {
  if (!puedeTransicionar(c.estado, hacia)) throw seleccionNoPendiente();
  if ((hacia === 'CANCELADA') !== (causa !== null)) throw new TypeError('La causa solo corresponde a la cancelación.');
  return { ...c, estado: hacia, causa, version: c.version + 1, actualizadaEn: ahora };
}

/**
 * Elegibilidad de una cotización para ser elegida (S-1): solo lo que ya expone la 003. Una cotización es elegible si es `DEFINITIVA` y no tiene motivos de
 * no aceptabilidad. Devuelve los motivos en el orden recibido, con `ESTIMADA` primero si corresponde.
 */
export function motivosDeNoElegibilidad(entrada: { readonly tipo: 'ESTIMADA' | 'DEFINITIVA'; readonly motivosNoAceptable: readonly string[] }): readonly string[] {
  return [...(entrada.tipo === 'ESTIMADA' ? ['ESTIMADA'] : []), ...entrada.motivosNoAceptable];
}
