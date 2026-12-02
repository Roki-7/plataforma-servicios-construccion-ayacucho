import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomBytes, randomUUID } from 'node:crypto';
import { cp, mkdtemp, readdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { DestinoPostgresDocker003, lanzador003, migracionesEsperadas003 } from '../../../scripts/respaldo-003.js';
import { crearAplicacionConHistorias003 } from '../../../src/composicion/aplicacion-003.js';
import { entornoTrasRestauracion003, exigirPuertaAbierta003 } from '../../../src/composicion/puerta-restauracion-003.js';
import { SolicitudesS3 } from '../../../src/modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { ARCHIVO_MANIFIESTO, cifrar, clavesDeRespaldo003, descifrar, ErrorRespaldoSolicitudes, nombreObjeto, sha256, type ManifiestoSolicitudes } from '../../../src/modulos/solicitudes/infraestructura/respaldo/respaldo-solicitudes.js';
import { restaurarSolicitudes, validarDestino003, verificarConjunto, type EtapaRestauracion } from '../../../src/modulos/solicitudes/infraestructura/respaldo/restauracion-solicitudes.js';
import { almacenamientoAislado003 } from '../../soporte/solicitudes-cotizaciones/almacenamiento.js';
import { iniciarSesion003 } from '../../soporte/solicitudes-cotizaciones/datos.js';
import { almacenEnMemoria003, configuracionDePrueba003 } from '../../soporte/solicitudes-cotizaciones/entorno.js';
import { CONTENEDOR_POSTGRES_003, consultar, montarOrigen003, retirarBase, urlDeBase, type Origen003 } from '../../soporte/solicitudes-cotizaciones/respaldo.js';

// T096 · OP-302 y OP-303 con PostgreSQL y Garage reales descartables, datos ficticios e inyección de fallos. La restauración va a una base y un prefijo NUEVOS con la puerta cerrada.
let o: Origen003; let m: ManifiestoSolicitudes; let mayor: number;
const bases: string[] = []; const almacenes: { cerrar: () => Promise<number> }[] = []; const directorios: string[] = [];
const nombreNuevo = () => `ayacucho_003_restauracion_${randomBytes(8).toString('hex')}`;
const existe = async (nombre: string) => (await consultar(o.e.base.url, 'postgres', 'SELECT 1 FROM pg_database WHERE datname = $1', [nombre])).length === 1;

async function destinoNuevo() {
  const nombre = nombreNuevo(); bases.push(nombre);
  const a = await almacenamientoAislado003(); almacenes.push(a);
  const almacen = new SolicitudesS3(a.cliente, a.bucket, a.prefijo);
  const url = urlDeBase(o.e.base.url, nombre);
  return { nombre, url, almacen, prefijo: a.prefijo, postgres: new DestinoPostgresDocker003(url, CONTENEDOR_POSTGRES_003, mayor) };
}
type Destino = Awaited<ReturnType<typeof destinoNuevo>>;
const restaurar = (d: Destino, extra: { directorio?: string; backupId?: string; migraciones?: readonly string[]; mayorOrigen?: number; intervencion?: (e: EtapaRestauracion, n: number) => Promise<void> | void; claves?: ReturnType<typeof clavesDeRespaldo003> } = {}) =>
  restaurarSolicitudes({ directorio: extra.directorio ?? o.directorio, backupId: extra.backupId ?? m.backupId, claves: extra.claves ?? o.claves, destinoPostgres: d.postgres, almacenDestino: d.almacen, prefijoDestino: d.prefijo,
    postgresMayorOrigen: extra.mayorOrigen ?? mayor, migracionesEsperadas: extra.migraciones ?? migracionesEsperadas003(), ...(extra.intervencion ? { intervencion: extra.intervencion } : {}) });
const codigo = (p: Promise<unknown>) => p.then(() => 'OK', (e: unknown) => e instanceof ErrorRespaldoSolicitudes ? e.codigo : `INESPERADO:${(e as Error).message}`);
async function copiarRespaldo(backupId: string): Promise<string> { const dir = await mkdtemp(join(tmpdir(), 'respaldo-003-copia-')); directorios.push(dir); await cp(join(o.directorio, backupId), join(dir, backupId), { recursive: true }); return dir; }
const sinDestino = async (d: Destino) => { expect(await existe(d.nombre)).toBe(false); expect((await d.almacen.listar()[Symbol.asyncIterator]().next()).done).toBe(true); };
const huella = async (url: string, base: string, sql: string) => JSON.stringify(await consultar(url, base, sql));

beforeAll(async () => {
  o = await montarOrigen003(); mayor = await DestinoPostgresDocker003.mayorDe(o.e.base.url);
  m = await o.respaldar();
}, 600000);
afterAll(async () => {
  try { for (const a of almacenes) await a.cerrar().catch(() => undefined); for (const b of bases) await retirarBase(o.e.base.url, b).catch(() => undefined); }
  finally { await o?.cerrar(); for (const d of directorios) await rm(d, { recursive: true, force: true }); }
}, 240000);

describe('OP-302 · la restauración en destino limpio recupera los datos y los archivos, accesibles según la política', () => {
  test('restaura todas las tablas, concilia el PREPARANDO inconcluso, copia cada objeto con su SHA-256 y abre la puerta solo al final', async () => {
    const d = await destinoNuevo();
    const etapas: string[] = [];
    const r = await restaurar(d, { intervencion: async (etapa) => { if (!etapas.includes(etapa)) etapas.push(etapa); if (etapa === 'tras-restaurar') expect(await d.postgres.estadoPuerta()).toMatchObject({ estado: 'CERRADO', backupId: m.backupId }); } });
    expect(etapas).toEqual(['tras-crear', 'tras-puerta', 'tras-restaurar', 'tras-objetos', 'tras-reconciliar']);
    expect(r).toMatchObject({ backupId: m.backupId, objetosRestaurados: 3, preparandoDescartados: 1, preparacionesDescartadas: 1, purgasConservadas: 1, objetosEnCuarentena: 0 });
    expect(await d.postgres.estadoPuerta()).toEqual({ estado: 'ABIERTO', backupId: m.backupId });
    await exigirPuertaAbierta003(d.url);                                      // una base de restauración solo arranca con la puerta ABIERTA
    // La puerta fija un espacio Redis NUEVO (la caché de la oferta se indexa por revisión y la del origen no puede servirse a la base restaurada) y el arranque lo impone.
    expect(r.espacioRedis).toMatch(/^ayacucho:003:restaurada-[0-9a-f]{8}-[0-9a-f]{8}$/);
    expect(r.espacioRedis).not.toBe('ayacucho:003:origen-de-prueba');
    expect(await entornoTrasRestauracion003(d.url, { REDIS_NAMESPACE: 'ayacucho:003:origen-de-prueba', OTRA: 'x' })).toEqual({ REDIS_NAMESPACE: r.espacioRedis, OTRA: 'x' });
    expect(await consultar(d.url, d.nombre, 'SELECT espacio_redis FROM restauracion_003')).toEqual([{ espacio_redis: r.espacioRedis }]);
    expect(await entornoTrasRestauracion003(o.e.base.url, { REDIS_NAMESPACE: 'ayacucho:003:origen-de-prueba' })).toEqual({ REDIS_NAMESPACE: 'ayacucho:003:origen-de-prueba' });   // una base sin puerta no cambia
    const otro = await destinoNuevo(); const r2 = await restaurar(otro);
    expect(r2.espacioRedis).not.toBe(r.espacioRedis);                         // cada restauración usa su propio espacio
    // Datos: las tablas de negocio son idénticas fila a fila.
    for (const tabla of ['solicitudes', 'solicitudes_versiones', 'solicitudes_bitacora', 'cotizaciones', 'cotizaciones_versiones', 'cotizaciones_aclaraciones', 'avisos_negocio', 'usuarios']) {
      // Los contadores de archivos de la solicitud son derivados: el PREPARANDO descartado deja de contar para el cupo (se comprueba aparte).
      const fila = tabla === 'solicitudes' ? "(to_jsonb(x) - 'archivos_cantidad' - 'archivos_bytes')::text" : 'x::text';
      const sql = `SELECT count(*)::int AS n, md5(coalesce(string_agg(${fila}, ',' ORDER BY ${fila}), '')) AS h FROM ${tabla} x`;
      expect([tabla, await huella(d.url, d.nombre, sql)]).toEqual([tabla, await huella(o.e.base.url, o.e.base.nombre, sql)]);
    }
    const contadores = "SELECT id, archivos_cantidad AS c, archivos_bytes::int AS b FROM solicitudes ORDER BY id";
    const orig = await consultar<{ id: string; c: number; b: number }>(o.e.base.url, o.e.base.nombre, contadores); const dest = await consultar<{ id: string; c: number; b: number }>(d.url, d.nombre, contadores);
    const diferentes = orig.filter((x, i) => x.c !== dest[i]!.c || x.b !== dest[i]!.b);
    expect(diferentes).toHaveLength(1);                                       // solo la solicitud que tenía el PREPARANDO inconcluso
    expect([dest[orig.indexOf(diferentes[0]!)]!.c, dest[orig.indexOf(diferentes[0]!)]!.b]).toEqual([diferentes[0]!.c - 1, diferentes[0]!.b - 1000]);
    const sqlArchivos = "SELECT id, solicitud_id, estado, mime, bytes, encode(checksum,'hex') AS sha FROM solicitudes_archivos WHERE estado IN ('PREPARADO','CONFIRMADO') ORDER BY id";
    expect(await huella(d.url, d.nombre, sqlArchivos)).toBe(await huella(o.e.base.url, o.e.base.nombre, sqlArchivos));
    expect(await consultar(d.url, d.nombre, "SELECT estado FROM solicitudes_archivos WHERE id = $1", [o.preparandoId])).toEqual([{ estado: 'DESCARTADO' }]);   // el PREPARANDO inconcluso se descarta
    // Las preparaciones de los archivos vigentes se conservan (la limpieza las necesita); solo se retiró la del PREPARANDO descartado.
    const sqlPrep = "SELECT count(*)::int AS n FROM solicitudes_objetos_pendientes WHERE tipo = 'PREPARACION'";
    expect(Number((await consultar<{ n: number }>(d.url, d.nombre, sqlPrep))[0]!.n)).toBe(Number((await consultar<{ n: number }>(o.e.base.url, o.e.base.nombre, sqlPrep))[0]!.n) - 1);
    // Objetos: cada referencia del destino apunta a un objeto del nuevo prefijo con el mismo contenido.
    const refs = await consultar<{ clave: string; sha: string }>(d.url, d.nombre, "SELECT objeto_clave AS clave, encode(checksum,'hex') AS sha FROM solicitudes_archivos WHERE estado IN ('PREPARADO','CONFIRMADO')");
    expect(refs).toHaveLength(3);
    for (const ref of refs) { expect(ref.clave.startsWith(d.prefijo)).toBe(true); expect(sha256(await d.almacen.leer(ref.clave))).toBe(ref.sha); }
    // La protección de identidad de los archivos sigue activa en el destino: el desbloqueo del remapeo fue solo de esa transacción.
    expect(await consultar(d.url, d.nombre, "SELECT tgenabled FROM pg_trigger WHERE tgname = 'solicitudes_archivos_proteger'")).toEqual([{ tgenabled: 'O' }]);
    await expect(consultar(d.url, d.nombre, "UPDATE solicitudes_archivos SET objeto_clave = objeto_clave || 'x' WHERE id = $1", [o.archivosConfirmados[0]])).rejects.toThrow(/no cambian/);
    // El origen no cambió.
    expect((await o.e.real.leer(m.objetos[0]!.clave)).length).toBe(m.objetos[0]!.bytes);
  }, 240000);

  test('el remapeo de claves es transaccional: si falla, no cambia ninguna clave y la protección de los archivos queda ACTIVA (no se pierde el disparador)', async () => {
    const d = await destinoNuevo(); await restaurar(d);
    const antes = await huella(d.url, d.nombre, 'SELECT id, objeto_clave FROM solicitudes_archivos ORDER BY id');
    // Un prefijo que viola la forma exigida de la clave: la actualización falla DENTRO de la transacción que desactivó el disparador.
    await expect(d.postgres.remapearClaves(d.prefijo, 'prefijo-no-valido/')).rejects.toThrow();
    expect(await huella(d.url, d.nombre, 'SELECT id, objeto_clave FROM solicitudes_archivos ORDER BY id')).toBe(antes);
    expect(await consultar(d.url, d.nombre, "SELECT tgenabled FROM pg_trigger WHERE tgname = 'solicitudes_archivos_proteger'")).toEqual([{ tgenabled: 'O' }]);
    await expect(consultar(d.url, d.nombre, "UPDATE solicitudes_archivos SET objeto_clave = objeto_clave || 'x' WHERE id = $1", [o.archivosConfirmados[0]])).rejects.toThrow(/no cambian/);
  }, 240000);

  test('los accesos del destino respetan la política: el dueño descarga la fotografía; un ajeno y el autor sin permiso de compartir reciben 404', async () => {
    const d = await destinoNuevo(); await restaurar(d);
    const config = await configuracionDePrueba003(d.url);
    const app = await crearAplicacionConHistorias003(config, { prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: d.almacen }, worker: false });
    try {
      const http = request(app.app.getHttpServer());
      const dat = o.e.datos;
      const dueno = await iniciarSesion003(app, config.origen, dat.clientes.clienteUno); const ajeno = await iniciarSesion003(app, config.origen, dat.clientes.clienteDos); const beto = await iniciarSesion003(app, config.origen, dat.prestadores.beto);
      const ruta = `/api/v1/solicitudes/${o.solicitudPublicada}/archivos/${o.archivosConfirmados[0]}`;
      const lectura = (t: string) => http.get(ruta).set('Authorization', `Bearer ${t}`).buffer(true).parse((res, cb) => { const p: Buffer[] = []; res.on('data', (x: Buffer) => p.push(x)); res.on('end', () => cb(null, Buffer.concat(p))); });
      const propio = await lectura(dueno);
      expect(propio.status).toBe(200);
      expect(sha256(propio.body as Buffer)).toBe(m.objetos.find(x => x.clave.endsWith(`/${o.archivosConfirmados[0]}`))!.sha256);
      expect((await lectura(ajeno)).status).toBe(404);
      expect((await lectura(beto)).status).toBe(404);                        // autor de una cotización, pero el cliente no compartió las fotografías
      const detalle = await http.get(`/api/v1/solicitudes/${o.solicitudPublicada}`).set('Authorization', `Bearer ${dueno}`);
      expect(detalle.status).toBe(200);
      expect(detalle.body.archivos ?? detalle.body.fotografias).toBeDefined();
    } finally { await app.app.close(); }
  }, 240000);

  test('ningún proceso externo recibe credenciales por argumentos: la clave de PostgreSQL viaja solo por el entorno del proceso', async () => {
    const d = await destinoNuevo(); const llamadas: { args: string[]; env: NodeJS.ProcessEnv }[] = [];
    const original = lanzador003.execFile;
    lanzador003.execFile = ((...a: unknown[]) => { const [, args, opciones] = a as [string, string[], { env: NodeJS.ProcessEnv }]; llamadas.push({ args, env: opciones.env }); return (original as unknown as (...x: unknown[]) => unknown)(...a); }) as typeof original;
    try { await restaurar(d); await o.respaldar(); } finally { lanzador003.execFile = original; }
    const clave = decodeURIComponent(new URL(o.e.base.url).password);
    expect(llamadas.length).toBeGreaterThanOrEqual(2);
    for (const l of llamadas) { expect(l.args.join(' ').includes(clave)).toBe(false); expect(l.args).toContain('PGPASSWORD'); expect(l.env['PGPASSWORD']).toBe(clave); }
  }, 300000);
});

