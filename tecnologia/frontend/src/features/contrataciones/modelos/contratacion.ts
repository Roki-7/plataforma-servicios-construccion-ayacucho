import type { Pagina } from '../../solicitudes-cotizaciones/modelos/contratos.js';

// Tipos de `specs/004-contratacion/contracts/openapi.json`. Reflejan el contrato sin añadir campos: nunca hay cuentas, correos ni teléfonos.

export type EstadoContratacion = 'EN_CONFIRMACION' | 'CONFIRMADA' | 'RECHAZADA' | 'VENCIDA' | 'CANCELADA' | 'CIERRE_SOLICITADO' | 'FINALIZADA';
export type CausaDeCancelacion = 'SELECCION_RETIRADA' | 'SOLICITUD_EDITADA' | 'SOLICITUD_CERRADA';
export type RolEnContratacion = 'CLIENTE' | 'PRESTADOR';
export type AccionDeContratacion = 'CONFIRMAR' | 'RECHAZAR' | 'RETIRAR';
export type ActorDeTransicion = RolEnContratacion | 'SISTEMA';

export interface Contratacion {
  contratacionId: string;
  solicitudId: string;
  cotizacionId: string;
  estado: EstadoContratacion;
  /** Solo en una contratación `CANCELADA`. */
  causa?: CausaDeCancelacion | null;
  /** Papel de quien consulta en esta contratación. */
  rol: RolEnContratacion;
  prestadorId: string;
  /** Solo para el cliente. */
  prestadorNombrePublico?: string;
  precioCentimos: number;
  /** Instante en UTC (ISO 8601): hasta cuándo puede responder el prestador. */
  fechaLimite: string;
  /** Versión de control: se envía al confirmar, rechazar o retirar. */
  version: number;
  /** Lo que el estado, el papel y la hora permiten hacer ahora. */
  acciones: AccionDeContratacion[];
  creadaEn: string;
  actualizadaEn: string;
}

/** Instantánea inmutable de lo que el cliente revisó y eligió. */
export interface TerminosAceptados {
  cotizacionId: string;
  versionCotizacion: number;
  versionTrabajoSolicitud: number;
  alcance: string;
  exclusiones?: string;
  materiales?: string;
  manoDeObra?: string;
  precioCentimos: number;
  moneda: 'PEN';
  formaCalculo?: string;
  plazoDias: number;
  condicionesPago: string;
  vigenteHasta: string;
  aceptadosEn: string;
}

export interface ContratacionDetalle extends Contratacion { terminos: TerminosAceptados }

export interface Transicion {
  desde: EstadoContratacion | null;
  hacia: EstadoContratacion;
  causa: CausaDeCancelacion | null;
  actor: ActorDeTransicion;
  creadaEn: string;
}

export interface FiltroDeContrataciones { rol?: RolEnContratacion; estado?: EstadoContratacion; pagina?: number; tamano?: number }

export interface ApiContrataciones {
  /** `versionCotizacion` es la versión de control de la cotización que el cliente revisó. */
  elegir(cotizacionId: string, versionCotizacion: number, clave: string): Promise<Contratacion>;
  confirmar(contratacionId: string, version: number, clave: string): Promise<Contratacion>;
  rechazar(contratacionId: string, version: number, clave: string): Promise<Contratacion>;
  retirar(contratacionId: string, version: number, clave: string): Promise<Contratacion>;
  listar(filtro?: FiltroDeContrataciones): Promise<Pagina<Contratacion>>;
  obtener(contratacionId: string): Promise<ContratacionDetalle>;
  historial(contratacionId: string, pagina: number): Promise<Pagina<Transicion>>;
}
