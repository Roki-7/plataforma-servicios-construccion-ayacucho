import 'reflect-metadata';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { S3Client } from '@aws-sdk/client-s3';
import { cargarConfiguracion } from './configuracion.js';
import { cargarConfiguracion002 } from './configuracion-002.js';
import { crearAplicacion } from './app.module.js';
import { entornoTrasRestauracion } from './puerta-restauracion-002.js';
import { entornoTrasRestauracion003 } from './puerta-restauracion-003.js';
import { crearAplicacionCompleta002 } from './aplicacion-002.js';
import { crearAplicacionCompleta003 } from './aplicacion-003.js';
import { crearAplicacionCompleta004 } from './aplicacion-004.js';
import { crearAplicacionCompleta005 } from './aplicacion-005.js';
import { crearAplicacionCompleta006 } from './aplicacion-006.js';
import { crearAplicacionCompleta007 } from './aplicacion-007.js';
import { configurarAsistenciaDesdeEntorno007 } from './asistencia-gemini-privada-007.js';
import type { ConfiguracionAsistencia007 } from './configuracion-asistencia-007.js';
import { iniciarRetencion007 } from './oferta-007.js';
import { CONTRATACIONES_004 } from './contrataciones-004.js';
import { leerLimiteDeAbiertas005 } from './seguimiento-005.js';
import { iniciarVencimientoPeriodico004, leerIntervaloDeVencimiento004, leerPlazoDeConfirmacion004 } from './vencimiento-004.js';
import { cargarConfiguracion003 } from './configuracion-003.js';
import { iniciarLimpiezaPeriodica003 } from './solicitudes-003.js';
import { leerConfiguracionDeLimpieza, limpiezaPorOmision } from '../modulos/solicitudes/infraestructura/archivos/limpieza-solicitudes.js';
import { SolicitudesS3 } from '../modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { ClienteRedis002 } from '../modulos/catalogo/infraestructura/cache/cliente-redis.js';
import { PortafolioS3 } from '../modulos/prestadores/infraestructura/archivos/portafolio-s3.js';

export type Composicion = 'base' | 'oferta-002' | 'oferta-003' | 'oferta-004' | 'oferta-005' | 'oferta-006' | 'oferta-007';

/**
 * Composición que arranca el punto de entrada. Por omisión es la base de Usuarios y acceso (17 operaciones), igual que antes de la 002. La composición completa
 * (40 operaciones) solo se activa de forma explícita con COMPOSICION=oferta-002. Cualquier otro valor se rechaza: no hay una composición implícita.
 * La 007 (76 operaciones) solo arranca con COMPOSICION=oferta-007 explícito; las composiciones 001–006 y el valor por omisión no cambian.
 */
export function composicionSolicitada(env: NodeJS.ProcessEnv): Composicion {
  const valor = env['COMPOSICION'];
  if (valor === undefined || valor === '' || valor === 'base') return 'base';
  if (valor === 'oferta-002') return 'oferta-002';
  if (valor === 'oferta-003') return 'oferta-003';
  if (valor === 'oferta-004') return 'oferta-004';
  if (valor === 'oferta-005') return 'oferta-005';
  if (valor === 'oferta-006') return 'oferta-006';
  if (valor === 'oferta-007') return 'oferta-007';
  throw new Error('COMPOSICION no es válida: use base, oferta-002, oferta-003, oferta-004, oferta-005, oferta-006 u oferta-007.');
}

