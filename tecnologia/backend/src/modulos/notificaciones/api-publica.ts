import type { ContextoTransaccion } from '../../compartido/aplicacion/transaccion.js';
export interface CorreoSeguridad {
  readonly tipo: 'recuperación' | 'verificar_correo' | 'contraseña_recuperada'; readonly destinatario: string;
  readonly asunto: string; readonly texto: string; readonly claveLogica: string;
  readonly desafioId?: string; readonly venceEn?: Date;
}
export interface NotificacionesApi { programar(correo: CorreoSeguridad, tx: ContextoTransaccion): Promise<void> }

export { tiposAvisoSolicitud, tiposAvisoContratacion, tiposAvisoObservacion, tiposAvisoNegocio } from './dominio/tipos-aviso.js';
export type { TipoAvisoNegocio, TipoAvisoContratacion, TipoAvisoObservacion } from './dominio/tipos-aviso.js';
import type { TipoAvisoNegocio } from './dominio/tipos-aviso.js';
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

/**
 * 006: puertos que Notificaciones define y la composición implementa. Usuarios y Contrataciones ya dependen de Notificaciones; importar en sentido contrario crearía
 * ciclos, así que la composición conecta las dos operaciones públicas estrechas (de solo lectura) que cada uno aporta.
 */
export interface DirectorioDeCorreos {
  /** Dirección de correo de la cuenta, o `null` si no existe. Solo para el transporte SMTP: nunca se guarda ni se registra. */
  correoDe(cuentaId: string): Promise<string | null>;
}
export interface PlazosDeRespuesta {
  /**
   * Fecha límite de las contrataciones `EN_CONFIRMACION` cuyo prestador es la cuenta y cuyo plazo sigue abierto. Las demás no aparecen.
   * Con `contratacionIds` vacío o ausente devuelve todas las de la cuenta (hasta `limite`).
   */
  abiertosPara(cuentaId: string, contratacionIds?: readonly string[], limite?: number): Promise<ReadonlyMap<string, Date>>;
}
