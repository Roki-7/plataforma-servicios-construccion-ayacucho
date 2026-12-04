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

/** Lo que otros módulos pueden saber de una contratación (005). Incluye las cuentas porque solo se usa dentro del servidor; nunca se expone en la API HTTP. */
export interface ResumenDeContratacion {
  readonly id: string;
  readonly solicitudId: string;
  readonly clienteCuentaId: string;
  readonly prestadorCuentaId: string;
  readonly estado: import('./dominio/estados.js').EstadoContratacion;
  readonly version: number;
  readonly actualizadaEn: Date;
}

/** Contratación con cierre solicitado y la fecha de esa solicitud, tomada del historial inmutable (FR-511). */
export interface CierreSolicitado { readonly contratacionId: string; readonly solicitudId: string; readonly cierreSolicitadoEn: Date }

/**
 * API pública de Contrataciones para Seguimiento (005). Contrataciones sigue siendo la única dueña del estado (FR-516): estas operaciones validan la transición, el
 * actor y la versión, y escriben el historial. Todas se invocan DENTRO de la transacción del llamador, con el orden global de bloqueos
 * (solicitud → cotización → contratación).
 */
export interface ContratacionesParaSeguimiento {
  /** Identidad y estado sin bloqueo (para decidir el papel de quien llama antes de bloquear). */
  referencia(contratacionId: string, tx?: ContextoTransaccion): Promise<ResumenDeContratacion | null>;
  /** `FOR UPDATE` de la contratación. */
  bloquear(contratacionId: string, tx: ContextoTransaccion): Promise<ResumenDeContratacion | null>;
  /** `CONFIRMADA → CIERRE_SOLICITADO`, solo el prestador autor y con la versión esperada. Bloquea la contratación. */
  solicitarCierre(contratacionId: string, actorCuentaId: string, versionEsperada: number, tx: ContextoTransaccion): Promise<ResumenDeContratacion>;
  /** `CIERRE_SOLICITADO → FINALIZADA`, solo el cliente y con la versión esperada. La contratación ya debe estar bloqueada por el llamador. */
  finalizar(contratacionId: string, actorCuentaId: string, versionEsperada: number, tx: ContextoTransaccion): Promise<ResumenDeContratacion>;
  /** Fecha en que la contratación pasó al estado indicado, tomada del historial. `null` si nunca pasó. */
  fechaDeTransicion(contratacionId: string, hacia: 'CIERRE_SOLICITADO' | 'FINALIZADA', tx?: ContextoTransaccion): Promise<Date | null>;
  /** Contrataciones en `CIERRE_SOLICITADO`, de la más antigua a la más reciente, hasta `limite` (consulta indexada para 011 y 012). */
  cierresSolicitados(limite: number, tx?: ContextoTransaccion): Promise<readonly CierreSolicitado[]>;
}

/**
 * 006: operación pública estrecha y de solo lectura para los avisos que requieren respuesta antes de un vencimiento. Devuelve, por contratación, la fecha límite de las que están
 * `EN_CONFIRMACION`, son del prestador indicado y tienen el plazo abierto. Las demás no aparecen: ninguna fecha llega a quien no es el prestador de esa contratación.
 */
export interface PlazosDeContrataciones {
  plazosAbiertosParaPrestador(cuentaId: string, contratacionIds?: readonly string[], limite?: number): Promise<ReadonlyMap<string, Date>>;
}
