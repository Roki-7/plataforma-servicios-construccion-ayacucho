import type { ContextoTransaccion } from '../../compartido/aplicacion/transaccion.js';

export type { CausaDeCancelacion, EstadoContratacion } from './dominio/estados.js';

/**
 * API pública de Contrataciones para otros módulos (004). La usa la composición para conectar el puerto `SeleccionPendiente` de Solicitudes: ningún otro módulo
 * importa Contrataciones directamente. No registra rutas HTTP ni expone repositorios.
 */
export interface ContratacionesApi {
  /**
   * Retira la selección pendiente de la solicitud (`CANCELADA` con la causa indicada), libera su cotización y avisa al prestador. Se invoca DENTRO de la transacción
   * del llamador, con la solicitud ya bloqueada `FOR UPDATE`. El actor del retiro es el cliente. Devuelve `true` si había una selección pendiente.
   */
  retirarSeleccionDeSolicitud(solicitudId: string, causa: 'SOLICITUD_EDITADA' | 'SOLICITUD_CERRADA', clienteCuentaId: string, tx: ContextoTransaccion): Promise<boolean>;
}
