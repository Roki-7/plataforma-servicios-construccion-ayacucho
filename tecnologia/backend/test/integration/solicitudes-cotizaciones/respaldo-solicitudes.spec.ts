import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client } from 'pg';
import { LimpiezaSolicitudes, limpiezaPorOmision } from '../../../src/modulos/solicitudes/infraestructura/archivos/limpieza-solicitudes.js';
import { ARCHIVO_MANIFIESTO, descifrar, ErrorRespaldoSolicitudes, sha256, type ManifiestoSolicitudes } from '../../../src/modulos/solicitudes/infraestructura/respaldo/respaldo-solicitudes.js';
import { consultar, montarOrigen003, type Origen003 } from '../../soporte/solicitudes-cotizaciones/respaldo.js';

// T096 · OP-301 y OP-304 con PostgreSQL y Garage reales descartables y datos ficticios. El respaldo coherente (R-22) pausa las escrituras de archivos y la limpieza con un bloqueo
// compartido, copia el inventario con SHA-256 y solo declara COMPLETO tras cotejar ambos lados. La restauración (OP-302 y OP-303) está en `restauracion-solicitudes.spec.ts`.
let o: Origen003;
const manifiestoDe = async (dir: string, backupId: string): Promise<ManifiestoSolicitudes> =>
  JSON.parse(descifrar(o.claves, backupId, ARCHIVO_MANIFIESTO, await readFile(join(dir, backupId, ARCHIVO_MANIFIESTO))).toString('utf8')) as ManifiestoSolicitudes;
const conLockTimeout = async <T>(ms: number, trabajo: (c: Client) => Promise<T>): Promise<T> => {
  const c = new Client({ connectionString: o.e.base.url, connectionTimeoutMillis: 5000 }); await c.connect();
  try { await c.query(`SET lock_timeout = '${ms}ms'`); return await trabajo(c); } finally { await c.end(); }
};
/** Una escritura de archivos y una de la limpieza, cada una con su propio plazo de bloqueo corto. */
const escribirArchivosYLimpieza = async (ms: number): Promise<{ archivos: string; limpieza: string }> => {
  const intento = (sql: string, params: unknown[]) => conLockTimeout(ms, c => c.query(sql, params).then(() => 'OK', (error: { code?: string }) => error.code ?? 'ERROR'));
  const solicitud = o.solicitudPublicada;
  return {
    archivos: await intento("UPDATE solicitudes_archivos SET caduca_en = caduca_en WHERE id = $1", [o.preparandoId]),
    limpieza: await intento("INSERT INTO solicitudes_objetos_pendientes (clave, tipo, solicitud_id, proxima_ejecucion) VALUES ($1, 'PURGA', $2, now() + interval '30 days')", [`${o.e.prefijo}${solicitud}/${randomUUID()}`, solicitud]),
  };
};

beforeAll(async () => { o = await montarOrigen003(); }, 600000);
afterAll(async () => { await o?.cerrar(); }, 180000);

