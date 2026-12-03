import type { ContextoTransaccion } from '../../compartido/aplicacion/transaccion.js';
export interface CorreoSeguridad {
  readonly tipo: 'recuperación' | 'verificar_correo' | 'contraseña_recuperada'; readonly destinatario: string;
  readonly asunto: string; readonly texto: string; readonly claveLogica: string;
  readonly desafioId?: string; readonly venceEn?: Date;
}
export interface NotificacionesApi { programar(correo: CorreoSeguridad, tx: ContextoTransaccion): Promise<void> }

/** Tipos de aviso de negocio de la 003 (FR-344). La entrega, la visualización y la lectura son de la 006. */
export const tiposAvisoSolicitud = ['SOLICITUD_DIRIGIDA_PUBLICADA', 'SOLICITUD_CAMBIADA', 'SOLICITUD_CERRADA'] as const;
/** Tipos de aviso de contratación de la 004 (FR-417). Llevan `contratacionId`, no `versionTrabajo`, y su clave lógica es `tipo:contratacionId:cuentaId`. */
export const tiposAvisoContratacion = ['SELECCION_RECIBIDA', 'CONTRATACION_CONFIRMADA', 'SELECCION_RECHAZADA', 'SELECCION_VENCIDA', 'SELECCION_RETIRADA', 'COTIZACION_NO_SELECCIONADA',
  // 005: el cierre solicitado (al cliente) y la finalización (al prestador) también se identifican por contratación.
  'CIERRE_SOLICITADO', 'CONTRATACION_FINALIZADA'] as const;
/** Tipos de aviso de observación de la 005 (FR-525). Llevan `contratacionId` y `observacionId`; su clave lógica es `tipo:observacionId:cuentaId`. */
export const tiposAvisoObservacion = ['OBSERVACION_REGISTRADA', 'OBSERVACION_ATENDIDA'] as const;
export const tiposAvisoNegocio = [...tiposAvisoSolicitud, ...tiposAvisoContratacion, ...tiposAvisoObservacion] as const;
export type TipoAvisoNegocio = typeof tiposAvisoNegocio[number];
export type TipoAvisoContratacion = typeof tiposAvisoContratacion[number];
export type TipoAvisoObservacion = typeof tiposAvisoObservacion[number];
/** Solo identificadores: ningún texto libre, correo ni dato personal. `versionTrabajo` es `null` solo para el cierre. */
export interface AvisoNegocio {
  readonly cuentaDestinatarioId: string; readonly tipo: TipoAvisoNegocio; readonly solicitudId: string; readonly versionTrabajo: number | null;
  /** Obligatorio en los tipos de la 004 (con `versionTrabajo` nulo) y ausente en los de la 003. */
  readonly contratacionId?: string;
  /** Obligatorio en los tipos de observación de la 005 (junto con `contratacionId`) y ausente en los demás. */
  readonly observacionId?: string;
}
export interface AvisosNegocioApi {
  /**
   * Registra los avisos en la transacción del llamador (se revierten con ella) y es idempotente por clave lógica `tipo:solicitudId:versión:cuentaId`.
   * Devuelve cuántos avisos nuevos se insertaron. No envía nada y no usa `avisos_pendientes`.
   */
  registrar(avisos: readonly AvisoNegocio[], tx: ContextoTransaccion): Promise<number>;
}
