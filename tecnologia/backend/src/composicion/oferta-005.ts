import type { Provider, Type } from '@nestjs/common';
import type { RegistroPersistencia002 } from './persistencia.js';
import { registroSeguimiento005, type OpcionesSeguimiento005 } from './seguimiento-005.js';

export interface OpcionesOferta005 {
  /** Seguimiento (005). Sin esta opción, la composición no registra las operaciones de la 005. */
  readonly seguimiento?: OpcionesSeguimiento005;
}

/**
 * Registro explícito de las seis operaciones de la 005. Con las 65 de la composición de la 004 forman las 71 de la aplicación compuesta. Las migraciones de la 005
 * (`1796000000008` a `1796000000011`) ya forman parte de `persistenciaOferta003`: se aplican con el mismo `db:migrate:003` y no necesitan un registro propio.
 */
export function registroOferta005(opciones: OpcionesOferta005 = {}): {
  readonly controladores: readonly Type[]; readonly proveedores: readonly Provider[]; readonly persistencia: readonly RegistroPersistencia002[]; readonly operaciones: readonly string[];
} {
  const partes = opciones.seguimiento ? [registroSeguimiento005(opciones.seguimiento)] : [];
  return { controladores: partes.flatMap(p => p.controladores), proveedores: partes.flatMap(p => p.proveedores), persistencia: [], operaciones: partes.flatMap(p => p.operaciones) };
}
