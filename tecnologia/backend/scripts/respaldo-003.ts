import { execFile } from 'node:child_process';
import pg from 'pg';
import { persistencia003 } from '../src/composicion/persistencia.js';
import { persistenciaOferta002 } from '../src/composicion/oferta-002.js';
import { persistenciaOferta003 } from '../src/composicion/migraciones-003.js';
import { ErrorRespaldoSolicitudes, type InstantaneaSolicitudes, type ObjetoInventario, type OrigenSolicitudes } from '../src/modulos/solicitudes/infraestructura/respaldo/respaldo-solicitudes.js';
import type { DestinoSolicitudes } from '../src/modulos/solicitudes/infraestructura/respaldo/restauracion-solicitudes.js';

const maxBuffer = 512 * 1024 * 1024;
/** Punto de sustitución para las pruebas: permite observar los argumentos y el entorno de cada proceso externo. */
export const lanzador003: { execFile: typeof execFile } = { execFile };

interface Conexion { readonly usuario: string; readonly clave: string; readonly base: string }
const conexion = (url: string): Conexion => { const u = new URL(url); return { usuario: decodeURIComponent(u.username), clave: decodeURIComponent(u.password), base: u.pathname.slice(1) }; };
const mayor = async (c: pg.Client) => Math.floor(Number((await c.query('SHOW server_version_num')).rows[0].server_version_num) / 10000);

/** pg_dump y psql se ejecutan dentro del contenedor de PostgreSQL indicado. La clave viaja por el entorno del proceso (`-e PGPASSWORD`), nunca por argumentos ni registros. */
async function docker(contenedor: string, c: Conexion, programa: string, args: string[], entrada?: Uint8Array): Promise<Buffer> {
  const hijo = lanzador003.execFile('docker', ['exec', '-i', '-e', 'PGPASSWORD', contenedor, programa, '-h', '127.0.0.1', '-p', '5432', '-U', c.usuario, ...args],
    { env: { ...process.env, PGPASSWORD: c.clave }, maxBuffer, encoding: 'buffer' });
  const terminado = new Promise<Buffer>((ok, fallo) => {
    const partes: Buffer[] = []; hijo.stdout?.on('data', (d: Buffer) => partes.push(d));
    hijo.on('error', fallo); hijo.on('close', codigo => codigo === 0 ? ok(Buffer.concat(partes)) : fallo(new ErrorRespaldoSolicitudes('PROCESO_EXTERNO_FALLIDO', `${programa} terminó con código ${codigo}.`)));
  });
  hijo.stdin?.end(entrada === undefined ? undefined : Buffer.from(entrada));
  return terminado;
}

const inventario = "SELECT objeto_clave AS clave, bytes, mime, encode(checksum,'hex') AS sha256 FROM solicitudes_archivos WHERE estado IN ('PREPARADO','CONFIRMADO') ORDER BY objeto_clave";

/** Origen: instantánea con las escrituras de archivos y la limpieza pausadas (SHARE sobre `solicitudes_archivos` y `solicitudes_objetos_pendientes`) y volcado de esa instantánea. */
export class OrigenPostgresDocker003 implements OrigenSolicitudes {
  constructor(private readonly url: string, private readonly contenedor: string, private readonly esperaMaximaMs = 15000) {}

