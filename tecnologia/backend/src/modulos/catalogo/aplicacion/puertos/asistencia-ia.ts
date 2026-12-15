import type { ContextoTransaccion } from '../../../../compartido/aplicacion/transaccion.js';
import type { PaginaPublica } from '../busqueda-publica.js';
import type { FiltrosOferta, PaginaDto, PrestadorResumenDto, ServicioPublicoDto } from './consultas-publicas.js';

export type FiltroAsistido007 = 'categoria' | 'especialidad';
/** Descriptor sin autoridad que propone el intérprete: tipo de criterio, nombre sugerido y padre opcional. Nunca contiene identificadores. */
export interface Descriptor007 {
  readonly filtro: FiltroAsistido007;
  readonly nombre: string;
  readonly padre?: string;
}
/** Alternativa resuelta por WasiMaki contra el catálogo vigente. Los nombres son los oficiales del catálogo. */
export interface Alternativa007 {
  readonly filtro: FiltroAsistido007;
  readonly clasificacionId: string;
  readonly nombre: string;
  readonly categoriaPadreId: string | null;
  readonly nombrePadre: string | null;
}
export type Propuesta007 =
  | { readonly estado: 'PROPUESTA'; readonly alternativas: readonly Alternativa007[] }
  | { readonly estado: 'ACLARACION_NECESARIA' | 'SIN_CLASIFICACION'; readonly mensaje: string };
export type ComprobacionPrivacidad007 = (texto: string) => 'apta' | 'detectado' | 'dudoso';

/**
 * Candidata del vocabulario cerrado (decisión I-4, opción A): nombre oficial vigente y nombre oficial del padre, si existe. Nunca lleva identificadores:
 * la salida del intérprete se valida contra el vocabulario enviado y se resuelve después contra los identificadores oficiales del catálogo vigente.
 */
export interface CandidataVocabulario007 {
  readonly nombre: string;
  readonly padre: string | null;
}
export interface ControlInterpretacion007 {
  readonly plazoMs: number;
  readonly signal: AbortSignal;
  /** Lista cerrada de clasificaciones que el intérprete puede proponer. Ausente solo en composiciones sin catálogo. */
  readonly vocabulario?: readonly CandidataVocabulario007[];
}
/**
 * Puerto de salida del intérprete. Recibe solo el texto elegible, el plazo restante y el vocabulario cerrado. Devuelve una salida no confiable que la
 * aplicación valida con el contrato estricto de `interpretar-busqueda`. Gemini y los simuladores son implementaciones intercambiables.
 */
export interface InterpreteNecesidad007 {
  /**
   * Cota local de tokens de la solicitud completa (texto, instrucciones, esquema y vocabulario indicado). No hace llamadas. Un intérprete que exige
   * vocabulario devuelve un valor fuera del límite si no lo recibe.
   */
  cotaEntrada(texto: string, vocabulario?: readonly CandidataVocabulario007[]): number;
  interpretar(texto: string, control: ControlInterpretacion007): Promise<unknown>;
}
export type ResultadoIntento007 =
  | { readonly tipo: 'propuesta'; readonly propuesta: Propuesta007 }
  | { readonly tipo: 'invalida' | 'indisponible' };
export type DecisionAdmision007 =
  | { readonly tipo: 'reservada'; readonly id: string }
  | { readonly tipo: 'replay'; readonly resultado: ResultadoIntento007 }
  /** `reintentarEnMs` solo cuando la ventana temporal permite calcular la espera (cuota por minuto o diaria). */
  | { readonly tipo: 'limite'; readonly reintentarEnMs?: number }
  | { readonly tipo: 'conflicto' | 'en_curso' | 'vencida' | 'presupuesto' | 'indisponible' };
/**
 * Señal técnica del intento para el circuito compartido (D-704). `exito`: el proveedor entregó una salida conforme, aunque pida aclaración. `fallo`: error,
 * plazo agotado o salida inválida. `saturacion`: HTTP 429 del proveedor con la espera indicada en milisegundos, si es válida.
 */