/** Composición base: solo Usuarios y acceso (17 operaciones). Con COMPOSICION=oferta-002 arranca la composición completa de la 002. */
export async function iniciar(): Promise<{ readonly cerrar: () => Promise<void> }> {
  const composicion = composicionSolicitada(process.env);
  if (composicion === 'oferta-002') return iniciarOferta002(process.env);
  if (composicion === 'oferta-003') return iniciarOferta003(process.env);
  if (composicion === 'oferta-004') return iniciarOferta004(process.env);
  if (composicion === 'oferta-005') return iniciarOferta005(process.env);
  if (composicion === 'oferta-006') return iniciarOferta006(process.env);
  if (composicion === 'oferta-007') return iniciarOferta007(process.env);
  const config = cargarConfiguracion();
  const { app } = await crearAplicacion(config);
  await app.listen(config.puerto, config.validacion ? '127.0.0.1' : '0.0.0.0');
  process.stdout.write('Backend iniciado con Usuarios y acceso (US1–US7).\n');
  return { cerrar: () => app.close() };
}

/**
 * Composición completa de la 002 (40 operaciones) con el almacenamiento y la caché dedicados. Las migraciones se aplican antes con `db:migrate:002`.
 * El origen, las cookies de sesión y los controles de seguridad son los mismos de la base: la composición solo añade las operaciones de la 002. En validación
 * escucha solo en 127.0.0.1 (detrás del proxy TLS del entorno). Una base de restauración no arranca si su puerta no está ABIERTA.
 */
export async function iniciarOferta002(entorno: NodeJS.ProcessEnv = process.env): Promise<{ readonly cerrar: () => Promise<void> }> {
  const config = cargarConfiguracion002(entorno);
  // Una base restaurada solo arranca si la restauración se completó, y con el espacio Redis nuevo que esta fijó.
  const env = await entornoTrasRestauracion(config.databaseUrl, entorno);
  const cliente = new S3Client({ endpoint: config.s3.endpoint, region: config.s3.region, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey } });
  const redis = new ClienteRedis002(env);
  const cache = { almacen: redis, entorno: config.validacion ? 'validacion' : 'produccion' };
  try {
    const { app } = await crearAplicacionCompleta002(config, { prestadores: { almacen: new PortafolioS3(cliente, config.s3.bucket) }, busqueda: { cache }, categorias: { cache } });
    app.getHttpServer().once('close', () => { cliente.destroy(); redis.cerrar(); });
    await app.listen(config.puerto, config.validacion ? '127.0.0.1' : '0.0.0.0');
    process.stdout.write('Backend iniciado con Usuarios y acceso, Prestadores, Catálogo y Administración (40 operaciones).\n');
    return { cerrar: () => app.close() };
  } catch (error) { cliente.destroy(); redis.cerrar(); throw error; }
}

/**
 * Composición completa de la 003 (T088): las 17 operaciones de la 001, las 23 de la 002 y las 18 de la 003, **58 en total**. El ensamblador exige los controladores de las cuatro historias y
 * aborta el arranque si el router no coincide exactamente con la unión de los tres contratos. Las migraciones se aplican antes con `db:migrate:003`. Una base de restauración solo arranca con
 * su puerta ABIERTA y con el espacio Redis nuevo. Arranca además el proceso periódico de limpieza física de archivos de solicitudes.
 */
