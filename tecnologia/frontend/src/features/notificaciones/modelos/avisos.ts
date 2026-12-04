// Tipos de `specs/006-notificaciones/contracts/openapi.json`. Reflejan el contrato sin añadir campos: ningún aviso trae cuentas, correos, teléfonos ni datos de la contraparte.

export type TipoAviso = 'SOLICITUD_DIRIGIDA_PUBLICADA' | 'SOLICITUD_CAMBIADA' | 'SOLICITUD_CERRADA' | 'SELECCION_RECIBIDA' | 'CONTRATACION_CONFIRMADA' | 'SELECCION_RECHAZADA'
  | 'SELECCION_VENCIDA' | 'SELECCION_RETIRADA' | 'COTIZACION_NO_SELECCIONADA' | 'CIERRE_SOLICITADO' | 'CONTRATACION_FINALIZADA' | 'OBSERVACION_REGISTRADA' | 'OBSERVACION_ATENDIDA';
export type FamiliaDeAviso = 'SOLICITUD' | 'CONTRATACION' | 'SEGUIMIENTO';
export type FiltroDeAvisos = 'TODOS' | 'NO_LEIDOS';

export interface Aviso {
  avisoId: string;
  tipo: TipoAviso;
  familia: FamiliaDeAviso;
  titulo: string;
  mensaje: string;
  creadoEn: string;
  leido: boolean;
  leidoEn: string | null;
  /** Ruta relativa de WasiMaki: la pantalla de destino valida la participación. */
  enlace: string;
  /** Solo en `SELECCION_RECIBIDA` del prestador, mientras el plazo de confirmación sigue abierto. */
  requiereRespuesta: { venceEn: string } | null;
}
export interface ListaDeAvisos { avisos: Aviso[]; siguienteCursor: string | null }
export interface ResumenDeAvisos { noLeidos: number; requierenRespuesta: Aviso[] }

export interface ApiAvisos {
  listar(consulta: { filtro: FiltroDeAvisos; cursor?: string; limite?: number }): Promise<ListaDeAvisos>;
  resumir(): Promise<ResumenDeAvisos>;
  /** `clave` es el `Idempotency-Key` de la intención; marcar como leído es idempotente. */
  marcarLeido(avisoId: string, clave: string): Promise<Aviso>;
}
