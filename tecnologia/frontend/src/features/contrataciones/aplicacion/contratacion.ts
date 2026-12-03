import { ErrorApi } from '../../usuarios-acceso/aplicacion/puertos.js';
import { fechaHoraLima } from '../../solicitudes-cotizaciones/aplicacion/cotizacion.js';
import type { Cotizacion, MotivoNoAceptable } from '../../solicitudes-cotizaciones/modelos/cotizaciones.js';
import type { AccionDeContratacion, CausaDeCancelacion, Contratacion, EstadoContratacion, RolEnContratacion, Transicion } from '../modelos/contratacion.js';

/** Plazo máximo que tiene el prestador para responder (D-04). La fecha límite real la fija el servidor: aquí solo se anticipa para informar al cliente. */
export const PLAZO_DE_CONFIRMACION_HORAS = 24;
const hora = 3_600_000;

export const etiquetasEstadoContratacion: Record<EstadoContratacion, string> = {
  EN_CONFIRMACION: 'Esperando confirmación', CONFIRMADA: 'Confirmada', RECHAZADA: 'Rechazada', VENCIDA: 'Vencida', CANCELADA: 'Cancelada',
  CIERRE_SOLICITADO: 'Cierre solicitado', FINALIZADA: 'Finalizada',
};
export const etiquetasCausa: Record<CausaDeCancelacion, string> = {
  SELECCION_RETIRADA: 'El cliente retiró la selección.', SOLICITUD_EDITADA: 'La solicitud cambió después de elegir la cotización.', SOLICITUD_CERRADA: 'El cliente cerró la solicitud.',
};
export const etiquetasAccion: Record<AccionDeContratacion, string> = { CONFIRMAR: 'Confirmar', RECHAZAR: 'Rechazar', RETIRAR: 'Retirar selección' };
export const etiquetasActor: Record<Transicion['actor'], string> = { CLIENTE: 'Cliente', PRESTADOR: 'Prestador', SISTEMA: 'Sistema' };

/** Una contratación sigue abierta a respuesta mientras está en confirmación. Las demás son resultados finales de la 004. */
export const estaPendiente = (c: Pick<Contratacion, 'estado'>) => c.estado === 'EN_CONFIRMACION';

/**
 * Fecha límite que el servidor fijará al elegir: la menor entre 24 horas y la vigencia de la cotización. Se muestra antes de confirmar la elección para que el cliente
 * sepa cuánto tiempo tiene el prestador. Si la vigencia ya pasó devuelve `undefined`: la cotización no se puede elegir.
 */
export function anticiparFechaLimite(vigenteHasta: string, ahora = new Date()): { limite: Date; porVigencia: boolean } | undefined {
  const porPlazo = ahora.getTime() + PLAZO_DE_CONFIRMACION_HORAS * hora; const vigencia = new Date(vigenteHasta).getTime();
  if (!Number.isFinite(vigencia) || vigencia <= ahora.getTime()) return undefined;
  return { limite: new Date(Math.min(porPlazo, vigencia)), porVigencia: vigencia < porPlazo };
}