export async function iniciarOferta003(entorno: NodeJS.ProcessEnv = process.env): Promise<{ readonly cerrar: () => Promise<void> }> {
  const inicial = cargarConfiguracion003(entorno);
  // Una base restaurada solo arranca si la restauración de la 003 se completó (puerta ABIERTA) y con el espacio Redis nuevo que esa restauración fijó.
  const env = await entornoTrasRestauracion003(inicial.databaseUrl, entorno);
  const config = cargarConfiguracion003(env);
  const limpieza = leerConfiguracionDeLimpieza(env);
  const cliente = new S3Client({ endpoint: config.s3.endpoint, region: config.s3.region, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey } });
  // El adaptador de Catálogo reserva el prefijo 002. La instancia de validación sigue siendo la Redis dedicada de 003.
  const espacio = env['REDIS_NAMESPACE'];
  const redis = new ClienteRedis002({
    ...env,
    REDIS_NAMESPACE: espacio?.replace(/^ayacucho:003:/, 'ayacucho:002:003:'),
  });
  const cache = { almacen: redis, entorno: config.validacion ? 'validacion' : 'produccion' };
  let detenerLimpieza: (() => Promise<void>) | undefined;
  try {
    const almacen = new SolicitudesS3(cliente, config.s3.bucket);
    const { app, db } = await crearAplicacionCompleta003(config, { prestadores: { almacen: new PortafolioS3(cliente, config.s3.bucket) }, busqueda: { cache }, categorias: { cache }, solicitudes: { almacen } });
    detenerLimpieza = iniciarLimpiezaPeriodica003(db, almacen, limpieza.intervaloSegundos, { ...limpiezaPorOmision, umbralSegundos: limpieza.umbralSegundos },
      conteos => process.stdout.write(`Limpieza periódica 003: ${JSON.stringify(conteos)}\n`));
    app.getHttpServer().once('close', () => { void detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); });
    await app.listen(config.puerto, config.validacion ? '127.0.0.1' : '0.0.0.0');
    process.stdout.write('Backend iniciado con Usuarios y acceso, Prestadores, Catálogo, Administración, Solicitudes y Cotizaciones (58 operaciones).\n');
    return { cerrar: () => app.close() };
  } catch (error) { await detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); throw error; }
}
export const iniciarValidacion003 = iniciarOferta003;

/**
 * Composición completa de la 004: las 58 operaciones de la 003 más las 7 de Contrataciones, **65 en total**, con el proceso periódico de vencimiento de selecciones
 * dentro del mismo monolito (`CONTRATACION_VENCIMIENTO_SEGUNDOS`, `CONTRATACION_PLAZO_CONFIRMACION_HORAS`). Usa las mismas migraciones (`db:migrate:003`) y la misma puerta de restauración.
 */
export async function iniciarOferta004(entorno: NodeJS.ProcessEnv = process.env): Promise<{ readonly cerrar: () => Promise<void> }> {
  const inicial = cargarConfiguracion003(entorno);
  const env = await entornoTrasRestauracion003(inicial.databaseUrl, entorno);
  const config = cargarConfiguracion003(env);
  const limpieza = leerConfiguracionDeLimpieza(env);
  const intervalo = leerIntervaloDeVencimiento004(env);
  const plazoHoras = leerPlazoDeConfirmacion004(env);
  const cliente = new S3Client({ endpoint: config.s3.endpoint, region: config.s3.region, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey } });
  const espacio = env['REDIS_NAMESPACE'];
  const redis = new ClienteRedis002({ ...env, REDIS_NAMESPACE: espacio?.replace(/^ayacucho:003:/, 'ayacucho:002:003:') });
  const cache = { almacen: redis, entorno: config.validacion ? 'validacion' : 'produccion' };
  let detenerLimpieza: (() => Promise<void>) | undefined;
  let detenerVencimiento: (() => Promise<void>) | undefined;
  try {
    const almacen = new SolicitudesS3(cliente, config.s3.bucket);
    const { app, db } = await crearAplicacionCompleta004(config, { prestadores: { almacen: new PortafolioS3(cliente, config.s3.bucket) }, busqueda: { cache }, categorias: { cache },
      solicitudes: { almacen }, contrataciones: { plazoHoras } });
    detenerLimpieza = iniciarLimpiezaPeriodica003(db, almacen, limpieza.intervaloSegundos, { ...limpiezaPorOmision, umbralSegundos: limpieza.umbralSegundos },
      conteos => process.stdout.write(`Limpieza periódica 003: ${JSON.stringify(conteos)}\n`));
    detenerVencimiento = iniciarVencimientoPeriodico004(app.get(CONTRATACIONES_004), intervalo, conteos => process.stdout.write(`Vencimiento periódico 004: ${JSON.stringify(conteos)}\n`));
    app.getHttpServer().once('close', () => { void detenerVencimiento?.(); void detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); });
    await app.listen(config.puerto, config.validacion ? '127.0.0.1' : '0.0.0.0');
    process.stdout.write('Backend iniciado con Usuarios y acceso, Prestadores, Catálogo, Administración, Solicitudes, Cotizaciones y Contrataciones (65 operaciones).\n');
    return { cerrar: () => app.close() };
  } catch (error) { await detenerVencimiento?.(); await detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); throw error; }
}
export const iniciarValidacion004 = iniciarOferta004;

