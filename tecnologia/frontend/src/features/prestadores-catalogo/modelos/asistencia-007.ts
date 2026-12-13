import type { Distrito, PaginaPublica, PrestadorResumen, ServicioPublico, TipoResultado } from './contratos.js';

/**
 * Representaciones de la asistencia de búsqueda (007), tomadas de `specs/007-asistente-ia/contracts/openapi.json`.
 * Los nombres e identificadores provienen del catálogo de WasiMaki, nunca del proveedor externo.
 */
export type FiltroAsistido = 'categoria' | 'especialidad';

export interface Alternativa007 {
  readonly filtro: FiltroAsistido;
  readonly clasificacionId: string;
  readonly nombre: string;
  readonly categoriaPadreId: string | null;
  readonly nombrePadre: string | null;
}

export type Interpretacion007 =
  | { readonly estado: 'PROPUESTA'; readonly alternativas: readonly Alternativa007[] }
  | { readonly estado: 'ACLARACION_NECESARIA' | 'SIN_CLASIFICACION'; readonly mensaje: string };

export interface Confirmacion007 {
  readonly tipo: TipoResultado;
  readonly criterio: { readonly filtro: FiltroAsistido; readonly clasificacionId: string };
  readonly distrito?: Distrito;
  readonly disponibilidad?: boolean;
  readonly pagina: number;
  readonly tamano: number;
}

export type Resultados007 =
  | { readonly tipo: 'servicios'; readonly resultados: PaginaPublica<ServicioPublico> }
  | { readonly tipo: 'prestadores'; readonly resultados: PaginaPublica<PrestadorResumen> };

export const maximoDescripcion007 = 500;