/** «3 h 20 min», «45 min», «menos de 1 min» o «vencido». Los minutos se redondean hacia arriba para no mostrar un plazo mayor al real. */
export function tiempoRestante(fechaLimite: string, ahora = new Date()): string {
  const ms = new Date(fechaLimite).getTime() - ahora.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 'vencido';
  const minutos = Math.ceil(ms / 60_000);
  if (minutos < 1) return 'menos de 1 min';
  const h = Math.floor(minutos / 60); const m = minutos % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** `true` si el plazo de una contratación pendiente ya pasó aunque el servidor aún no la haya marcado como vencida. */
export const plazoVencido = (c: Pick<Contratacion, 'estado' | 'fechaLimite'>, ahora = new Date()) => c.estado === 'EN_CONFIRMACION' && new Date(c.fechaLimite).getTime() <= ahora.getTime();

/** Qué está pasando y qué sigue, dicho a cada participante. Nunca afirma que se haya avisado a nadie: los avisos solo se registran. */
export function explicacionDeContratacion(c: Pick<Contratacion, 'estado' | 'causa' | 'rol' | 'fechaLimite'>, ahora = new Date()): string {
  const cliente = c.rol === 'CLIENTE';
  switch (c.estado) {
    case 'EN_CONFIRMACION':
      if (plazoVencido(c, ahora)) return cliente ? 'El plazo terminó sin respuesta. La selección vencerá y podrás elegir otra cotización.' : 'El plazo para responder terminó. Ya no puedes confirmar ni rechazar esta selección.';
      return cliente ? `Esperando que el prestador confirme. Tiene hasta el ${fechaHoraLima(c.fechaLimite)} (quedan ${tiempoRestante(c.fechaLimite, ahora)}). Mientras tanto puedes retirar la selección.`
        : `Un cliente eligió tu cotización. Confirma o rechaza antes del ${fechaHoraLima(c.fechaLimite)} (quedan ${tiempoRestante(c.fechaLimite, ahora)}).`;
    case 'CONFIRMADA': return cliente ? 'El prestador confirmó. La solicitud quedó contratada con los términos que revisaste.' : 'Confirmaste la contratación con los términos aceptados por el cliente.';
    case 'RECHAZADA': return cliente ? 'El prestador rechazó la selección. Tu solicitud sigue abierta: puedes elegir otra cotización.' : 'Rechazaste esta selección. Tu cotización puede volver a elegirse si sigue vigente.';
    case 'VENCIDA': return cliente ? 'El prestador no respondió a tiempo. Tu solicitud sigue abierta: puedes elegir otra cotización.' : 'No respondiste a tiempo y la selección venció. Tu cotización puede volver a elegirse si sigue vigente.';
    case 'CIERRE_SOLICITADO': return cliente ? 'El prestador indicó que terminó el trabajo. Revísalo: puedes registrar observaciones o dar tu conformidad para finalizar la contratación.'
      : 'Solicitaste el cierre. El cliente revisará el trabajo: puede hacer observaciones, que debes atender, o dar su conformidad.';
    case 'FINALIZADA': return cliente ? 'Diste tu conformidad. La contratación finalizó y la solicitud quedó completada.' : 'El cliente dio su conformidad. La contratación finalizó.';
    case 'CANCELADA': return (c.causa ? etiquetasCausa[c.causa] : 'La selección se canceló.') + (cliente ? '' : ' Ya no tienes nada pendiente aquí.');
  }
}

const textoDeMotivoDeElegibilidad: Record<string, string> = {
  ESTIMADA: 'Es una cotización estimada: solo se puede elegir una definitiva.', RETIRADA: 'El prestador la retiró.', VENCIDA: 'Su vigencia terminó.',
  PENDIENTE_REVISION: 'Cambiaste la solicitud después de esta versión: el prestador debe actualizarla.', SOLICITUD_CERRADA: 'La solicitud está cerrada.',
  SELECCIONADA: 'Ya fue elegida.', NO_SELECCIONADA: 'La solicitud ya se contrató con otra cotización.', SELECCION_PENDIENTE: 'Ya hay una selección pendiente sobre esta cotización.',
};
export const textoDeMotivoDeElegibilidadDe = (motivo: string) => textoDeMotivoDeElegibilidad[motivo] ?? 'No cumple las condiciones para elegirla.';

/**
 * Por qué una cotización no se puede elegir ahora, según lo que ya muestra la 003. Vacío = se puede intentar (el servidor decide). Sirve para guiar, no para decidir.
 */
export function motivosParaNoElegir(c: Pick<Cotizacion, 'estado' | 'seleccionPendiente' | 'solicitudCerrada' | 'motivosNoAceptable' | 'versionVigente'>): string[] {
  const motivos: string[] = [];
  if (c.versionVigente.tipo === 'ESTIMADA') motivos.push('ESTIMADA');
  for (const m of c.motivosNoAceptable as readonly (MotivoNoAceptable | string)[]) if (!motivos.includes(m)) motivos.push(m);
  if (c.seleccionPendiente && !motivos.includes('SELECCION_PENDIENTE')) motivos.push('SELECCION_PENDIENTE');
  return motivos;
}

export interface FalloDeContratacion { mensaje: string; recargar: boolean; motivos: string[] }

/** Mensajes comprensibles por código. No reproduce datos del servidor ni revela si un recurso ajeno existe. */
export function falloDeContratacion(e: unknown): FalloDeContratacion {
  const base: FalloDeContratacion = { mensaje: e instanceof Error ? e.message : 'No se pudo completar la operación.', recargar: false, motivos: [] };
  if (!(e instanceof ErrorApi)) return base;
  const motivos = e.detalles.map(d => d.motivo);
  const porCodigo: Record<string, [string, boolean]> = {
    VERSION_DESACTUALIZADA: ['La contratación o la cotización cambió desde que la abriste. Vuelve a cargarla para ver lo vigente.', true],
    CONTRATACION_ACTIVA_EXISTENTE: ['Esta solicitud ya tiene una selección en curso o una contratación. Revísala en Mis contrataciones.', true],
    SELECCION_NO_PENDIENTE: ['Esta selección ya fue resuelta, así que no admite más cambios.', true],
    SELECCION_VENCIDA: ['El plazo para responder terminó. La selección ya no se puede confirmar, rechazar ni retirar.', true],
    SOLICITUD_NO_ABIERTA: ['La solicitud ya no está abierta, así que no admite elegir una cotización.', true],
    COTIZACION_PROPIA: ['No puedes elegir tu propia cotización.', false],
    COTIZACION_NO_ACEPTABLE: ['Esta cotización no se puede elegir ahora.', true],
    CONFLICTO_CONCURRENTE: ['Otra operación se cruzó con la tuya. Vuelve a cargar e inténtalo de nuevo.', true],
    CLAVE_IDEMPOTENCIA_REUTILIZADA: ['No se pudo reintentar esa operación. Vuelve a cargar e inténtalo de nuevo.', true],
    RECURSO_NO_DISPONIBLE: ['Esta contratación o cotización no está disponible. Puede haber cambiado o no corresponderte.', true],
    SIN_PERMISO: ['Tu cuenta no puede hacer esto. Revisa tu perfil en Mis perfiles.', false],
    DEPENDENCIA_NO_DISPONIBLE: ['No se pudo completar la operación. Inténtalo de nuevo en unos momentos.', false],
  };
  const [mensaje, recargar] = porCodigo[e.codigo] ?? [e.message, false];
  return { mensaje, recargar, motivos };
}

/** Texto de la acción en curso, para el estado ocupado y el aviso de resultado. */
export const resultadoDeAccion: Record<AccionDeContratacion, string> = {
  CONFIRMAR: 'Confirmaste la contratación.', RECHAZAR: 'Rechazaste la selección.', RETIRAR: 'Retiraste la selección.',
};

export const rolEnTexto: Record<RolEnContratacion, string> = { CLIENTE: 'Como cliente', PRESTADOR: 'Como prestador' };