/**
 * Composición completa de la 005: las 65 operaciones de la 004 más las 6 de Seguimiento, **71 en total**, con el mismo proceso periódico de vencimiento de selecciones de la 004
 * (`CONTRATACION_VENCIMIENTO_SEGUNDOS`, `CONTRATACION_PLAZO_CONFIRMACION_HORAS`) y el límite configurable de observaciones abiertas (`SEGUIMIENTO_LIMITE_ABIERTAS`). La 005 no añade procesos
 * periódicos. Usa las mismas migraciones (`db:migrate:003`) y la misma puerta de restauración.
 */
export async function iniciarOferta005(entorno: NodeJS.ProcessEnv = process.env): Promise<{ readonly cerrar: () => Promise<void> }> {
  const inicial = cargarConfiguracion003(entorno);
  const env = await entornoTrasRestauracion003(inicial.databaseUrl, entorno);
  const config = cargarConfiguracion003(env);
  const limpieza = leerConfiguracionDeLimpieza(env);
  const intervalo = leerIntervaloDeVencimiento004(env);
  const plazoHoras = leerPlazoDeConfirmacion004(env);
  const limiteDeAbiertas = leerLimiteDeAbiertas005(env);
  const cliente = new S3Client({ endpoint: config.s3.endpoint, region: config.s3.region, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey } });
  const espacio = env['REDIS_NAMESPACE'];
  const redis = new ClienteRedis002({ ...env, REDIS_NAMESPACE: espacio?.replace(/^ayacucho:003:/, 'ayacucho:002:003:') });
  const cache = { almacen: redis, entorno: config.validacion ? 'validacion' : 'produccion' };
  let detenerLimpieza: (() => Promise<void>) | undefined;
  let detenerVencimiento: (() => Promise<void>) | undefined;
  try {
    const almacen = new SolicitudesS3(cliente, config.s3.bucket);
    const { app, db } = await crearAplicacionCompleta005(config, { prestadores: { almacen: new PortafolioS3(cliente, config.s3.bucket) }, busqueda: { cache }, categorias: { cache },
      solicitudes: { almacen }, contrataciones: { plazoHoras }, seguimiento: { limiteDeAbiertas } });
    detenerLimpieza = iniciarLimpiezaPeriodica003(db, almacen, limpieza.intervaloSegundos, { ...limpiezaPorOmision, umbralSegundos: limpieza.umbralSegundos },
      conteos => process.stdout.write(`Limpieza periódica 003: ${JSON.stringify(conteos)}\n`));
    detenerVencimiento = iniciarVencimientoPeriodico004(app.get(CONTRATACIONES_004), intervalo, conteos => process.stdout.write(`Vencimiento periódico 004: ${JSON.stringify(conteos)}\n`));
    app.getHttpServer().once('close', () => { void detenerVencimiento?.(); void detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); });
    await app.listen(config.puerto, config.validacion ? '127.0.0.1' : '0.0.0.0');
    process.stdout.write('Backend iniciado con Usuarios y acceso, Prestadores, Catálogo, Administración, Solicitudes, Cotizaciones y Contrataciones y Seguimiento (71 operaciones).\n');
    return { cerrar: () => app.close() };
  } catch (error) { await detenerVencimiento?.(); await detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); throw error; }
}
export const iniciarValidacion005 = iniciarOferta005;