  async abrirInstantanea(): Promise<InstantaneaSolicitudes> {
    const cliente = new pg.Client({ connectionString: this.url, connectionTimeoutMillis: 5000 }); const verificador = new pg.Client({ connectionString: this.url, connectionTimeoutMillis: 5000 });
    await cliente.connect(); await verificador.connect();
    const liberar = async () => { try { await cliente.query('ROLLBACK'); } catch { /* ya cerrada */ } await cliente.end().catch(() => undefined); await verificador.end().catch(() => undefined); };
    try {
      await cliente.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      await cliente.query(`SET LOCAL lock_timeout = '${Math.trunc(this.esperaMaximaMs)}ms'`);
      // SHARE bloquea INSERT, UPDATE y DELETE sobre ambas tablas: pausa a los escritores y a la limpieza de todas las réplicas y espera a que terminen las operaciones en curso.
      try { await cliente.query('LOCK TABLE solicitudes_archivos, solicitudes_objetos_pendientes IN SHARE MODE'); }
      catch { throw new ErrorRespaldoSolicitudes('DRENAJE_NO_CONFIRMADO', 'No se confirmó el drenaje de las escrituras de archivos de solicitudes.'); }
      const snapshotId = (await cliente.query('SELECT pg_export_snapshot() AS id')).rows[0].id as string;
      const corteUtc = (await cliente.query("SELECT to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"') AS t")).rows[0].t as string;
      const archivos = (await cliente.query(inventario)).rows as ObjetoInventario[];
      // La instantánea debe ser posterior al bloqueo: otra conexión, sin escrituras posibles, ve exactamente el mismo número de referencias.
      const vistas = Number((await verificador.query("SELECT count(*)::int AS n FROM solicitudes_archivos WHERE estado IN ('PREPARADO','CONFIRMADO')")).rows[0].n);
      if (vistas !== archivos.length) throw new ErrorRespaldoSolicitudes('INSTANTANEA_ANTERIOR_AL_BLOQUEO', 'La instantánea no coincide con el estado bloqueado.');
      const preparando = Number((await cliente.query("SELECT count(*)::int AS n FROM solicitudes_archivos WHERE estado = 'PREPARANDO'")).rows[0].n);
      const purgas = Number((await cliente.query("SELECT count(*)::int AS n FROM solicitudes_objetos_pendientes WHERE tipo = 'PURGA'")).rows[0].n);
      const migraciones = (await cliente.query('SELECT name FROM migrations ORDER BY id')).rows.map((r: { name: string }) => r.name);
      return { snapshotId, corteUtc, postgresMayor: await mayor(cliente), migraciones, archivos, preparando, purgas, cerrar: liberar };
    } catch (error) { await liberar(); throw error; }
  }

  async volcar(snapshotId: string): Promise<Uint8Array> {
    if (!/^[0-9A-F]{8}-[0-9A-F]{8}-\d$/.test(snapshotId)) throw new ErrorRespaldoSolicitudes('INSTANTANEA_NO_VALIDA', 'Identificador de instantánea no válido.');
    const c = conexion(this.url);
    return docker(this.contenedor, c, 'pg_dump', ['-d', c.base, `--snapshot=${snapshotId}`, '--no-owner', '--no-privileges', '--exclude-table=restauracion_003']);
  }
}

/** Destino: base nueva (CREATE DATABASE falla si existe), restauración con psql como el usuario de la aplicación y puerta de restauración. */
export class DestinoPostgresDocker003 implements DestinoSolicitudes {
  constructor(private readonly urlDestino: string, private readonly contenedor: string, readonly postgresMayor: number) {}
  private cliente(base?: string) { const u = new URL(this.urlDestino); if (base) u.pathname = `/${base}`; return new pg.Client({ connectionString: u.href, connectionTimeoutMillis: 5000 }); }
  private async consulta<T>(sql: string, params: unknown[] = []): Promise<T[]> { const c = this.cliente(); await c.connect(); try { return (await c.query(sql, params)).rows as T[]; } finally { await c.end(); } }

  static async mayorDe(url: string): Promise<number> { const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 }); await c.connect(); try { return await mayor(c); } finally { await c.end(); } }

