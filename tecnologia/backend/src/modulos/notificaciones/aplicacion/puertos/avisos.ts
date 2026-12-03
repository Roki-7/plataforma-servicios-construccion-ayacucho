import type { TipoAvisoNegocio } from '../../api-publica.js';

export interface FilaDeAviso {
  readonly id: string; readonly tipo: TipoAvisoNegocio; readonly solicitudId: string; readonly contratacionId: string | null;
  readonly creadoEn: Date; readonly creadoEnMicros: string; readonly leidoEn: Date | null;
}
export interface PaginaDeFilas { readonly filas: readonly FilaDeAviso[]; readonly hayMas: boolean }

/** Acceso a los avisos de UNA cuenta. Toda consulta filtra por la cuenta autenticada; no hay forma de pedir los de otra. */
export interface RepositorioAvisos {
  listar(cuentaId: string, p: { filtro: 'TODOS' | 'NO_LEIDOS'; limite: number; despuesDe?: { creadoEnMicros: string; id: string } }): Promise<PaginaDeFilas>;
  contarNoLeidos(cuentaId: string, tope: number): Promise<number>;
  /** Los avisos de selección más recientes de la cuenta (candidatos a «requiere respuesta»); el plazo abierto lo decide quien los consulta. */
  prioritarios(cuentaId: string, limite: number): Promise<readonly FilaDeAviso[]>;
  /** Marca como leído con la fecha original si ya lo estaba. `null` si el aviso no existe o no es de la cuenta. */
  marcarLeido(cuentaId: string, avisoId: string, ahora: Date, tx: import('../../../../compartido/aplicacion/transaccion.js').ContextoTransaccion): Promise<FilaDeAviso | null>;
}
