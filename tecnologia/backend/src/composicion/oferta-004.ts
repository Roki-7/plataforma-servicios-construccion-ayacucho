import type { Provider, Type } from '@nestjs/common';
import type { RegistroPersistencia002 } from './persistencia.js';
import { registroContrataciones004, type OpcionesContrataciones004 } from './contrataciones-004.js';

export interface OpcionesOferta004 {
  /** Contrataciones (004). Sin esta opción, la composición no registra las operaciones de la 004. */
  readonly contrataciones?: OpcionesContrataciones004;
}

/**
 * Registro explícito de las siete operaciones de la 004. Con las 58 de la composición de la 003 forman las 65 de la aplicación compuesta. Las migraciones de la 004
 * (`1796000000004` a `1796000000007`) ya forman parte de `persistenciaOferta003`: se aplican con el mismo `db:migrate:003` y no necesitan un registro propio.
 */
export function registroOferta004(opciones: OpcionesOferta004 = {}): {
  readonly controladores: readonly Type[]; readonly proveedores: readonly Provider[]; readonly persistencia: readonly RegistroPersistencia002[]; readonly operaciones: readonly string[];
} {
  const partes = opciones.contrataciones ? [registroContrataciones004(opciones.contrataciones)] : [];
  return { controladores: partes.flatMap(p => p.controladores), proveedores: partes.flatMap(p => p.proveedores), persistencia: [], operaciones: partes.flatMap(p => p.operaciones) };
}
