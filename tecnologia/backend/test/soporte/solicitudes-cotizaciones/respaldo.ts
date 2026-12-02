import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from 'pg';
import { OrigenPostgresDocker003 } from '../../../scripts/respaldo-003.js';
import { clavesDeRespaldo003, respaldarSolicitudes, type ManifiestoSolicitudes } from '../../../src/modulos/solicitudes/infraestructura/respaldo/respaldo-solicitudes.js';
import { cuerpoEstimada, cuerpoPublicable, imagen, montarUs1, type EntornoUs1 } from './entorno-http.js';

// Soporte de las pruebas de respaldo y restauración de la 003 (T096): un origen ficticio con datos de todas las tablas, objetos reales en Garage, un PREPARANDO inconcluso y
// una purga pendiente, y utilidades para consultar el estado. Todo ocurre en la base y el prefijo descartables de la suite.
export const CONTENEDOR_POSTGRES_003 = 'ayacucho-003-validacion-postgres-1';

export interface Origen003 {
  readonly e: EntornoUs1; readonly directorio: string; readonly claves: ReturnType<typeof clavesDeRespaldo003>; readonly claveBase64: string;
  readonly solicitudPublicada: string; readonly archivosConfirmados: string[]; readonly archivoPreparado: string; readonly preparandoId: string;
  readonly tokens: { readonly dueno: string; readonly beto: string; readonly ajeno: string; readonly ana: string };
  respaldar(opciones?: { intervencion?: (etapa: 'tras-instantanea' | 'tras-volcado' | 'tras-copia') => Promise<void> | void; esperaMaximaMs?: number }): Promise<ManifiestoSolicitudes>;
  cerrar(): Promise<void>;
}

export async function montarOrigen003(): Promise<Origen003> {
  const e = await montarUs1();
  const directorio = await mkdtemp(join(tmpdir(), 'respaldo-003-'));
  const claveBase64 = randomBytes(32).toString('base64');
  const d = e.datos;
  const [dueno, beto, ajeno, ana] = await Promise.all([e.token(d.clientes.clienteUno), e.token(d.prestadores.beto), e.token(d.clientes.clienteDos), e.token(d.prestadores.ana)]) as [string, string, string, string];
  // Solicitud publicada con dos fotografías confirmadas, una cotización con aclaración y una edición (versión 2 y aviso).
  const c = (await e.crear(dueno, cuerpoPublicable(e, { categoriaId: d.categorias.A })).expect(201)).body;
  const a1 = (await e.cargar(dueno, c.solicitudId, await imagen(60, 40, 'jpeg', { r: 10, g: 120, b: 200 })).expect(201)).body.archivoId as string;
  const a2 = (await e.cargar(dueno, c.solicitudId, await imagen(70, 50, 'png', { r: 200, g: 20, b: 20 })).expect(201)).body.archivoId as string;
  const pub = (await e.publicar(dueno, c.solicitudId, { version: c.version, archivosIds: [a1, a2] }).expect(200)).body;
  const cot = (await e.cotizar(beto, c.solicitudId, cuerpoEstimada(pub.versionTrabajo)).expect(201)).body;
  await e.aclarar(dueno, cot.cotizacionId, { texto: 'Pregunta ficticia para el respaldo.' }).expect(201);
  await e.editar(dueno, c.solicitudId, { version: pub.version, descripcion: 'Descripción cambiada para generar la versión 2 y un aviso.' }).expect(200);
  // Un borrador con una fotografía PREPARADA (también se respalda).
  const b = (await e.crear(dueno, cuerpoPublicable(e, { categoriaId: d.categorias.A })).expect(201)).body;
  const preparado = (await e.cargar(dueno, b.solicitudId, await imagen(50, 50, 'jpeg', { r: 30, g: 200, b: 30 })).expect(201)).body.archivoId as string;
  // Un PREPARANDO inconcluso (sin objeto: la carga no terminó) y una purga pendiente: son los casos de conciliación.
  const preparandoId = randomUUID();
  await e.db.query(`INSERT INTO solicitudes_archivos (id, solicitud_id, estado, objeto_clave, mime, bytes, ancho, alto, checksum, caduca_en)
    VALUES ($1, $2, 'PREPARANDO', $3, 'image/webp', 1000, 10, 10, decode(repeat('ab', 32), 'hex'), now() + interval '1 day')`, [preparandoId, b.solicitudId, `${e.prefijo}${b.solicitudId}/${preparandoId}`]);
  await e.db.query("INSERT INTO solicitudes_objetos_pendientes (clave, tipo, solicitud_id, proxima_ejecucion) VALUES ($1, 'PREPARACION', $2, now() + interval '1 day')", [`${e.prefijo}${b.solicitudId}/${preparandoId}`, b.solicitudId]);
  await e.db.query("INSERT INTO solicitudes_objetos_pendientes (clave, tipo, solicitud_id, proxima_ejecucion) VALUES ($1, 'PURGA', $2, now() + interval '30 days')", [`${e.prefijo}${b.solicitudId}/${randomUUID()}`, b.solicitudId]);
  const claves = clavesDeRespaldo003(claveBase64);
  const origen: Origen003 = {
    e, directorio, claves, claveBase64, solicitudPublicada: c.solicitudId, archivosConfirmados: [a1, a2], archivoPreparado: preparado, preparandoId, tokens: { dueno, beto, ajeno, ana },
    respaldar: (op = {}) => respaldarSolicitudes({ origen: new OrigenPostgresDocker003(e.base.url, CONTENEDOR_POSTGRES_003, op.esperaMaximaMs), almacen: e.real, claves, directorio,
      origenLogico: { baseLogica: e.base.nombre, bucket: 'bucket-de-prueba', prefijo: e.prefijo, espacioRedis: 'ayacucho:003:origen-de-prueba' }, aplicacion: 'solicitudes-cotizaciones-003-prueba', ...(op.intervencion ? { intervencion: op.intervencion } : {}) }),
    cerrar: async () => { try { await e.cerrar(); } finally { await rm(directorio, { recursive: true, force: true }); } },
  };
  return origen;
}

/** Ejecuta una consulta en una base concreta de la instancia de 003 (origen o destino). */
export async function consultar<T = Record<string, unknown>>(urlBase: string, nombreBase: string, sql: string, params: unknown[] = []): Promise<T[]> {
  const u = new URL(urlBase); u.pathname = `/${nombreBase}`;
  const c = new Client({ connectionString: u.href, connectionTimeoutMillis: 5000 }); await c.connect();
  try { return (await c.query(sql, params)).rows as T[]; } finally { await c.end(); }
}

/** URL de una base distinta dentro de la misma instancia. */
export const urlDeBase = (urlBase: string, nombre: string): string => { const u = new URL(urlBase); u.pathname = `/${nombre}`; return u.href; };

/** Retira una base creada por la prueba. Solo admite nombres con los prefijos de restauración o de prueba de 003. */
export async function retirarBase(urlBase: string, nombre: string): Promise<void> {
  if (!/^ayacucho_003_(restauracion|test)_[a-z0-9_]+$/.test(nombre)) throw new Error('Solo se retiran bases de prueba o de restauración de la 003.');
  const c = new Client({ connectionString: urlDeBase(urlBase, 'postgres'), connectionTimeoutMillis: 5000 }); await c.connect();
  try { await c.query(`DROP DATABASE IF EXISTS "${nombre}" WITH (FORCE)`); } finally { await c.end(); }
}
