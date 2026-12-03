import type { EstadoContratacion, RolEnContratacion } from '../../contrataciones/modelos/contratacion.js';

// Tipos de `specs/005-finalizacion-conformidad/contracts/openapi.json`. Reflejan el contrato sin añadir campos: nunca hay cuentas, correos ni teléfonos.

export type EstadoObservacion = 'ABIERTA' | 'ATENDIDA' | 'RESUELTA';
/** `CONFORMIDAD`: la resolvió automáticamente la conformidad del cliente, sin borrar su historial. */
export type ResolucionObservacion = 'CLIENTE' | 'CONFORMIDAD';
export type AccionDeSeguimiento = 'SOLICITAR_CIERRE' | 'REGISTRAR_OBSERVACION' | 'ATENDER_OBSERVACION' | 'RESOLVER_OBSERVACION' | 'DAR_CONFORMIDAD';

export interface Observacion {
  observacionId: string;
  numero: number;
  texto: string;
  estado: EstadoObservacion;
  respuesta: string | null;
  respondidaEn: string | null;
  resolucion: ResolucionObservacion | null;
  resueltaEn: string | null;
  /** Versión de control: se envía al atender o resolver. */
  version: number;
  creadaEn: string;
}

export interface ResumenDeSeguimiento {
  abiertas: number; atendidas: number; resueltas: number; total: number;
  cierreSolicitadoEn: string | null; finalizadaEn: string | null;
}

export interface Seguimiento {
  contratacionId: string;
  estado: EstadoContratacion;
  /** Versión de control de la contratación: se envía al solicitar el cierre y al dar la conformidad. */
  version: number;
  rol: RolEnContratacion;
  /** Lo que el estado, el papel y las observaciones permiten hacer ahora. */
  acciones: AccionDeSeguimiento[];
  resumen: ResumenDeSeguimiento;
  total: number; pagina: number; tamano: number;
  elementos: Observacion[];
}

export interface EstadoDeContratacionResultante { contratacionId: string; estado: EstadoContratacion; version: number; actualizadaEn: string }

export interface ApiSeguimiento {
  solicitarCierre(contratacionId: string, version: number, clave: string): Promise<EstadoDeContratacionResultante>;
  darConformidad(contratacionId: string, version: number, clave: string): Promise<EstadoDeContratacionResultante>;
  observar(contratacionId: string, texto: string, clave: string): Promise<Observacion>;
  atender(contratacionId: string, observacionId: string, version: number, texto: string, clave: string): Promise<Observacion>;
  resolver(contratacionId: string, observacionId: string, version: number, clave: string): Promise<Observacion>;
  consultar(contratacionId: string, pagina?: number, tamano?: number): Promise<Seguimiento>;
}