export type SenalCircuito007 = 'exito' | 'fallo' | { readonly saturacion: number | null };
/** El adaptador del proveedor la lanza ante un HTTP 429. `esperaMs` es la espera indicada por el proveedor o `null` si falta o no es válida. */
export class SaturacionProveedor007 extends Error {
  constructor(readonly esperaMs: number | null) {
    super('Proveedor de interpretación saturado.');
    this.name = 'SaturacionProveedor007';
  }
}
/** Puerto operativo de consumo, idempotencia, despacho y circuito. La cuenta procede siempre del servidor. */
export interface AdmisionAsistencia007 {
  admitir(cuenta: string, clave: string, descripcion: string): Promise<DecisionAdmision007>;
  despachar<T>(id: string, iniciar: () => Promise<T>): Promise<{ enviado: false } | { enviado: true; resultado: Promise<T> }>;
  finalizar(id: string, resultado: ResultadoIntento007, senal: SenalCircuito007): Promise<void>;
  /** Cierra sin envío una reserva aún no despachada (plazo agotado antes del envío) y la reembolsa. La clave queda consumida. */
  abandonar(id: string): Promise<void>;
}

/**
 * Desenlace de una solicitud de interpretación para las métricas operativas (T034). Valores cerrados: nunca contienen texto, cuenta, sesión, clave ni huellas.
 */
export type ResultadoMetrica007 =
  | 'propuesta' | 'aclaracion' | 'sin_clasificacion' | 'salida_invalida' | 'indisponible' | 'saturacion' | 'repeticion'
  | 'bloqueo_entrada' | 'bloqueo_privacidad' | 'bloqueo_tokens' | 'bloqueo_limite' | 'bloqueo_presupuesto' | 'bloqueo_pausa' | 'clave_en_uso';
export interface EventoMetrica007 {
  readonly resultado: ResultadoMetrica007;
  /** Si hubo envío al proveedor en esta solicitud (un intento que cuenta en el consumo). */
  readonly enviado: boolean;
  readonly duracionMs: number;
}
/** Puerto de métricas seguras. Solo recibe valores cerrados y numéricos; la identidad queda restringida al control duradero de cuotas. */
export interface MetricasAsistencia007 {
  registrar(evento: EventoMetrica007): void;
}

/** Clasificación efectivamente activa (propia y de su padre) con el nombre oficial del padre si existe. */
export interface ClasificacionVigente007 {
  readonly id: string;
  readonly nombre: string;
  readonly categoriaPadreId: string | null;
  readonly nombrePadre: string | null;
}
/** Lectura del catálogo vigente para resolver descriptores. Solo lectura y sin datos de cuentas. */
export interface CatalogoVigente007 {
  vigentes(): Promise<readonly ClasificacionVigente007[]>;
}
/** Resolución de descriptores y revalidación de alternativas ya emitidas. */
export interface ResolverClasificaciones007 {
  resolver(descriptores: readonly Descriptor007[]): Promise<readonly Alternativa007[]>;
  /** Alternativas con nombres oficiales vigentes, o `null` si alguna dejó de estar activa. */
  revalidar(alternativas: readonly Alternativa007[]): Promise<readonly Alternativa007[] | null>;
}

/** Búsqueda oficial de la 002 dentro de la transacción del llamador (mismos predicados y representación). */
export interface ConsultasConfirmadas007 {
  buscarServicios(filtros: FiltrosOferta, tx: ContextoTransaccion): Promise<PaginaDto<ServicioPublicoDto>>;
  buscarPrestadores(filtros: FiltrosOferta, tx: ContextoTransaccion): Promise<PaginaDto<PrestadorResumenDto>>;
}
export type Resultados007 =
  | { readonly tipo: 'servicios'; readonly resultados: PaginaPublica<ServicioPublicoDto> }
  | { readonly tipo: 'prestadores'; readonly resultados: PaginaPublica<PrestadorResumenDto> };

/** Nivel vigente bajo el bloqueo de revisión de oferta. Una referencia ausente o inactiva devuelve null. */
export interface ClasificacionConfirmada007 {
  nivelActivo(tx: ContextoTransaccion, id: string): Promise<1 | 2 | null>;
}
