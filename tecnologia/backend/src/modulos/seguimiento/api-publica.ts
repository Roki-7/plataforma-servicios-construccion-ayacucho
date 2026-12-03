import type { ContextoTransaccion } from '../../compartido/aplicacion/transaccion.js';

/** Contratación con cierre solicitado y su estado de revisión (FR-511, SC-509). Solo identificadores, fechas y conteos: ningún texto ni cuenta. */
export interface CierrePendiente {
  readonly contratacionId: string;
  readonly solicitudId: string;
  /** Fecha de la solicitud de cierre, tomada del historial inmutable. */
  readonly cierreSolicitadoEn: Date;
  readonly abiertas: number;
  readonly atendidas: number;
  readonly resueltas: number;
  readonly total: number;
}

/**
 * API pública de Seguimiento (005) para otros módulos. Hoy solo lectura, para 011 y 012: identifica las contrataciones que llevan tiempo en `CIERRE_SOLICITADO`
 * (sin conformidad del cliente) sin decidir nada sobre ellas (D3: sin cierre automático ni plazos). No registra rutas HTTP ni expone repositorios.
 */
export interface SeguimientoApi {
  /** De la más antigua a la más reciente, hasta `limite`. Una consulta indexada de contrataciones y una de conteos. */
  cierresPendientes(limite: number, tx?: ContextoTransaccion): Promise<readonly CierrePendiente[]>;
}
