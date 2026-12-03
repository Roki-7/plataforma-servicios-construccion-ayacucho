import { crearApiSeguimiento } from '../features/seguimiento/infraestructura/api-seguimiento.js';
import { sesion } from './usuarios-acceso.js';

export const seguimientoWeb = crearApiSeguimiento(() => sesion.token(), () => sesion.invalidar());
