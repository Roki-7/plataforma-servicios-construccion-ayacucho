import type { AvisoNegocio } from '../../notificaciones/api-publica.js';
import type { ResumenDeContratacion } from '../../contrataciones/api-publica.js';

/**
 * Avisos de la 005 (FR-525). Un aviso por destinatario y hecho, solo con identificadores (nunca texto libre, correo ni teléfono). Solo se REGISTRAN: la entrega es de la 006.
 *  - CIERRE_SOLICITADO: el cliente. OBSERVACION_REGISTRADA: el prestador. OBSERVACION_ATENDIDA: el cliente. CONTRATACION_FINALIZADA: el prestador.
 */
const base = (c: ResumenDeContratacion) => ({ solicitudId: c.solicitudId, versionTrabajo: null, contratacionId: c.id });

export const avisoDeCierreSolicitado = (c: ResumenDeContratacion): AvisoNegocio => ({ ...base(c), cuentaDestinatarioId: c.clienteCuentaId, tipo: 'CIERRE_SOLICITADO' });
export const avisoDeFinalizacion = (c: ResumenDeContratacion): AvisoNegocio => ({ ...base(c), cuentaDestinatarioId: c.prestadorCuentaId, tipo: 'CONTRATACION_FINALIZADA' });
export const avisoDeObservacionRegistrada = (c: ResumenDeContratacion, observacionId: string): AvisoNegocio =>
  ({ ...base(c), cuentaDestinatarioId: c.prestadorCuentaId, tipo: 'OBSERVACION_REGISTRADA', observacionId });
export const avisoDeObservacionAtendida = (c: ResumenDeContratacion, observacionId: string): AvisoNegocio =>
  ({ ...base(c), cuentaDestinatarioId: c.clienteCuentaId, tipo: 'OBSERVACION_ATENDIDA', observacionId });