/**
 * Composición completa de la 006: las 71 operaciones de la 005 más las 3 de la bandeja de avisos, **74 en total**, con el mismo proceso periódico de vencimiento de selecciones de la 004
 * (`CONTRATACION_VENCIMIENTO_SEGUNDOS`, `CONTRATACION_PLAZO_CONFIRMACION_HORAS`) y el límite configurable de observaciones abiertas (`SEGUIMIENTO_LIMITE_ABIERTAS`). La 006 añade el proceso de entrega de avisos
 * por correo, que arranca con la aplicación (no es un proceso aparte). Usa las mismas migraciones (`db:migrate:003`) y la misma puerta de restauración.
 */
export async function iniciarOferta006(entorno: NodeJS.ProcessEnv = process.env): Promise<{ readonly cerrar: () => Promise<void> }> {
  const inicial = cargarConfiguracion003(entorno);
  const env = await entornoTrasRestauracion003(inicial.databaseUrl, entorno);
  const config = cargarConfiguracion003(env);
  const limpieza = leerConfiguracionDeLimpieza(env);
  const intervalo = leerIntervaloDeVencimiento004(env);
  const plazoHoras = leerPlazoDeConfirmacion004(env);
  const limiteDeAbiertas = leerLimiteDeAbiertas005(env);
  const cliente = new S3Client({ endpoint: config.s3.endpoint, region: config.s3.region, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey } });
  const espacio = env['REDIS_NAMESPACE'];
  const redis = new ClienteRedis002({ ...env, REDIS_NAMESPACE: espacio?.replace(/^ayacucho:003:/, 'ayacucho:002:003:') });
  const cache = { almacen: redis, entorno: config.validacion ? 'validacion' : 'produccion' };
  let detenerLimpieza: (() => Promise<void>) | undefined;
  let detenerVencimiento: (() => Promise<void>) | undefined;
  try {
    const almacen = new SolicitudesS3(cliente, config.s3.bucket);
    const { app, db } = await crearAplicacionCompleta006(config, { prestadores: { almacen: new PortafolioS3(cliente, config.s3.bucket) }, busqueda: { cache }, categorias: { cache },
      solicitudes: { almacen }, contrataciones: { plazoHoras }, seguimiento: { limiteDeAbiertas } });
    detenerLimpieza = iniciarLimpiezaPeriodica003(db, almacen, limpieza.intervaloSegundos, { ...limpiezaPorOmision, umbralSegundos: limpieza.umbralSegundos },
      conteos => process.stdout.write(`Limpieza periódica 003: ${JSON.stringify(conteos)}\n`));
    detenerVencimiento = iniciarVencimientoPeriodico004(app.get(CONTRATACIONES_004), intervalo, conteos => process.stdout.write(`Vencimiento periódico 004: ${JSON.stringify(conteos)}\n`));
    app.getHttpServer().once('close', () => { void detenerVencimiento?.(); void detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); });
    await app.listen(config.puerto, config.validacion ? '127.0.0.1' : '0.0.0.0');
    process.stdout.write('Backend iniciado con Usuarios y acceso, Prestadores, Catálogo, Administración, Solicitudes, Cotizaciones y Contrataciones y Seguimiento y Notificaciones (74 operaciones).\n');
    return { cerrar: () => app.close() };
  } catch (error) { await detenerVencimiento?.(); await detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); throw error; }
}
export const iniciarValidacion006 = iniciarOferta006;

/**
 * Composición optativa de la 007: las 74 operaciones de la 006 más las 2 de la búsqueda asistida, **76 en total**, con los mismos procesos periódicos de la 006.
 * La asistencia se configura con `ASISTENCIA_IA_MODO` (ausente o `deshabilitada`, valor seguro): con ella deshabilitada la interpretación responde 503 y la búsqueda
 * manual y la confirmación siguen disponibles. El modo `simulada` solo se admite con un simulador inyectado por la validación; el adaptador real no es seleccionable.
 * Se selecciona solo con `COMPOSICION=oferta-007` explícito; las composiciones 001–006 no cambian. La migración aditiva se aplica aparte (`aplicarMigracion007`).
 * El modo `gemini` sigue rechazado por `configurarAsistencia007` hasta cumplir los requisitos de integración. La única conexión real es la demostración
 * privada `gemini-demo-privada` (`asistencia-gemini-privada-007.ts`): explícita, con cuentas permitidas, tope de intentos y clave por entorno.
 */
