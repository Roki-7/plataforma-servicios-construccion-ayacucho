import { crearAplicacion } from './app.module.js';
import type { Configuracion } from './configuracion.js';
import { registroOferta002, type OpcionesOferta002 } from './oferta-002.js';
import { registroOferta003, type OpcionesOferta003 } from './oferta-003.js';
import { registroOferta004, type OpcionesOferta004 } from './oferta-004.js';
import { registroOferta005, type OpcionesOferta005 } from './oferta-005.js';
import { registroOferta006, type OpcionesOferta006 } from './oferta-006.js';

type OpcionesAplicacion006 = OpcionesOferta002 & OpcionesOferta003 & OpcionesOferta004 & OpcionesOferta005 & OpcionesOferta006 & { readonly worker?: boolean; readonly registrar?: (linea: string) => void };

/**
 * Aplicación compuesta definitiva de la 006: las 17 operaciones de la 001, las 23 de la 002, las 18 de la 003, las 7 de la 004, las 6 de la 005 y las 3 de la 006 en un solo Nest,
 * **74 en total**. No modifica `crearAplicacionCompleta005`, que sigue arrancando las 71 operaciones.
 */
export function crearAplicacionCompleta006(config: Configuracion, opciones: OpcionesAplicacion006) {
  const registro002 = registroOferta002(opciones);
  const registro003 = registroOferta003(opciones);
  const registro004 = registroOferta004(opciones);
  const registro005 = registroOferta005({ seguimiento: opciones.seguimiento ?? {} });
  const ahora = opciones.avisos?.ahora ?? opciones.contrataciones?.ahora;
  const registro006 = registroOferta006({ avisos: { ...(opciones.avisos ?? {}), ...(ahora ? { ahora } : {}) } }, config.urlPublica);
  return crearAplicacion(config, { ...(opciones.worker === undefined ? {} : { worker: opciones.worker }), ...(opciones.registrar ? { registrar: opciones.registrar } : {}),
    oferta002: { ...registro002, modo: 'completa' }, oferta003: { ...registro003, modo: 'completa' }, oferta004: { ...registro004, modo: 'completa' }, oferta005: { ...registro005, modo: 'completa' },
    oferta006: { ...registro006, modo: 'completa' } });
}
