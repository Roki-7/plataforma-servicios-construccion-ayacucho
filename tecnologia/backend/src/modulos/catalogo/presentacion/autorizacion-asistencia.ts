import { ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import type { UsuariosAcceso } from '../../usuarios-acceso/api-publica.js';

export async function autorizarAsistencia(usuarios: Pick<UsuariosAcceso, 'exigir'>, authorization: string | undefined) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization ?? '')?.[1];
  if (!token) throw new ErrorAplicacion(401, 'NO_AUTENTICADO', 'Debe autenticarse.');
  const identidad = await usuarios.exigir(token, { perfilRequerido: 'cliente' });
  return { token, identidad };
}
