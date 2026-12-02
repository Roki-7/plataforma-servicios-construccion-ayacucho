import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus, freemem, totalmem } from 'node:os';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import pg from 'pg';
import { crearAplicacionConHistorias003 } from '../src/composicion/aplicacion-003.js';
import { aplicarMigraciones003 } from '../src/composicion/migraciones-003.js';
import { SolicitudesS3 } from '../src/modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { almacenamientoAislado003 } from '../test/soporte/solicitudes-cotizaciones/almacenamiento.js';
import { almacenEnMemoria003, configuracionDePrueba003 } from '../test/soporte/solicitudes-cotizaciones/entorno.js';
import { baseAislada003 } from '../test/soporte/solicitudes-cotizaciones/postgres.js';
import { cargaNominal003, cargarDatos003, manifiestoDeCarga003 } from '../test/soporte/solicitudes-cotizaciones/carga.js';
import { sqlCategoriasDeOferta } from '../src/modulos/catalogo/infraestructura/persistencia/categorias-de-oferta.js';
import { sqlPaginaDeSolicitudes } from '../src/modulos/solicitudes/infraestructura/persistencia/oportunidades.js';
import { leerConfiguracion003 } from './entorno-003.js';
import { local } from './entorno.js';

/**
 * T104, T105 y T106 · Ejecuta PR01 de la 003 con recursos DESCARTABLES: crea una base `ayacucho_003_test_<id>` y un prefijo propio en el bucket, la migra y la carga con el conjunto ficticio
 * (1 000 prestadores, 5 000 servicios, 20 000 solicitudes ABIERTAS y 40 000 cotizaciones), registra los planes de ejecución (`EXPLAIN`), levanta su propia API en 127.0.0.1 y ejecuta k6.
 * Después retira SOLO lo que creó y comprueba que la base de validación 003 no cambió. Nunca escribe en `ayacucho_003_validacion`.
 *   ejecutar-carga-003 --salida=<carpeta bajo evidencia/003> [--perfil=humo|nominal|ensayo-rapido] [--vus=N] [--duracion=15m] [--puerto=3005] [--solo-datos]
 */
const opcion = (n: string) => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const perfil = opcion('perfil') ?? 'humo'; const puerto = Number(opcion('puerto') ?? 3005);
const salidaArg = opcion('salida');
if (!salidaArg) throw new Error('Falta --salida=<carpeta bajo tecnologia/.local/evidencia/003>.');
const salida = resolve(salidaArg); const rel = relative(resolve(local, 'evidencia/003'), salida);
if (isAbsolute(rel) || rel === '..' || rel.startsWith(`..${sep}`)) throw new Error('La salida debe estar dentro de tecnologia/.local/evidencia/003.');
const soloDatos = process.argv.includes('--solo-datos');

const instante = () => new Date().toISOString();
const bitacora: string[] = [];
const registrar = (m: string) => { const l = `${instante()} ${m}`; bitacora.push(l); process.stdout.write(`${l}\n`); };
const huellaValidacion = async (url: string) => { const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 }); await c.connect(); try {
  return JSON.stringify((await c.query("SELECT (SELECT count(*) FROM solicitudes)::int AS s, (SELECT count(*) FROM cotizaciones)::int AS c, (SELECT count(*) FROM usuarios)::int AS u, (SELECT count(*) FROM avisos_negocio)::int AS a")).rows[0]);
} finally { await c.end(); } };

