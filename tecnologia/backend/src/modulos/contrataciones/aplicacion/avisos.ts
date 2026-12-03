import type { AvisoNegocio } from '../../notificaciones/api-publica.js';
import type { Contratacion } from '../dominio/contratacion.js';

/** Resultado de una contratación que produce avisos (FR-417). */
export type ResultadoDeContratacion = 'RECIBIDA' | 'CONFIRMADA' | 'RECHAZADA' | 'VENCIDA' | 'RETIRADA';

/**
 * Mapa resultado → destinatarios. Un aviso por destinatario y resultado, solo con identificadores (nunca texto libre, correo ni teléfono). Los avisos solo se
 * REGISTRAN: la entrega es de la 006 y ninguna ruta la afirma.
 *  - RECIBIDA: el prestador elegido. CONFIRMADA y RECHAZADA: el cliente. RETIRADA: el prestador. VENCIDA: ambas partes.
 *  - Al confirmar, además, cada autor de una cotización que pasa a `NO_SELECCIONADA` recibe `COTIZACION_NO_SELECCIONADA`.
 */
export function avisosDe(resultado: ResultadoDeContratacion, c: Contratacion, noSeleccionadas: readonly { readonly prestadorCuentaId: string }[] = []): AvisoNegocio[] {
  const aviso = (tipo: AvisoNegocio['tipo'], cuentaDestinatarioId: string): AvisoNegocio => ({ cuentaDestinatarioId, tipo, solicitudId: c.solicitudId, versionTrabajo: null, contratacionId: c.id });
  switch (resultado) {
    case 'RECIBIDA': return [aviso('SELECCION_RECIBIDA', c.prestadorCuentaId)];
    case 'CONFIRMADA': return [aviso('CONTRATACION_CONFIRMADA', c.clienteCuentaId), ...noSeleccionadas.map(n => aviso('COTIZACION_NO_SELECCIONADA', n.prestadorCuentaId))];
    case 'RECHAZADA': return [aviso('SELECCION_RECHAZADA', c.clienteCuentaId)];
    case 'VENCIDA': return [aviso('SELECCION_VENCIDA', c.clienteCuentaId), aviso('SELECCION_VENCIDA', c.prestadorCuentaId)];
    case 'RETIRADA': return [aviso('SELECCION_RETIRADA', c.prestadorCuentaId)];
  }
}