describe('OP-301 · el manifiesto solo es COMPLETO con cada objeto, tamaño y SHA-256 coincidentes', () => {
  test('un respaldo sano es COMPLETO: inventaría los archivos PREPARADO y CONFIRMADO, nada más, y cada objeto coincide con su referencia', async () => {
    const m = await o.respaldar();
    expect(m.estado).toBe('COMPLETO');
    expect(m.objetos).toHaveLength(3);                                         // 2 CONFIRMADO + 1 PREPARADO; el PREPARANDO no tiene objeto y no se inventaría
    expect(m.conteos).toEqual({ archivosVigentes: 3, preparandoInconclusos: 1, purgasPendientes: 1, objetosCopiados: 3 });
    const filas = await o.e.db.query("SELECT objeto_clave AS clave, bytes, mime, encode(checksum,'hex') AS sha256 FROM solicitudes_archivos WHERE estado IN ('PREPARADO','CONFIRMADO') ORDER BY objeto_clave") as typeof m.objetos;
    expect([...m.objetos].sort((a, b) => a.clave.localeCompare(b.clave))).toEqual(filas);
    for (const ref of m.objetos) { const bytes = await o.e.real.leer(ref.clave); expect([bytes.length, sha256(bytes)]).toEqual([ref.bytes, ref.sha256]); }
    expect(m.versiones.migraciones.length).toBeGreaterThan(10); expect(m.versiones.postgresMayor).toBeGreaterThanOrEqual(16);
    expect(m.volcado.bytes).toBeGreaterThan(1000);
    // El manifiesto guardado es el mismo, cifrado y firmado; no hay copia legible del inventario.
    expect(await manifiestoDe(o.directorio, m.backupId)).toEqual(m);
    expect(await readdir(join(o.directorio, m.backupId))).not.toContain('manifiesto.json');
  }, 180000);

  test('los artefactos están cifrados y no contienen credenciales, claves de objetos ni texto de la base en claro', async () => {
    const m = await o.respaldar();
    const dir = join(o.directorio, m.backupId);
    const archivos = [join(dir, ARCHIVO_MANIFIESTO), join(dir, m.volcado.archivo), ...(await readdir(join(dir, 'objetos'))).map(x => join(dir, 'objetos', x))];
    expect(archivos).toHaveLength(2 + m.objetos.length);
    for (const ruta of archivos) {
      const b = await readFile(ruta);
      for (const secreto of ['CREATE TABLE', 'COPY public', o.e.prefijo, 'solicitudes_archivos', 'RIFF', o.claveBase64, 'Bearer ', 'secret', 'password', 'PGPASSWORD']) expect([ruta.slice(-12), secreto, b.includes(secreto)]).toEqual([ruta.slice(-12), secreto, false]);
    }
    const texto = JSON.stringify(m);
    for (const secreto of ['PGPASSWORD', 'secretAccessKey', 'accessKeyId', 'password', o.claveBase64]) expect(texto.includes(secreto)).toBe(false);
    // Sin la clave correcta no se abre: un artefacto de otro conjunto o con otra clave se rechaza.
    expect(() => descifrar({ ...o.claves, cifrado: Buffer.alloc(32, 1) }, m.backupId, ARCHIVO_MANIFIESTO, readFileSync(join(dir, ARCHIVO_MANIFIESTO)))).toThrow(ErrorRespaldoSolicitudes);
  }, 180000);

  test('una referencia sin su objeto: el respaldo falla con OBJETO_AUSENTE, el manifiesto es INCOMPLETO con su causa y nunca es COMPLETO', async () => {
    const [ref] = await o.e.db.query("SELECT objeto_clave AS clave FROM solicitudes_archivos WHERE id = $1", [o.archivosConfirmados[0]]) as { clave: string }[];
    const bytes = await o.e.real.leer(ref!.clave);
    await o.e.real.eliminar(ref!.clave);
    try {
      const error = await o.respaldar().then(() => undefined, e => e as ErrorRespaldoSolicitudes & { manifiesto: ManifiestoSolicitudes });
      expect(error).toBeInstanceOf(ErrorRespaldoSolicitudes);
      expect(error!.codigo).toBe('OBJETO_AUSENTE');
      expect(error!.manifiesto).toMatchObject({ estado: 'INCOMPLETO', causa: 'OBJETO_AUSENTE' });
      expect(await manifiestoDe(o.directorio, error!.manifiesto.backupId)).toMatchObject({ estado: 'INCOMPLETO', causa: 'OBJETO_AUSENTE' });
    } finally { await o.e.real.guardar(ref!.clave, bytes); }
  }, 180000);

  test('un objeto alterado (mismo tamaño, otro contenido) o con otro tamaño: OBJETO_ALTERADO e INCOMPLETO', async () => {
    const [ref] = await o.e.db.query("SELECT objeto_clave AS clave FROM solicitudes_archivos WHERE id = $1", [o.archivosConfirmados[1]]) as { clave: string }[];
    const original = Buffer.from(await o.e.real.leer(ref!.clave));
    try {
      for (const alterado of [Buffer.from(original).fill(0x41, 20, 40), Buffer.concat([original, Buffer.from('x')])]) {
        await o.e.real.guardar(ref!.clave, alterado);
        const error = await o.respaldar().then(() => undefined, e => e as ErrorRespaldoSolicitudes & { manifiesto: ManifiestoSolicitudes });
        expect([alterado.length, error?.codigo]).toEqual([alterado.length, 'OBJETO_ALTERADO']);
        expect(error!.manifiesto.estado).toBe('INCOMPLETO');
      }
    } finally { await o.e.real.guardar(ref!.clave, original); }
    expect((await o.respaldar()).estado).toBe('COMPLETO');                      // restituido el objeto, el respaldo vuelve a ser COMPLETO
  }, 240000);
});

