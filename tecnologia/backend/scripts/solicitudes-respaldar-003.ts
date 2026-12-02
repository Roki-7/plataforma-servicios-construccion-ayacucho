import { isAbsolute, relative, resolve } from 'node:path';
import { S3Client } from '@aws-sdk/client-s3';
import { clavesDeRespaldo003, ErrorRespaldoSolicitudes, respaldarSolicitudes } from '../src/modulos/solicitudes/infraestructura/respaldo/respaldo-solicitudes.js';
import { SolicitudesS3 } from '../src/modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { OrigenPostgresDocker003 } from './respaldo-003.js';
import { tecnologia } from './entorno.js';
import { exigirBase003, leerConfiguracion003 } from './entorno-003.js';

/**
 * `solicitudes:respaldar:003`: respaldo coherente de la 003 (R-22). Pausa brevemente las escrituras de archivos y la limpieza (bloqueo SHARE) mientras abre la instantánea.
 * Uso: solicitudes-respaldar-003.ts --confirmo ayacucho_003_validacion
 * Requiere RESPALDO_CLAVE (32 bytes en base64, fuera de Git) y RESPALDO_DIRECTORIO (ruta absoluta fuera del repositorio). Solo imprime conteos: nunca claves ni rutas de objetos.
 */
try {
  const env = await leerConfiguracion003();
  const url = exigirBase003(env['DATABASE_URL']); const base = url.pathname.slice(1);
  const indice = process.argv.indexOf('--confirmo');
  if (indice < 0 || process.argv[indice + 1] !== base) throw new ErrorRespaldoSolicitudes('CONFIRMACION_REQUERIDA', 'Confirme el nombre exacto de la base de origen con --confirmo.');
  const directorio = process.env['RESPALDO_DIRECTORIO'] ?? '';
  if (!isAbsolute(directorio) || !relative(resolve(tecnologia, '..'), resolve(directorio)).startsWith('..')) throw new ErrorRespaldoSolicitudes('DIRECTORIO_NO_VALIDO', 'RESPALDO_DIRECTORIO debe ser una ruta absoluta fuera del repositorio.');
  const claves = clavesDeRespaldo003(process.env['RESPALDO_CLAVE']);
  const cliente = new S3Client({ endpoint: env['S3_ENDPOINT']!, region: env['S3_REGION']!, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: env['S3_ACCESS_KEY_ID']!, secretAccessKey: env['S3_SECRET_ACCESS_KEY']! } });
  try {
    const m = await respaldarSolicitudes({ origen: new OrigenPostgresDocker003(url.href, 'ayacucho-003-validacion-postgres-1'), almacen: new SolicitudesS3(cliente, env['S3_BUCKET']!), claves, directorio,
      origenLogico: { baseLogica: base, bucket: env['S3_BUCKET']!, prefijo: 'solicitudes/', espacioRedis: env['REDIS_NAMESPACE'] ?? '' }, aplicacion: 'solicitudes-cotizaciones-003' });
    process.stdout.write(`Respaldo ${m.estado}: ${m.backupId}\nArchivos vigentes: ${m.conteos.archivosVigentes}, objetos copiados: ${m.conteos.objetosCopiados}, PREPARANDO inconclusos: ${m.conteos.preparandoInconclusos}, purgas pendientes: ${m.conteos.purgasPendientes}\n`);
  } finally { cliente.destroy(); }
} catch (error) {
  process.stderr.write(`${error instanceof ErrorRespaldoSolicitudes ? `${error.codigo}: ${error.message}` : 'No se pudo completar el respaldo de la 003.'}\n`);
  process.exitCode = 1;
}
