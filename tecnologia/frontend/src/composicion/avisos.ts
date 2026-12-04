import { crearApiAvisos } from '../features/notificaciones/infraestructura/api-avisos.js';
import { crearEstadoDeAvisos } from '../features/notificaciones/aplicacion/estado-avisos.js';
import { sesion } from './usuarios-acceso.js';

export const avisosWeb = crearApiAvisos(() => sesion.token(), () => sesion.invalidar());
/** Resumen compartido por la campana y la bandeja. Se inicia al haber sesión y se borra al cerrarla. */
export const estadoDeAvisos = crearEstadoDeAvisos(avisosWeb);