describe('OP-303 · una pareja inconsistente, un objeto ausente o alterado, un destino no vacío o una restauración interrumpida se rechazan sin abrir tráfico', () => {
  test('artefactos alterados, ausentes o de otro respaldo se rechazan ANTES de tocar el destino', async () => {
    const otro = await o.respaldar();
    const casos: [string, (dir: string) => Promise<void>, string][] = [
      ['volcado de otro respaldo (pareja inconsistente)', async dir => { await writeFile(join(dir, m.backupId, 'volcado.sql.enc'), await readFile(join(o.directorio, otro.backupId, 'volcado.sql.enc'))); }, 'ARTEFACTO_ALTERADO'],
      ['volcado con un byte cambiado', async dir => { const r = join(dir, m.backupId, 'volcado.sql.enc'); const b = await readFile(r); b[b.length >> 1] = (b[b.length >> 1]! ^ 0xff); await writeFile(r, b); }, 'ARTEFACTO_ALTERADO'],
      ['volcado truncado', async dir => { const r = join(dir, m.backupId, 'volcado.sql.enc'); await writeFile(r, (await readFile(r)).subarray(0, 10)); }, 'ARTEFACTO_ALTERADO'],
      ['objeto ausente', async dir => { await unlink(join(dir, m.backupId, nombreObjeto(m.objetos[0]!.clave))); }, 'OBJETO_AUSENTE'],
      ['objeto con un byte cambiado', async dir => { const r = join(dir, m.backupId, nombreObjeto(m.objetos[1]!.clave)); const b = await readFile(r); b[20] = (b[20]! ^ 0x55); await writeFile(r, b); }, 'ARTEFACTO_ALTERADO'],
      ['objeto con otro contenido (cifrado válido, SHA-256 distinto)', async dir => { await writeFile(join(dir, m.backupId, nombreObjeto(m.objetos[2]!.clave)), cifrar(o.claves, m.backupId, nombreObjeto(m.objetos[2]!.clave), Buffer.from('contenido distinto'))); }, 'OBJETO_ALTERADO'],
      ['manifiesto de otro respaldo', async dir => { await writeFile(join(dir, m.backupId, ARCHIVO_MANIFIESTO), await readFile(join(o.directorio, otro.backupId, ARCHIVO_MANIFIESTO))); }, 'MANIFIESTO_ALTERADO'],
      ['manifiesto sin firma válida (contenido modificado)', async dir => {
        const claro = JSON.parse(descifrar(o.claves, m.backupId, ARCHIVO_MANIFIESTO, await readFile(join(dir, m.backupId, ARCHIVO_MANIFIESTO))).toString('utf8')) as ManifiestoSolicitudes;
        await writeFile(join(dir, m.backupId, ARCHIVO_MANIFIESTO), cifrar(o.claves, m.backupId, ARCHIVO_MANIFIESTO, Buffer.from(JSON.stringify({ ...claro, objetos: claro.objetos.slice(1) })))); }, 'MANIFIESTO_ALTERADO'],
      ['manifiesto ausente', async dir => { await unlink(join(dir, m.backupId, ARCHIVO_MANIFIESTO)); }, 'MANIFIESTO_AUSENTE'],
    ];
    for (const [nombre, alterar, esperado] of casos) {
      const dir = await copiarRespaldo(m.backupId); await alterar(dir);
      const d = await destinoNuevo();
      expect([nombre, await codigo(restaurar(d, { directorio: dir }))]).toEqual([nombre, esperado]);
      await sinDestino(d);                                                   // ni base creada ni objetos copiados
    }
    const d = await destinoNuevo();
    expect(await codigo(restaurar(d, { claves: clavesDeRespaldo003(randomBytes(32).toString('base64')) }))).toBe('MANIFIESTO_ALTERADO');   // clave incorrecta
    await sinDestino(d);
  }, 600000);

  test('un respaldo INCOMPLETO, otra versión de las migraciones o de PostgreSQL y un identificador desconocido se rechazan antes de crear nada', async () => {
    const [ref] = await o.e.db.query("SELECT objeto_clave AS clave FROM solicitudes_archivos WHERE id = $1", [o.archivosConfirmados[0]]) as { clave: string }[];
    const bytes = await o.e.real.leer(ref!.clave); await o.e.real.eliminar(ref!.clave);
    let incompleto = '';
    try { await o.respaldar(); } catch (e) { incompleto = (e as { manifiesto: ManifiestoSolicitudes }).manifiesto.backupId; } finally { await o.e.real.guardar(ref!.clave, bytes); }
    expect(incompleto).not.toBe('');
    const d = await destinoNuevo();
    expect(await codigo(restaurar(d, { backupId: incompleto }))).toBe('RESPALDO_INCOMPLETO');
    expect(await codigo(restaurar(d, { migraciones: migracionesEsperadas003().slice(1) }))).toBe('VERSION_INCOMPATIBLE');
    expect(await codigo(restaurar(d, { mayorOrigen: mayor + 1 }))).toBe('VERSION_INCOMPATIBLE');
    expect(await codigo(restaurar(d, { backupId: randomUUID() }))).toBe('MANIFIESTO_AUSENTE');
    await sinDestino(d);
  }, 300000);

  test('un destino no vacío (objetos) o una base existente se rechazan sin modificar lo que ya había', async () => {
    const lleno = await destinoNuevo(); const marca = `${lleno.prefijo}${randomUUID()}/${randomUUID()}`;
    await lleno.almacen.guardar(marca, Buffer.from('preexistente'));
    expect(await codigo(restaurar(lleno))).toBe('DESTINO_NO_VACIO');
    expect(await existe(lleno.nombre)).toBe(false);
    expect(Buffer.from(await lleno.almacen.leer(marca)).toString()).toBe('preexistente');
    const ocupado = await destinoNuevo();
    const admin = await consultar(o.e.base.url, 'postgres', `CREATE DATABASE "${ocupado.nombre}"`).then(() => 'creada', () => 'error');
    expect(admin).toBe('creada');
    expect(await codigo(restaurar(ocupado))).toBe('DESTINO_EXISTENTE');
    expect(await consultar(ocupado.url, ocupado.nombre, "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'")).toEqual([{ n: 0 }]);
    expect((await ocupado.almacen.listar()[Symbol.asyncIterator]().next()).done).toBe(true);
  }, 300000);

  test('una restauración interrumpida en cualquier etapa deja la puerta CERRADA: la base no arranca y no se puede reanudar sobre el mismo destino', async () => {
    for (const [etapa, n] of [['tras-puerta', 0], ['tras-restaurar', 0], ['tras-objetos', 1], ['tras-reconciliar', 3]] as [EtapaRestauracion, number][]) {
      const d = await destinoNuevo();
      const resultado = await restaurar(d, { intervencion: (e, copiados) => { if (e === etapa && copiados === n) throw new Error('interrupción inyectada'); } }).then(() => 'OK', (e: Error) => e.message);
      expect([etapa, resultado]).toEqual([etapa, 'interrupción inyectada']);
      expect([etapa, await d.postgres.estadoPuerta()]).toEqual([etapa, { estado: 'CERRADO', backupId: m.backupId }]);
      await expect(exigirPuertaAbierta003(d.url)).rejects.toThrow(/tráfico permanece cerrado/);
      expect(await codigo(restaurar(d))).toMatch(/^DESTINO_(EXISTENTE|NO_VACIO)$/);        // no se reanuda ni se sobrescribe
      expect(await d.postgres.estadoPuerta()).toEqual({ estado: 'CERRADO', backupId: m.backupId });
    }
  }, 600000);

  test('un objeto sin fila queda en cuarentena (no se sirve) y una fila sin objeto no se publica (la restauración falla y la puerta sigue cerrada)', async () => {
    const huerfano = await destinoNuevo(); const sobrante = `${huerfano.prefijo}${randomUUID()}/${randomUUID()}`;
    const r = await restaurar(huerfano, { intervencion: async e => { if (e === 'tras-restaurar') await huerfano.almacen.guardar(sobrante, Buffer.from('objeto sin fila')); } });
    expect(r.objetosEnCuarentena).toBe(1);
    expect(await consultar(huerfano.url, huerfano.nombre, 'SELECT 1 FROM solicitudes_archivos WHERE objeto_clave = $1', [sobrante])).toEqual([]);   // ninguna fila lo referencia: la API nunca lo entrega

    const sinObjeto = await destinoNuevo();
    const falla = await restaurar(sinObjeto, { intervencion: async e => {
      if (e !== 'tras-reconciliar') return;
      const [fila] = await consultar<{ clave: string }>(sinObjeto.url, sinObjeto.nombre, "SELECT objeto_clave AS clave FROM solicitudes_archivos WHERE id = $1", [o.archivosConfirmados[0]]);
      await sinObjeto.almacen.eliminar(fila!.clave);
    } }).then(() => 'OK', (e: ErrorRespaldoSolicitudes) => e.codigo);
    expect(falla).toBe('OBJETO_AUSENTE');
    expect(await sinObjeto.postgres.estadoPuerta()).toEqual({ estado: 'CERRADO', backupId: m.backupId });
    await expect(exigirPuertaAbierta003(sinObjeto.url)).rejects.toThrow();
  }, 360000);

  test('un volcado que menciona la puerta de restauración no se restaura', async () => {
    const dir = await copiarRespaldo(m.backupId);
    const cuerpo = Buffer.concat([descifrar(o.claves, m.backupId, 'volcado.sql.enc', await readFile(join(dir, m.backupId, 'volcado.sql.enc'))), Buffer.from('\nDROP TABLE restauracion_003;\n')]);
    await writeFile(join(dir, m.backupId, 'volcado.sql.enc'), cifrar(o.claves, m.backupId, 'volcado.sql.enc', cuerpo));
    const claro = JSON.parse(descifrar(o.claves, m.backupId, ARCHIVO_MANIFIESTO, await readFile(join(dir, m.backupId, ARCHIVO_MANIFIESTO))).toString('utf8')) as ManifiestoSolicitudes;
    // Sin firma válida para el volcado modificado: se rechaza ya en la verificación del conjunto (el volcado debe coincidir con el manifiesto firmado).
    const d = await destinoNuevo();
    expect(await codigo(restaurar(d, { directorio: dir }))).toBe('ARTEFACTO_ALTERADO');
    expect(claro.volcado.bytes).not.toBe(cuerpo.length);
    await sinDestino(d);
  }, 240000);
});

