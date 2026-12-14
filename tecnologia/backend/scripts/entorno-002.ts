import { readFile, realpath } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { parse } from 'dotenv';
import { local } from './entorno.js';

export const local002 = resolve(local, '002');
export const proyecto002 = 'ayacucho-002-validacion';
export const base002 = 'ayacucho_002_validacion';
export const usuario002 = 'ayacucho_validacion_002';
export const origen002 = 'https://localhost:8444';
/**
 * Puerto de PostgreSQL de la validación 002: 54330 por omisión. Solo para pruebas locales, `PUERTO_POSTGRES_002` admite un puerto alterno de loopback (p. ej.,
 * si Windows reserva 54330). Mismas reglas que `puertoPostgres002` de tecnologia/frontend/scripts/independencia-002.mjs.
 */
export const puertoPostgres002Predeterminado = 54330;
const puertosAjenos002 = [54329, 54331, 54341, 63799, 63800, 63851, 3900, 3910, 3911, 3930, 3000, 3002, 5173, 5175, 1025, 1026, 8025, 8026, 8443, 8444];
export function puertoPostgres002(valor = process.env['PUERTO_POSTGRES_002']): number {
  if (valor === undefined || valor === '') return puertoPostgres002Predeterminado;
  const n = /^[1-9]\d{3,4}$/.test(valor) ? Number(valor) : Number.NaN;
  if (!(n >= 1024 && n <= 65535) || puertosAjenos002.includes(n)) throw new Error('PUERTO_POSTGRES_002 debe ser un puerto entre 1024 y 65535 distinto de los de 001, 002, 003 y del ensayo de restauración.');
  return n;
}
export const puertos002 = { api: 3002, web: 5175, postgres: puertoPostgres002(), redis: 63800, smtp: 1026, correo: 8026, objetos: 3910 } as const;
export const recursos002 = {
  VALIDATION_MODE: 'true', VALIDATION_PROJECT: proyecto002,
  PORT: String(puertos002.api), PUBLIC_ORIGIN: origen002, PUBLIC_URL: origen002,
  REDIS_URL: `redis://127.0.0.1:${puertos002.redis}`, REDIS_NAMESPACE: 'ayacucho:002:validacion',
  S3_ENDPOINT: `http://127.0.0.1:${puertos002.objetos}`, S3_REGION: 'garage', S3_BUCKET: 'portafolio-002-validacion',
  SMTP_HOST: '127.0.0.1', SMTP_PORT: String(puertos002.smtp), SMTP_SECURE: 'false',
  CATALOGO_MANIFIESTO: resolve(local002, 'catalogo/manifest.json').replaceAll('\\', '/'),
} as const;

export function exigirBase002(valor: string | undefined, base = base002): URL {
  const url = URL.canParse(valor ?? '') ? new URL(valor ?? '') : undefined;
  if (!url || !['postgresql:', 'postgres:'].includes(url.protocol) || url.hostname !== '127.0.0.1' ||
      url.port !== String(puertos002.postgres) || url.pathname !== `/${base}` || url.username !== usuario002 ||
      !url.password || url.search || url.hash) throw new Error('Se requiere la base PostgreSQL local dedicada de la 002.');
  return url;
}

export async function leerConfiguracion002(): Promise<NodeJS.ProcessEnv> {
  if (process.env['NODE_ENV'] === 'production') throw new Error('Validación 002 no está disponible en producción.');
  const archivo = await realpath(resolve(local002, 'backend.env'));
  if (relative(await realpath(local), archivo) !== relative(local, resolve(local002, 'backend.env'))) {
    throw new Error('La configuración debe estar dentro del directorio dedicado de la 002.');
  }
  const env: NodeJS.ProcessEnv = { ...parse(await readFile(archivo)), ...process.env };
  // Puerto alterno (solo pruebas locales): la cadena de loopback del archivo, que usa 54330, se dirige al puerto efectivo; exigirBase002 lo valida después.
  if (puertos002.postgres !== puertoPostgres002Predeterminado && URL.canParse(env['DATABASE_URL'] ?? '')) {
    const url = new URL(env['DATABASE_URL']!);
    if (url.hostname === '127.0.0.1' && url.port === String(puertoPostgres002Predeterminado)) { url.port = String(puertos002.postgres); env['DATABASE_URL'] = url.href; }
  }
  if (env['NODE_ENV'] !== 'validation' && env['NODE_ENV'] !== 'test') throw new Error('Se requiere el modo de validación 002.');
  exigirBase002(env['DATABASE_URL']);
  for (const [clave, valor] of Object.entries(recursos002)) {
    if (env[clave] !== valor) throw new Error(`La configuración de ${clave} debe usar el recurso dedicado de la 002.`);
  }
  return env;
}