async function planes(url: string, destino: string): Promise<string> {
  const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 }); await c.connect();
  const explicar = async (titulo: string, sql: string, params: unknown[]) => {
    const filas = (await c.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${sql}`, params)).rows as { 'QUERY PLAN': string }[];
    return `== ${titulo}\n${filas.map(f => f['QUERY PLAN']).join('\n')}\n`;
  };
  try {
    const [pr] = (await c.query('SELECT p.id, p.cuenta_id FROM prestadores_perfiles p ORDER BY p.id LIMIT 1')).rows as { id: string; cuenta_id: string }[];
    const categorias = (await c.query(sqlCategoriasDeOferta, [pr!.id])).rows.map((r: { id: string }) => r.id);
    const distritos = (await c.query('SELECT distrito_codigo FROM prestadores_zonas WHERE prestador_id = $1', [pr!.id])).rows.map((r: { distrito_codigo: string }) => r.distrito_codigo);
    const autoria = (await c.query("SELECT DISTINCT solicitud_id FROM cotizaciones WHERE prestador_cuenta_id = $1 AND estado <> 'RETIRADA'", [pr!.cuenta_id])).rows.map((r: { solicitud_id: string }) => r.solicitud_id);
    const cl = (await c.query("SELECT cliente_cuenta_id AS id FROM solicitudes ORDER BY id LIMIT 1")).rows[0] as { id: string };
    const columnas = 'id, tipo, categoria_id, distrito_codigo, fecha_desde, fecha_hasta, descripcion, cliente_cuenta_id, prestador_cuenta_id, compartir_fotografias, version_trabajo, publicada_en';
    const oportunidades = `WITH compatibles AS (
        SELECT ${columnas} FROM solicitudes WHERE tipo = 'PUBLICADA' AND estado = 'ABIERTA' AND cliente_cuenta_id <> $1::uuid AND categoria_id = ANY($3::uuid[]) AND distrito_codigo = ANY($4::text[])
        UNION ALL
        SELECT ${columnas} FROM solicitudes WHERE tipo = 'DIRIGIDA' AND estado = 'ABIERTA' AND cliente_cuenta_id <> $1::uuid AND prestador_id = $2::uuid AND prestador_cuenta_id = $1::uuid
      ), f AS MATERIALIZED (SELECT *, count(*) OVER ()::int AS cantidad FROM compatibles), pagina AS (SELECT * FROM f ORDER BY publicada_en DESC, id LIMIT $5 OFFSET $6)
      SELECT COALESCE(p.cantidad, (SELECT cantidad FROM f LIMIT 1), 0) AS total, p.id FROM (SELECT 1) x LEFT JOIN pagina p ON true ORDER BY p.publicada_en DESC, p.id`;
    const destinatario = "(tipo = 'DIRIGIDA' AND prestador_cuenta_id = $1::uuid)";
    const comoPrestador = sqlPaginaDeSolicitudes(`estado <> 'BORRADOR' AND cliente_cuenta_id <> $1::uuid AND ($2::text IS NULL OR estado = $2::text) AND (${destinatario} OR id = ANY($3::uuid[]))`, `, ${destinatario} AS es_destinatario`, '$4', '$5');
    const misSolicitudes = sqlPaginaDeSolicitudes('cliente_cuenta_id = $1::uuid AND ($2::text IS NULL OR estado = $2::text)', '', '$3', '$4');
    const texto = [
      await explicar(`Oportunidades de un prestador (categorías ${categorias.length}, distritos ${distritos.length})`, oportunidades, [pr!.cuenta_id, pr!.id, categorias, distritos, 20, 0]),
      await explicar(`«Mis solicitudes como prestador» (autoría en ${autoria.length} solicitudes)`, comoPrestador, [pr!.cuenta_id, null, autoria, 20, 0]),
      await explicar('Mis solicitudes del cliente', misSolicitudes, [cl.id, null, 20, 0]),
      await explicar('Cotizaciones de una solicitud (por solicitud, no retiradas)', "SELECT c.id FROM cotizaciones c WHERE c.solicitud_id = (SELECT id FROM solicitudes ORDER BY id LIMIT 1) ORDER BY c.creada_en, c.id LIMIT 20", []),
    ].join('\n');
    await writeFile(destino, texto);
    return texto;
  } finally { await c.end(); }
}

const base = await baseAislada003(); const garage = await almacenamientoAislado003();
let app: Awaited<ReturnType<typeof crearAplicacionConHistorias003>> | undefined; let muestreo: NodeJS.Timeout | undefined;
let codigoK6: number | null = null; const validacionUrl = (await leerConfiguracion003())['DATABASE_URL']!;
try {
  await mkdir(salida, { recursive: true });
  const antes = await huellaValidacion(validacionUrl);
  registrar(`Base descartable ${base.nombre}; prefijo ${garage.prefijo}; perfil ${perfil}`);
  await aplicarMigraciones003(base.url);
  const t0 = Date.now(); const conteos = await cargarDatos003(base.url, cargaNominal003);
  registrar(`Datos cargados en ${((Date.now() - t0) / 1000).toFixed(1)} s: ${JSON.stringify(conteos)}`);
  const manifiesto = manifiestoDeCarga003(cargaNominal003, 25);
  await writeFile(resolve(salida, 'manifiesto.json'), JSON.stringify(manifiesto, null, 1));
  const texto = await planes(base.url, resolve(salida, 'explain.txt'));
  registrar(`EXPLAIN registrado (${texto.split('\n').length} líneas)`);
  if (!soloDatos) {
    const config = await configuracionDePrueba003(base.url);
    app = await crearAplicacionConHistorias003({ ...config, puerto }, { prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo) }, worker: false });
    await app.app.listen(puerto, '127.0.0.1');
    registrar(`API de carga escuchando en 127.0.0.1:${puerto}`);
    const recursos: string[] = [];
    const muestrear = async () => {
      const docker = await new Promise<string>(ok => { const h = spawn('docker', ['stats', '--no-stream', '--format', '{{json .}}', 'ayacucho-003-validacion-postgres-1', 'ayacucho-003-validacion-objetos-1'], { stdio: ['ignore', 'pipe', 'ignore'] }); let s = ''; h.stdout.on('data', d => { s += String(d); }); h.on('close', () => ok(s.trim())); });
      recursos.push(JSON.stringify({ en: instante(), apiRssMb: Math.round(process.memoryUsage().rss / 1048576), libresMb: Math.round(freemem() / 1048576), docker: docker.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return l; } }) }));
    };
    await muestrear(); muestreo = setInterval(() => { void muestrear(); }, 30_000);
    const args = ['run', '-e', 'CARGA_003=true', '-e', `ORIGEN=http://127.0.0.1:${puerto}`, '-e', `ORIGEN_APP=${config.origen}`, '-e', `MANIFIESTO=${resolve(salida, 'manifiesto.json')}`, '-e', `PERFIL=${perfil}`,
      ...(opcion('vus') ? ['-e', `VUS=${opcion('vus')}`] : []), ...(opcion('duracion') ? ['-e', `DURACION=${opcion('duracion')}`] : []),
      '--summary-export', resolve(salida, 'resumen-k6.json'), 'test/performance/solicitudes-cotizaciones.k6.js'];
    registrar(`k6 ${args.slice(0, 3).join(' ')} … (perfil ${perfil})`);
    const k6 = await new Promise<{ codigo: number | null; salida: string }>(ok => { const h = spawn('k6', args, { stdio: ['ignore', 'pipe', 'pipe'] }); let s = ''; h.stdout.on('data', d => { s += String(d); }); h.stderr.on('data', d => { s += String(d); }); h.on('close', c => ok({ codigo: c, salida: s })); });
    codigoK6 = k6.codigo; await writeFile(resolve(salida, 'k6-salida.txt'), k6.salida);
    await muestrear(); clearInterval(muestreo); muestreo = undefined;
    await writeFile(resolve(salida, 'recursos.jsonl'), recursos.join('\n') + '\n');
    registrar(`k6 terminó con código ${k6.codigo}`);
  }
  const despues = await huellaValidacion(validacionUrl);
  registrar(`Base de validación 003 antes ${antes} y después ${despues}: ${antes === despues ? 'sin cambios' : 'CAMBIÓ'}`);
  await writeFile(resolve(salida, 'condiciones.json'), JSON.stringify({ fecha: instante(), perfil, puerto, cargaNominal003, equipo: { cpu: cpus()[0]?.model, nucleos: cpus().length, ramTotalMb: Math.round(totalmem() / 1048576) }, node: process.version, k6Codigo: codigoK6, validacionSinCambios: antes === despues }, null, 1));
  if (antes !== despues) process.exitCode = 3;
} catch (error) {
  registrar(`ERROR: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1;
} finally {
  if (muestreo) clearInterval(muestreo);
  try { await app?.app.close(); } catch { /* ya cerrada */ }
  await garage.cerrar().then(n => registrar(`Objetos de prueba retirados: ${n}`), () => registrar('No se pudo limpiar el prefijo de prueba'));
  await base.cerrar().then(() => registrar(`Base ${base.nombre} eliminada`), () => registrar(`No se pudo eliminar ${base.nombre}`));
  await writeFile(resolve(salida, 'bitacora.txt'), bitacora.join('\n') + '\n');
  if (codigoK6 !== null && codigoK6 !== 0) process.exitCode = process.exitCode ?? 4;
}
