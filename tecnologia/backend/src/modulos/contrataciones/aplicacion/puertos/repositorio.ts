import type { ContextoTransaccion } from '../../../../compartido/aplicacion/transaccion.js';
import type { Contratacion } from '../../dominio/contratacion.js';
import type { ActorDeTransicion, EstadoContratacion, RolContratacion } from '../../dominio/estados.js';

/** Instantánea inmutable de los términos de la cotización aceptada (versión 1 del acuerdo). */
export interface TerminosGuardados {
  readonly contratacionId: string;
  readonly cotizacionVersion: number;
  readonly versionTrabajoSolicitud: number;
  readonly alcance: string;
  readonly exclusiones?: string | undefined;
  readonly materiales?: string | undefined;
  readonly manoDeObra?: string | undefined;
  readonly precioCentimos: number;
  readonly formaCalculo?: string | undefined;
  readonly plazoDias: number;
  readonly vigenteHasta: Date;
  readonly condicionesPago: string;
  readonly aceptadosEn: Date;
}
export interface TransicionGuardada {
  readonly desde: EstadoContratacion | null;
  readonly hacia: EstadoContratacion;
  readonly causa: string | null;
  readonly actor: ActorDeTransicion;
  readonly creadaEn: Date;
}
export interface NuevaTransicion {
  readonly contratacionId: string;
  readonly desde: EstadoContratacion | null;
  readonly hacia: EstadoContratacion;
  readonly causa: string | null;
  readonly actorRol: ActorDeTransicion;
  readonly actorCuentaId: string | null;
}
/** Contratación con su precio acordado, para listas y vistas. */
export interface ContratacionConPrecio { readonly contratacion: Contratacion; readonly precioCentimos: number }
export interface PaginaDeContrataciones { readonly elementos: readonly ContratacionConPrecio[]; readonly total: number }
export interface PaginaDeTransiciones { readonly elementos: readonly TransicionGuardada[]; readonly total: number }
export interface ConsultaDeContrataciones {
  readonly cuentaId: string;
  readonly rol?: RolContratacion | undefined;
  readonly estado?: EstadoContratacion | undefined;
  readonly pagina: number;
  readonly tamano: number;
}

/** Persistencia de Contrataciones. Solo tablas propias; nunca consulta tablas de otro módulo. Con `tx` participa en la unidad de trabajo del llamador. */
export interface RepositorioContrataciones {
  /** Identidad inmutable de la contratación, sin bloqueo (el orden de bloqueos exige conocer su solicitud y su cotización antes de bloquearlas). */
  referencia(id: string, tx?: ContextoTransaccion): Promise<Contratacion | null>;
  /** `FOR UPDATE` de la contratación. */
  bloquear(id: string, tx: ContextoTransaccion): Promise<Contratacion | null>;
  /** Contratación activa (en confirmación, confirmada o con cierre solicitado) de la solicitud, sin bloqueo. */
  activaDeSolicitud(solicitudId: string, tx: ContextoTransaccion): Promise<Contratacion | null>;
  /** Contratación `EN_CONFIRMACION` de la solicitud, sin bloqueo. */
  pendienteDeSolicitud(solicitudId: string, tx: ContextoTransaccion): Promise<Contratacion | null>;
  /** Inserta la contratación, su instantánea de términos y la transición de creación. La violación del índice de activa se traduce en la capa de composición. */
  insertar(tx: ContextoTransaccion, contratacion: Contratacion, terminos: Omit<TerminosGuardados, 'contratacionId'>, transicion: NuevaTransicion): Promise<void>;
  /** Escribe la transición ya calculada por el dominio. Exige que la versión guardada sea la anterior: devuelve `false` si otra operación la cambió. */
  guardarTransicion(tx: ContextoTransaccion, despues: Contratacion, versionAnterior: number, transicion: NuevaTransicion): Promise<boolean>;
  terminos(contratacionId: string, tx?: ContextoTransaccion): Promise<TerminosGuardados | null>;
  /** Una sola sentencia: la página y el total salen de la misma lectura. */
  listar(consulta: ConsultaDeContrataciones): Promise<PaginaDeContrataciones>;
  transiciones(contratacionId: string, pagina: number, tamano: number): Promise<PaginaDeTransiciones>;
  /** Fecha de la transición hacia el estado indicado (005), tomada del historial inmutable. `null` si nunca ocurrió. */
  fechaDeTransicion(contratacionId: string, hacia: 'CIERRE_SOLICITADO' | 'FINALIZADA', tx?: ContextoTransaccion): Promise<Date | null>;
  /** Contrataciones en `CIERRE_SOLICITADO` con la fecha de su solicitud de cierre, de la más antigua a la más reciente (FR-511). Una sola consulta indexada. */
  cierresSolicitados(limite: number, tx?: ContextoTransaccion): Promise<readonly { readonly contratacionId: string; readonly solicitudId: string; readonly cierreSolicitadoEn: Date }[]>;
  /** Identificadores de las selecciones vencidas a `ahora`, de la más antigua a la más reciente, hasta `limite`. Sin bloqueo. */
  vencidas(ahora: Date, limite: number): Promise<readonly string[]>;
}
