/**
 * Estados, causas, papeles y acciones de la contratación (004 y 005; data-model.md §1 y §6). Sin dependencias externas.
 * `CIERRE_SOLICITADO` y `FINALIZADA` los añade la 005. `EN_EJECUCION` pertenece a la 010 y la cancelación de una contratación confirmada, a la 011.
 */
export const estadosDeContratacion = ['EN_CONFIRMACION', 'CONFIRMADA', 'RECHAZADA', 'VENCIDA', 'CANCELADA', 'CIERRE_SOLICITADO', 'FINALIZADA'] as const;
export type EstadoContratacion = typeof estadosDeContratacion[number];

export const causasDeCancelacion = ['SELECCION_RETIRADA', 'SOLICITUD_EDITADA', 'SOLICITUD_CERRADA'] as const;
export type CausaDeCancelacion = typeof causasDeCancelacion[number];

export const rolesDeContratacion = ['CLIENTE', 'PRESTADOR'] as const;
export type RolContratacion = typeof rolesDeContratacion[number];
export type ActorDeTransicion = RolContratacion | 'SISTEMA';

export const accionesDeContratacion = ['CONFIRMAR', 'RECHAZAR', 'RETIRAR'] as const;
export type AccionContratacion = typeof accionesDeContratacion[number];

/** Plazo máximo para que el prestador responda, en horas (D-04 de la 004: menor entre este plazo y la vigencia de la cotización). */
export const plazoMaximoDeConfirmacionHoras = 24;

/** Estados que ocupan la solicitud: una sola contratación activa por solicitud (RF21, DA04). La 004 produce los dos primeros; la 005 añade `CIERRE_SOLICITADO`, que sigue ocupando la solicitud. */
export const estadosActivos: readonly string[] = ['EN_CONFIRMACION', 'CONFIRMADA', 'EN_EJECUCION', 'CIERRE_SOLICITADO'];
export const estadosTerminales: readonly EstadoContratacion[] = ['RECHAZADA', 'VENCIDA', 'CANCELADA', 'FINALIZADA'];

/** Transiciones permitidas. Es la única fuente de la regla en el dominio; el disparador de la base de datos la repite como defensa en profundidad. */
export const transicionesPermitidas: Readonly<Record<EstadoContratacion, readonly EstadoContratacion[]>> = {
  EN_CONFIRMACION: ['CONFIRMADA', 'RECHAZADA', 'VENCIDA', 'CANCELADA'],
  CONFIRMADA: ['CIERRE_SOLICITADO'], CIERRE_SOLICITADO: ['FINALIZADA'],
  RECHAZADA: [], VENCIDA: [], CANCELADA: [], FINALIZADA: [],
};
