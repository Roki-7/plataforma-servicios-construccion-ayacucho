import { crearAplicacion } from './app.module.js';
import type { Configuracion } from './configuracion.js';
import { registroOferta002, type OpcionesOferta002 } from './oferta-002.js';
import { registroOferta003, type OpcionesOferta003 } from './oferta-003.js';
import { registroOferta004, type OpcionesOferta004 } from './oferta-004.js';

type OpcionesAplicacion004 = OpcionesOferta002 & OpcionesOferta003 & OpcionesOferta004 & { readonly worker?: boolean; readonly registrar?: (linea: string) => void };

/**
 * Aplicación compuesta definitiva de la 004: las 17 operaciones de la 001, las 23 de la 002, las 18 de la 003 y las 7 de la 004 en un solo Nest, **65 en total**, con
 * unidad de trabajo, idempotencia e identidad compartidas. No modifica `crearAplicacionCompleta003`, que sigue arrancando las 58 operaciones.
 */
export function crearAplicacionCompleta004(config: Configuracion, opciones: OpcionesAplicacion004) {
  const registro002 = registroOferta002(opciones);
  const registro003 = registroOferta003(opciones);
  const registro004 = registroOferta004(opciones);
  return crearAplicacion(config, { ...(opciones.worker === undefined ? {} : { worker: opciones.worker }), ...(opciones.registrar ? { registrar: opciones.registrar } : {}),
    oferta002: { ...registro002, modo: 'completa' }, oferta003: { ...registro003, modo: 'completa' }, oferta004: { ...registro004, modo: 'completa' } });
}
