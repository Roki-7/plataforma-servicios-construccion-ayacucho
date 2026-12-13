import { crearAplicacion } from './app.module.js';
import type { Configuracion } from './configuracion.js';
import type { ConfiguracionAsistencia007 } from './configuracion-asistencia-007.js';
import { registroOferta002, type OpcionesOferta002 } from './oferta-002.js';
import { registroOferta003, type OpcionesOferta003 } from './oferta-003.js';
import { registroOferta004, type OpcionesOferta004 } from './oferta-004.js';
import { registroOferta005, type OpcionesOferta005 } from './oferta-005.js';
import { registroOferta006, type OpcionesOferta006 } from './oferta-006.js';
import { registroOferta007 } from './oferta-007.js';

type OpcionesAplicacion007 = OpcionesOferta002 & OpcionesOferta003 & OpcionesOferta004 & OpcionesOferta005 & OpcionesOferta006
  & { readonly asistencia: ConfiguracionAsistencia007; readonly worker?: boolean; readonly registrar?: (linea: string) => void };

/**
 * Aplicación compuesta `oferta-007`: las 74 operaciones de la 006 más las 2 de la búsqueda asistida, **76 en total**. No modifica `crearAplicacionCompleta006`,
 * que sigue arrancando las 74 operaciones. Las huellas de idempotencia usan la clave HMAC del servidor con separación de dominio propia de la 007.
 */
export function crearAplicacionCompleta007(config: Configuracion, opciones: OpcionesAplicacion007) {
  const llave = config.hmac.get(config.hmacId);
  if (!llave) throw new Error('La composición 007 requiere la clave HMAC activa del servidor.');
  const ahora = opciones.avisos?.ahora ?? opciones.contrataciones?.ahora;
  return crearAplicacion(config, { ...(opciones.worker === undefined ? {} : { worker: opciones.worker }), ...(opciones.registrar ? { registrar: opciones.registrar } : {}),
    oferta002: { ...registroOferta002(opciones), modo: 'completa' }, oferta003: { ...registroOferta003(opciones), modo: 'completa' },
    oferta004: { ...registroOferta004(opciones), modo: 'completa' }, oferta005: { ...registroOferta005({ seguimiento: opciones.seguimiento ?? {} }), modo: 'completa' },
    oferta006: { ...registroOferta006({ avisos: { ...(opciones.avisos ?? {}), ...(ahora ? { ahora } : {}) } }, config.urlPublica), modo: 'completa' },
    oferta007: { ...registroOferta007(opciones.asistencia, llave, opciones.registrar), modo: 'completa' } });
}