describe('destino permitido y verificación del conjunto', () => {
  const base = { urlOrigen: 'postgresql://u:p@127.0.0.1:54331/ayacucho_003_validacion', bucket: 'b', bucketOrigen: 'b', prefijoOrigen: 'solicitudes/' };
  const valido = { ...base, urlBase: 'postgresql://u:p@127.0.0.1:54331/ayacucho_003_restauracion_ensayo1', prefijo: `pruebas/${randomUUID()}/solicitudes/`, confirmo: 'ayacucho_003_restauracion_ensayo1' };
  test('solo se admite una base nueva ayacucho_003_restauracion_* local, distinta del origen, con confirmación y un prefijo o bucket nuevo', () => {
    expect(() => validarDestino003(valido)).not.toThrow();
    const rechazos: Record<string, Parameters<typeof validarDestino003>[0]> = {
      'la base de validación': { ...valido, urlBase: base.urlOrigen, confirmo: 'ayacucho_003_validacion' },
      'una base de 001': { ...valido, urlBase: 'postgresql://u:p@127.0.0.1:54329/ayacucho_001_validacion', confirmo: 'ayacucho_001_validacion' },
      'una base de 002': { ...valido, urlBase: 'postgresql://u:p@127.0.0.1:54330/ayacucho_002_validacion', confirmo: 'ayacucho_002_validacion' },
      'un servidor remoto': { ...valido, urlBase: 'postgresql://u:p@db.ejemplo.invalid:5432/ayacucho_003_restauracion_x1x1' , confirmo: 'ayacucho_003_restauracion_x1x1' },
      'una base de prueba sin permiso explícito': { ...valido, urlBase: 'postgresql://u:p@127.0.0.1:54331/ayacucho_003_test_abcd1234', confirmo: 'ayacucho_003_test_abcd1234' },
      'sin confirmación': { ...valido, confirmo: '' },
      'el mismo bucket y prefijo del origen': { ...valido, prefijo: 'solicitudes/' },
      'un prefijo que no es de pruebas': { ...valido, prefijo: 'otro/solicitudes/' },
    };
    for (const [nombre, entrada] of Object.entries(rechazos)) expect([nombre, (() => { try { validarDestino003(entrada); return 'ADMITIDO'; } catch (e) { return (e as ErrorRespaldoSolicitudes).codigo; } })()]).toEqual([nombre, expect.stringMatching(/^(DESTINO_NO_PERMITIDO|CONFIRMACION_REQUERIDA)$/)]);
    expect(() => validarDestino003({ ...valido, bucket: 'bucket-nuevo', prefijo: 'solicitudes/' })).not.toThrow();       // bucket distinto con el prefijo de producción
    expect(() => validarDestino003({ ...valido, urlBase: 'postgresql://u:p@127.0.0.1:54331/ayacucho_003_test_abcd1234', confirmo: 'ayacucho_003_test_abcd1234', permitirBasesDePrueba: true })).not.toThrow();
  });
  test('el respaldo íntegro verifica por completo y la lista de artefactos coincide con el manifiesto', async () => {
    const v = await verificarConjunto({ directorio: o.directorio, backupId: m.backupId, claves: o.claves, postgresMayorOrigen: mayor, migracionesEsperadas: migracionesEsperadas003() });
    expect(v.manifiesto).toEqual(m);
    expect(v.objetos.size).toBe(m.objetos.length);
    expect((await readdir(join(o.directorio, m.backupId, 'objetos'))).length).toBe(m.objetos.length);
  });
});
