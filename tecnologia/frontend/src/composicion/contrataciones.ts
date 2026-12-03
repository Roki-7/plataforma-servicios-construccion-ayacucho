import { crearApiContrataciones } from '../features/contrataciones/infraestructura/api-contrataciones.js';
import { sesion } from './usuarios-acceso.js';

export const contratacionesWeb = crearApiContrataciones(() => sesion.token(), () => sesion.invalidar());
