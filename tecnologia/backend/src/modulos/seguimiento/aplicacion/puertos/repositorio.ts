import type { ContextoTransaccion } from '../../../../compartido/aplicacion/transaccion.js';
import type { ConteoDeObservaciones } from '../../dominio/acciones.js';
import type { Observacion } from '../../dominio/observacion.js';

export interface NuevaObservacion { readonly id: string; readonly contratacionId: string; readonly autorCuentaId: string; readonly texto: string; readonly creadaEn: Date }
export interface PaginaDeObservaciones { readonly elementos: readonly Observacion[]; readonly total: number }
export interface ConteoPorContratacion extends ConteoDeObservaciones { readonly contratacionId: string }

/** Persistencia de Seguimiento. Solo la tabla propia; nunca consulta tablas de otro módulo. Con `tx` participa en la unidad de trabajo del llamador. */
export interface RepositorioObservaciones {
  /** Inserta con el siguiente número consecutivo de la contratación (que el llamador mantiene bloqueada) y devuelve la observación creada. */
  insertar(tx: ContextoTransaccion, nueva: NuevaObservacion): Promise<Observacion>;
  /** `FOR UPDATE` de la observación. */
  bloquear(id: string, tx: ContextoTransaccion): Promise<Observacion | null>;
  /** `FOR UPDATE` de todas las observaciones no resueltas de la contratación, por número. Con ellas bloqueadas, los conteos son definitivos. */
  bloquearPendientes(contratacionId: string, tx: ContextoTransaccion): Promise<readonly Observacion[]>;
  /** Escribe el estado ya calculado por el dominio. Exige la versión anterior: `false` si otra operación la cambió. */
  guardar(tx: ContextoTransaccion, despues: Observacion, versionAnterior: number): Promise<boolean>;
  /**
   * Resuelve por conformidad todas las `ATENDIDA` de la contratación en una sola sentencia (FR-510, D2): estado `RESUELTA`, resolución `CONFORMIDAD`, autor y fecha. No toca
   * el texto, la respuesta ni sus fechas. Devuelve cuántas resolvió.
   */
  resolverAtendidasPorConformidad(tx: ContextoTransaccion, contratacionId: string, clienteCuentaId: string, ahora: Date): Promise<number>;
  conteo(contratacionId: string, tx?: ContextoTransaccion): Promise<ConteoDeObservaciones>;
  /** Conteos de varias contrataciones en una sola consulta. */
  conteos(contratacionIds: readonly string[], tx?: ContextoTransaccion): Promise<ReadonlyMap<string, ConteoDeObservaciones>>;
  /** Una sola sentencia: la página y el total salen de la misma lectura. Orden por número. */
  listar(contratacionId: string, pagina: number, tamano: number, tx?: ContextoTransaccion): Promise<PaginaDeObservaciones>;
}
