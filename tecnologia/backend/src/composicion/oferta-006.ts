import type { Provider, Type } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { TransporteCorreo } from '../modulos/notificaciones/aplicacion/puertos/correo-seguridad.js';
import type { WorkerAvisosNegocio } from '../modulos/notificaciones/infraestructura/worker-avisos-negocio.js';
import { registroAvisos006, type OpcionesAvisos006 } from './avisos-006.js';

export interface OpcionesOferta006 {
  /** Bandeja y entrega de avisos (006). Sin esta opción, la composición no registra las operaciones de la 006. */
  readonly avisos?: OpcionesAvisos006;
}

/**
 * Registro explícito de las tres operaciones de la 006. Con las 71 de la composición de la 005 forman las 74 de la aplicación compuesta. La migración de la 006
 * (`1796000000012`) ya forma parte de `persistenciaOferta003`: se aplica con el mismo `db:migrate:003` y no necesita un registro propio.
 */
export function registroOferta006(opciones: OpcionesOferta006 = {}, urlPublica = ''): {
  readonly controladores: readonly Type[]; readonly proveedores: readonly Provider[]; readonly persistencia: readonly never[]; readonly operaciones: readonly string[];
  readonly crearProceso?: (c: { db: DataSource; transporte: TransporteCorreo }) => { iniciar(): void; detener(): Promise<void>; readonly worker: WorkerAvisosNegocio };
} {
  const parte = opciones.avisos ? registroAvisos006(opciones.avisos, urlPublica) : undefined;
  return { controladores: parte?.controladores ?? [], proveedores: parte?.proveedores ?? [], persistencia: [], operaciones: parte?.operaciones ?? [], ...(parte ? { crearProceso: parte.crearProceso } : {}) };
}