describe('OP-304 · durante el corte las escrituras de archivos y la limpieza quedan pausadas y se reanudan', () => {
  test('con la instantánea abierta, una escritura de archivos y una de la limpieza esperan el bloqueo (55P03); las lecturas siguen; al terminar se reanudan', async () => {
    const antes = await escribirArchivosYLimpieza(500);
    expect(antes).toEqual({ archivos: 'OK', limpieza: 'OK' });                  // sin respaldo, ambas escrituras prosperan
    let durante: { archivos: string; limpieza: string } | undefined; let lectura = -1;
    const m = await o.respaldar({ intervencion: async etapa => {
      if (etapa !== 'tras-instantanea') return;
      durante = await escribirArchivosYLimpieza(500);
      lectura = Number((await consultar(o.e.base.url, o.e.base.nombre, 'SELECT count(*)::int AS n FROM solicitudes'))[0]!.n);
    } });
    expect(m.estado).toBe('COMPLETO');
    expect(durante).toEqual({ archivos: '55P03', limpieza: '55P03' });          // pausadas: ni la escritura de archivos ni la de la limpieza avanzan durante el corte
    expect(lectura).toBeGreaterThan(0);                                         // las lecturas no se bloquean
    expect(await escribirArchivosYLimpieza(500)).toEqual({ archivos: 'OK', limpieza: 'OK' });   // reanudadas al terminar el respaldo
  }, 180000);

  test('la pasada de limpieza de 003 espera durante el corte y termina bien después', async () => {
    // Una purga ya vencida (de un objeto que no existe): la pasada debe tomarla y modificar la tabla de pendientes, que el corte mantiene bloqueada.
    await o.e.db.query("INSERT INTO solicitudes_objetos_pendientes (clave, tipo, solicitud_id, proxima_ejecucion) VALUES ($1, 'PURGA', $2, now() - interval '1 hour')", [`${o.e.prefijo}${o.solicitudPublicada}/${randomUUID()}`, o.solicitudPublicada]);
    const limpieza = new LimpiezaSolicitudes(o.e.db, o.e.real, { ...limpiezaPorOmision, umbralSegundos: 900 });
    let terminoDurante = false; let pasada: Promise<unknown> | undefined;
    const m = await o.respaldar({ intervencion: async etapa => {
      if (etapa !== 'tras-instantanea') return;
      pasada = limpieza.ejecutar().then(r => { terminoDurante = true; return r; }, () => 'error');
      await new Promise(r => { setTimeout(r, 800); });
      expect(terminoDurante).toBe(false);                                       // sigue esperando el bloqueo del corte
    } });
    expect(m.estado).toBe('COMPLETO');
    await pasada;
    expect(terminoDurante).toBe(true);                                          // se reanuda y termina cuando el corte la libera
  }, 180000);

  test('si el respaldo falla en cualquier etapa, igualmente se reanudan las escrituras y la limpieza, y el manifiesto es INCOMPLETO', async () => {
    for (const etapa of ['tras-instantanea', 'tras-volcado', 'tras-copia'] as const) {
      const error = await o.respaldar({ intervencion: e => { if (e === etapa) throw new Error('fallo inyectado'); } }).then(() => undefined, e => e as ErrorRespaldoSolicitudes & { manifiesto: ManifiestoSolicitudes });
      expect([etapa, error?.codigo]).toEqual([etapa, 'FALLO_NO_CLASIFICADO']);
      expect(error!.manifiesto.estado).toBe('INCOMPLETO');
      expect([etapa, await escribirArchivosYLimpieza(500)]).toEqual([etapa, { archivos: 'OK', limpieza: 'OK' }]);   // reanudadas
    }
  }, 240000);

  test('si no se confirma el drenaje (una escritura de archivos en curso sin terminar), el respaldo no se declara: DRENAJE_NO_CONFIRMADO y no queda bloqueo', async () => {
    const escritor = new Client({ connectionString: o.e.base.url, connectionTimeoutMillis: 5000 }); await escritor.connect();
    try {
      await escritor.query('BEGIN'); await escritor.query("UPDATE solicitudes_archivos SET caduca_en = caduca_en WHERE id = $1", [o.preparandoId]);   // operación en curso
      const error = await o.respaldar({ esperaMaximaMs: 800 }).then(() => undefined, e => e as ErrorRespaldoSolicitudes & { manifiesto: ManifiestoSolicitudes });
      expect(error?.codigo).toBe('DRENAJE_NO_CONFIRMADO');
      expect(error!.manifiesto.estado).toBe('INCOMPLETO');
    } finally { await escritor.query('ROLLBACK'); await escritor.end(); }
    const bloqueos = await o.e.db.query("SELECT count(*)::int AS n FROM pg_locks l JOIN pg_class c ON c.oid = l.relation WHERE c.relname IN ('solicitudes_archivos','solicitudes_objetos_pendientes') AND l.mode = 'ShareLock'") as { n: number }[];
    expect(bloqueos[0]!.n).toBe(0);
    expect(await escribirArchivosYLimpieza(500)).toEqual({ archivos: 'OK', limpieza: 'OK' });
  }, 180000);
});
