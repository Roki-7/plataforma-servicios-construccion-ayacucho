import { tiposAvisoNegocio, type TipoAvisoNegocio } from './tipos-aviso.js';

export type FamiliaAviso = 'SOLICITUD' | 'CONTRATACION' | 'SEGUIMIENTO';
/** Contenido fijo de un tipo de aviso. Sin datos de las partes: la bandeja y el correo nunca interpolan nada del negocio (FR-602, FR-608). */
export interface EntradaCatalogo {
  readonly familia: FamiliaAviso; readonly titulo: string; readonly mensaje: string;
  /** Destino relativo; `{id}` se reemplaza por el identificador de la solicitud o de la contratación del propio aviso. */
  readonly destino: 'SOLICITUD_PRESTADOR' | 'CONTRATACION';
  readonly correo: boolean; readonly prioridad: 0 | 1;
}

export const catalogoAvisos: Readonly<Record<TipoAvisoNegocio, EntradaCatalogo>> = {
  SOLICITUD_DIRIGIDA_PUBLICADA: { familia: 'SOLICITUD', titulo: 'Te enviaron una solicitud', mensaje: 'Un cliente publicó una solicitud dirigida a ti. Revísala y envía tu cotización.', destino: 'SOLICITUD_PRESTADOR', correo: true, prioridad: 0 },
  SOLICITUD_CAMBIADA: { familia: 'SOLICITUD', titulo: 'Una solicitud cambió', mensaje: 'Una solicitud en la que participas cambió. Revisa los cambios antes de continuar.', destino: 'SOLICITUD_PRESTADOR', correo: false, prioridad: 0 },
  SOLICITUD_CERRADA: { familia: 'SOLICITUD', titulo: 'Una solicitud se cerró', mensaje: 'Una solicitud en la que participabas fue cerrada por el cliente.', destino: 'SOLICITUD_PRESTADOR', correo: false, prioridad: 0 },
  SELECCION_RECIBIDA: { familia: 'CONTRATACION', titulo: 'Tu cotización fue elegida', mensaje: 'Un cliente eligió tu cotización. Confirma o rechaza antes de que venza el plazo.', destino: 'CONTRATACION', correo: true, prioridad: 1 },
  CONTRATACION_CONFIRMADA: { familia: 'CONTRATACION', titulo: 'Contratación confirmada', mensaje: 'El prestador confirmó la contratación. Ya pueden coordinar el trabajo.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
  SELECCION_RECHAZADA: { familia: 'CONTRATACION', titulo: 'Selección rechazada', mensaje: 'El prestador rechazó la contratación. Puedes elegir otra cotización.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
  SELECCION_VENCIDA: { familia: 'CONTRATACION', titulo: 'Plazo de confirmación vencido', mensaje: 'El plazo para confirmar la contratación venció sin respuesta.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
  SELECCION_RETIRADA: { familia: 'CONTRATACION', titulo: 'Selección retirada', mensaje: 'El cliente retiró la selección de tu cotización.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
  COTIZACION_NO_SELECCIONADA: { familia: 'CONTRATACION', titulo: 'Cotización no seleccionada', mensaje: 'El cliente eligió otra cotización para su solicitud.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
  CIERRE_SOLICITADO: { familia: 'SEGUIMIENTO', titulo: 'El prestador solicitó el cierre', mensaje: 'El prestador indica que terminó el trabajo. Revísalo y da tu conformidad u observaciones.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
  CONTRATACION_FINALIZADA: { familia: 'SEGUIMIENTO', titulo: 'Contratación finalizada', mensaje: 'El cliente dio su conformidad. La contratación quedó finalizada.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
  OBSERVACION_REGISTRADA: { familia: 'SEGUIMIENTO', titulo: 'Nueva observación', mensaje: 'El cliente registró una observación sobre el trabajo. Respóndela para continuar con el cierre.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
  OBSERVACION_ATENDIDA: { familia: 'SEGUIMIENTO', titulo: 'Observación atendida', mensaje: 'El prestador respondió tu observación. Revísala y márcala como resuelta o registra otra.', destino: 'CONTRATACION', correo: true, prioridad: 0 },
};

export const esTipoDeAviso = (valor: string): valor is TipoAvisoNegocio => (tiposAvisoNegocio as readonly string[]).includes(valor);
export const entregaInicialDe = (tipo: TipoAvisoNegocio): 'PENDIENTE' | 'NO_APLICA' => catalogoAvisos[tipo].correo ? 'PENDIENTE' : 'NO_APLICA';
export const prioridadDe = (tipo: TipoAvisoNegocio): 0 | 1 => catalogoAvisos[tipo].prioridad;

/** Enlace relativo del aviso. Solo identificadores del propio aviso; la pantalla de destino valida la participación (FR-606). */
export function enlaceDe(tipo: TipoAvisoNegocio, ids: { readonly solicitudId: string; readonly contratacionId: string | null }): string {
  const e = catalogoAvisos[tipo];
  if (e.destino === 'SOLICITUD_PRESTADOR') return `/prestador/solicitudes/${ids.solicitudId.toLowerCase()}`;
  return `/contrataciones/${(ids.contratacionId ?? '').toLowerCase()}`;
}