  async crearBaseNueva(): Promise<void> {
    const nombre = conexion(this.urlDestino).base;
    if (!/^ayacucho_003_[a-z0-9_]+$/.test(nombre)) throw new ErrorRespaldoSolicitudes('DESTINO_NO_PERMITIDO', 'Nombre de base no válido.');
    // Se conecta a la base de mantenimiento del mismo servidor. CREATE DATABASE falla si ya existe: nunca se reutiliza ni se sobrescribe un destino.
    const u = new URL(this.urlDestino); u.pathname = '/postgres';
    const admin = new pg.Client({ connectionString: u.href, connectionTimeoutMillis: 5000 }); await admin.connect();
    try { await admin.query(`CREATE DATABASE "${nombre}"`); } catch { throw new ErrorRespaldoSolicitudes('DESTINO_EXISTENTE', 'La base de destino no se pudo crear (¿ya existe?).'); } finally { await admin.end(); }
  }
  async restaurar(volcado: Uint8Array): Promise<void> { const c = conexion(this.urlDestino); await docker(this.contenedor, c, 'psql', ['-d', c.base, '-v', 'ON_ERROR_STOP=1', '-q'], volcado); }
  async cerrarPuerta(backupId: string): Promise<void> {
    await this.consulta(`CREATE TABLE restauracion_003 (unica boolean PRIMARY KEY DEFAULT true CHECK (unica), estado text NOT NULL CHECK (estado IN ('CERRADO','ABIERTO')),
      backup_id uuid NOT NULL, espacio_redis text, actualizado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await this.consulta("INSERT INTO restauracion_003(estado, backup_id) VALUES('CERRADO', $1)", [backupId]);
  }
  async estadoPuerta() {
    const f = await this.consulta<{ estado: 'CERRADO' | 'ABIERTO'; backup_id: string }>('SELECT estado, backup_id FROM restauracion_003 WHERE unica').catch(() => []);
    return f[0] ? { estado: f[0].estado, backupId: f[0].backup_id } : null;
  }
  /**
   * Cambia el prefijo físico de las claves en la base NUEVA de la restauración. El disparador `solicitudes_archivos_proteger` prohíbe cambiar `objeto_clave` en operación normal;
   * aquí se desactiva SOLO dentro de esta transacción (sobre una base recién creada, con la puerta cerrada y sin tráfico) y se reactiva antes de confirmar.
   */
  async remapearClaves(origen: string, destino: string): Promise<void> {
    if (origen === destino) return;
    const c = this.cliente(); await c.connect();
    try {
      await c.query('BEGIN');
      await c.query('ALTER TABLE solicitudes_archivos DISABLE TRIGGER solicitudes_archivos_proteger');
      await c.query('UPDATE solicitudes_archivos SET objeto_clave = $2 || substr(objeto_clave, length($1) + 1) WHERE starts_with(objeto_clave, $1)', [origen, destino]);
      await c.query('ALTER TABLE solicitudes_archivos ENABLE TRIGGER solicitudes_archivos_proteger');
      await c.query('UPDATE solicitudes_objetos_pendientes SET clave = $2 || substr(clave, length($1) + 1) WHERE starts_with(clave, $1)', [origen, destino]);
      await c.query('COMMIT');
    } catch (error) { await c.query('ROLLBACK').catch(() => undefined); throw error; } finally { await c.end(); }
  }
  async reconciliar() {
    // Los `PREPARANDO` inconclusos del corte no tienen objeto garantizado: se descartan (la fila deja de contar para el cupo) y se retira SOLO su preparación pendiente. Las
    // preparaciones de los archivos `PREPARADO` y `CONFIRMADO` se conservan: la limpieza las necesita para caducar o retirar sus objetos.
    const r = await this.consulta<{ descartados: number; preparaciones: number }>(`WITH d AS (UPDATE solicitudes_archivos SET estado = 'DESCARTADO', retirado_en = clock_timestamp()
        WHERE estado = 'PREPARANDO' RETURNING objeto_clave),
      p AS (DELETE FROM solicitudes_objetos_pendientes WHERE tipo = 'PREPARACION' AND clave IN (SELECT objeto_clave FROM d) RETURNING clave)
      SELECT (SELECT count(*)::int FROM d) AS descartados, (SELECT count(*)::int FROM p) AS preparaciones`);
    const c = await this.consulta<{ n: number }>("SELECT count(*)::int AS n FROM solicitudes_objetos_pendientes WHERE tipo = 'PURGA'");
    return { preparandoDescartados: Number(r[0]!.descartados), preparacionesDescartadas: Number(r[0]!.preparaciones), purgasConservadas: Number(c[0]!.n) };
  }
  async referencias() { return this.consulta<ObjetoInventario>(inventario); }
  async abrirPuerta(espacioRedis: string): Promise<void> { await this.consulta("UPDATE restauracion_003 SET estado = 'ABIERTO', espacio_redis = $1, actualizado_en = CURRENT_TIMESTAMP WHERE unica", [espacioRedis]); }
}

/** Nombres de las migraciones que debe haber aplicado una base completa de 003, en orden. Un respaldo solo es compatible con esta lista exacta. */
export function migracionesEsperadas003(): readonly string[] {
  const lista = persistencia003('postgresql://x:y@127.0.0.1:5432/x', persistenciaOferta002, persistenciaOferta003).options.migrations as unknown as { name: string }[];
  return lista.map(m => m.name);
}