export async function iniciarOferta007(entorno: NodeJS.ProcessEnv = process.env, asistencia?: ConfiguracionAsistencia007): Promise<{ readonly cerrar: () => Promise<void> }> {
  const configuracionAsistencia = asistencia ?? configurarAsistenciaDesdeEntorno007(entorno);
  const inicial = cargarConfiguracion003(entorno);
  const env = await entornoTrasRestauracion003(inicial.databaseUrl, entorno);
  const config = cargarConfiguracion003(env);
  const limpieza = leerConfiguracionDeLimpieza(env);
  const intervalo = leerIntervaloDeVencimiento004(env);
  const plazoHoras = leerPlazoDeConfirmacion004(env);
  const limiteDeAbiertas = leerLimiteDeAbiertas005(env);
  const cliente = new S3Client({ endpoint: config.s3.endpoint, region: config.s3.region, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey } });
  const espacio = env['REDIS_NAMESPACE'];
  const redis = new ClienteRedis002({ ...env, REDIS_NAMESPACE: espacio?.replace(/^ayacucho:003:/, 'ayacucho:002:003:') });
  const cache = { almacen: redis, entorno: config.validacion ? 'validacion' : 'produccion' };
  let detenerLimpieza: (() => Promise<void>) | undefined;
  let detenerVencimiento: (() => Promise<void>) | undefined;
  let detenerRetencion: (() => Promise<void>) | undefined;
  try {
    const almacen = new SolicitudesS3(cliente, config.s3.bucket);
    const { app, db } = await crearAplicacionCompleta007(config, { prestadores: { almacen: new PortafolioS3(cliente, config.s3.bucket) }, busqueda: { cache }, categorias: { cache },
      solicitudes: { almacen }, contrataciones: { plazoHoras }, seguimiento: { limiteDeAbiertas }, asistencia: configuracionAsistencia });
    detenerLimpieza = iniciarLimpiezaPeriodica003(db, almacen, limpieza.intervaloSegundos, { ...limpiezaPorOmision, umbralSegundos: limpieza.umbralSegundos },
      conteos => process.stdout.write(`Limpieza periódica 003: ${JSON.stringify(conteos)}
`));
    detenerVencimiento = iniciarVencimientoPeriodico004(app.get(CONTRATACIONES_004), intervalo, conteos => process.stdout.write(`Vencimiento periódico 004: ${JSON.stringify(conteos)}
`));
    // Retención de los datos de la asistencia (T054, D4).
    detenerRetencion = iniciarRetencion007(db);
    app.getHttpServer().once('close', () => { void detenerRetencion?.(); void detenerVencimiento?.(); void detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); });
    await app.listen(config.puerto, config.validacion ? '127.0.0.1' : '0.0.0.0');
    process.stdout.write(`Backend iniciado con la composición optativa de la 007 (76 operaciones, asistencia ${configuracionAsistencia.modo}).
`);
    return { cerrar: () => app.close() };
  } catch (error) { await detenerRetencion?.(); await detenerVencimiento?.(); await detenerLimpieza?.(); cliente.destroy(); redis.cerrar(); throw error; }
}

/** Nombre anterior de la composición completa en validación. Se conserva para `start:validation:002` y las pruebas. */
export const iniciarValidacion002 = iniciarOferta002;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  iniciar().catch(() => { process.stderr.write('No fue posible iniciar el backend. Revise la configuración requerida.\n'); process.exitCode = 1; });
}
