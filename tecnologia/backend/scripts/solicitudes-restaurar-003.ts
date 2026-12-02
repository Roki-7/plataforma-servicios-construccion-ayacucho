import { isAbsolute, relative, resolve } from 'node:path';
import { S3Client } from '@aws-sdk/client-s3';
import { clavesDeRespaldo003, ErrorRespaldoSolicitudes } from '../src/modulos/solicitudes/infraestructura/respaldo/respaldo-solicitudes.js';
import { restaurarSolicitudes, validarDestino003 } from '../src/modulos/solicitudes/infraestructura/respaldo/restauracion-solicitudes.js';
import { SolicitudesS3 } from '../src/modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { DestinoPostgresDocker003, migracionesEsperadas003 } from './respaldo-003.js';
import { tecnologia } from './entorno.js';
import { exigirBase003, leerConfiguracion003 } from './entorno-003.js';

/**
 * `solicitudes:restaurar:003`: restauración en DESTINOS NUEVOS (nunca sobrescribe) con la puerta de restauración CERRADA hasta validar todo.
 * Uso: solicitudes-restaurar-003.ts --backup-id <uuid> --base-destino ayacucho_003_restauracion_<sufijo> --prefijo-destino pruebas/<uuid>/solicitudes/ --confirmo ayacucho_003_restauracion_<sufijo>
 * Requiere RESPALDO_CLAVE y RESPALDO_DIRECTORIO. Un bucket nuevo se indica con S3_BUCKET_DESTINO y el prefijo solicitudes/.
 *
 * OPERACIÓN: la puerta protege el ARRANQUE de nuevas instancias sobre la base restaurada; NO detiene una API que ya esté en funcionamiento. Antes de dirigir el tráfico a la base
 * restaurada, detenga o aísle todas las réplicas antiguas y la limpieza periódica, y arranque las nuevas solo después de que esta restauración termine con la puerta ABIERTA.
 */
const arg = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
try {
  const env = await leerConfiguracion003();
  const origen = exigirBase003(env['DATABASE_URL']);
  const backupId = arg('--backup-id') ?? ''; const baseDestino = arg('--base-destino') ?? ''; const prefijo = arg('--prefijo-destino') ?? 'solicitudes/';
  if (!/^[0-9a-f-]{36}$/.test(backupId)) throw new ErrorRespaldoSolicitudes('ARGUMENTO_NO_VALIDO', 'Indique --backup-id.');
  const destino = new URL(origen.href); destino.pathname = `/${baseDestino}`;
  const bucket = process.env['S3_BUCKET_DESTINO'] ?? env['S3_BUCKET']!;
  validarDestino003({ urlBase: destino.href, urlOrigen: origen.href, bucket, prefijo, bucketOrigen: env['S3_BUCKET']!, prefijoOrigen: 'solicitudes/', confirmo: arg('--confirmo') ?? '' });
  const directorio = process.env['RESPALDO_DIRECTORIO'] ?? '';
  if (!isAbsolute(directorio) || !relative(resolve(tecnologia, '..'), resolve(directorio)).startsWith('..')) throw new ErrorRespaldoSolicitudes('DIRECTORIO_NO_VALIDO', 'RESPALDO_DIRECTORIO debe ser una ruta absoluta fuera del repositorio.');
  const mayor = await DestinoPostgresDocker003.mayorDe(origen.href);
  const cliente = new S3Client({ endpoint: env['S3_ENDPOINT']!, region: env['S3_REGION']!, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: env['S3_ACCESS_KEY_ID']!, secretAccessKey: env['S3_SECRET_ACCESS_KEY']! } });
  try {
    const r = await restaurarSolicitudes({ directorio, backupId, claves: clavesDeRespaldo003(process.env['RESPALDO_CLAVE']), destinoPostgres: new DestinoPostgresDocker003(destino.href, 'ayacucho-003-validacion-postgres-1', mayor),
      almacenDestino: new SolicitudesS3(cliente, bucket, prefijo), prefijoDestino: prefijo, postgresMayorOrigen: mayor, migracionesEsperadas: migracionesEsperadas003() });
    process.stdout.write(`Restauración completada: ${r.backupId}\nObjetos: ${r.objetosRestaurados}, PREPARANDO descartados: ${r.preparandoDescartados}, preparaciones descartadas: ${r.preparacionesDescartadas}, purgas conservadas: ${r.purgasConservadas}, en cuarentena: ${r.objetosEnCuarentena}\nEspacio Redis nuevo: ${r.espacioRedis}\nEl arranque impone ese espacio Redis a todas las réplicas.\nLa puerta quedó ABIERTA.\n`);
  } finally { cliente.destroy(); }
} catch (error) {
  process.stderr.write(`${error instanceof ErrorRespaldoSolicitudes ? `${error.codigo}: ${error.message}` : 'No se pudo completar la restauración. La puerta de restauración permanece CERRADA.'}\n`);
  process.exitCode = 1;
}
