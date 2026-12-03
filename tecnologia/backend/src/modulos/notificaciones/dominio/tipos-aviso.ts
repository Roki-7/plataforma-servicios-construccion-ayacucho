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
