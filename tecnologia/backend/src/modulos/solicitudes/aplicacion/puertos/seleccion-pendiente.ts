import type { ContextoTransaccion } from '../../../../compartido/aplicacion/transaccion.js';

/** Causas con las que Solicitudes retira una selección pendiente (004, S-2). */
export type CausaDeRetiroDeSeleccion = 'SOLICITUD_EDITADA' | 'SOLICITUD_CERRADA';

/**
 * Puerto de Solicitudes hacia la selección pendiente de una contratación (004, FR-412 y FR-413). Lo implementa un adaptador de la composición sobre la API pública
 * de Contrataciones: Solicitudes no importa Contrataciones ni Cotizaciones. Se invoca DENTRO de la transacción de la edición o del cierre, con la solicitud ya
 * bloqueada `FOR UPDATE`, de modo que el retiro y el cambio son atómicos. Devuelve `true` si había una selección pendiente y se retiró.
 */
export interface SeleccionPendiente {
  retirarDeSolicitud(solicitudId: string, causa: CausaDeRetiroDeSeleccion, clienteCuentaId: string, tx: ContextoTransaccion): Promise<boolean>;
}
