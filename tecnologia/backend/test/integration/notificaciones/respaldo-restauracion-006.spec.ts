import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { baseAislada003 } from '../../soporte/solicitudes-cotizaciones/postgres.js';
import { consultar } from '../../soporte/solicitudes-cotizaciones/respaldo.js';
import { comoEntorno005, confirmada, montar006, type Entorno006 } from '../../soporte/notificaciones/escenarios.js';

// T057 · Las columnas de lectura y entrega de la 006 viven en `avisos_negocio`, en la misma base que las de la 003 a la 005, y el respaldo es un volcado completo. Esta prueba demuestra, con
// PostgreSQL real, que los avisos con lectura registrada y con cada estado de entrega sobreviven a la restauración en una base nueva, idénticos fila a fila, con la migración 012 registrada,
// sus índices y su disparador, y que las garantías de la 006 siguen activas (sin borrado, identidad inmutable, lectura una sola vez y transiciones de entrega acotadas).
// Origen y destino son bases descartables `ayacucho_003_test_*`; el volcado se hace dentro del contenedor de PostgreSQL del entorno integrado, sin tocar ninguna base preexistente.
const CONTENEDOR = 'ayacucho-003-validacion-postgres-1';
const entorno = { ...process.env, MSYS_NO_PATHCONV: '1' };
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: entorno });

let e: Entorno006;
let copia: Awaited<ReturnType<typeof baseAislada003>>;
beforeAll(async () => { e = await montar006({ worker: false }); }, 240000);
afterAll(async () => { try { await copia?.cerrar(); } finally { await e?.cerrar(); } }, 120000);

const huella = async (b: { url: string; nombre: string }, sql: string) => JSON.stringify(await consultar(b.url, b.nombre, sql));
type Estado = 'NO_APLICA' | 'PENDIENTE' | 'ENVIADO' | 'FALLIDO' | 'OMITIDO';
const columnas: Record<Estado, string> = {
  NO_APLICA: "'NO_APLICA', 0, NULL, NULL, NULL, NULL",
  PENDIENTE: "'PENDIENTE', 0, now(), NULL, NULL, NULL",
  ENVIADO: "'ENVIADO', 1, NULL, NULL, now(), NULL",
  FALLIDO: "'FALLIDO', 8, NULL, NULL, NULL, 'SMTP_NO_DISPONIBLE'",
  OMITIDO: "'OMITIDO', 0, NULL, NULL, NULL, 'SIN_CORREO'",
};

describe('T057 · respaldo completo de la base y restauración con avisos leídos y con entrega registrada', () => {
  test('los avisos sobreviven idénticos, la migración 012 queda registrada con su estructura y las garantías siguen activas', async () => {
    // Avisos reales de una contratación confirmada; uno de ellos se marca leído por la API.
    const c = await confirmada(comoEntorno005(e));
    const lista = await e.avisos(c.prestadorToken).expect(200);
    expect(lista.body.avisos.length).toBeGreaterThan(0);
    await e.leer(c.prestadorToken, lista.body.avisos[0].avisoId).expect(200);
    // Un aviso por cada estado de entrega (insertados como lo haría un defecto, igual que en la prueba de la migración).
    const estados: Estado[] = ['NO_APLICA', 'PENDIENTE', 'ENVIADO', 'FALLIDO', 'OMITIDO'];
    for (const estado of estados) {
      const cuenta = randomUUID(); const contratacion = randomUUID(); const solicitud = randomUUID();
      await e.db.query(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id, entrega_correo, intentos_entrega, proximo_intento_en, lease_hasta, enviado_en, motivo_entrega)
        VALUES ($1::uuid, 'CIERRE_SOLICITADO', $2::uuid, 'CIERRE_SOLICITADO:' || $3::uuid::text || ':' || $1::uuid::text, $3::uuid, ${columnas[estado]})`, [cuenta, solicitud, contratacion]);
    }

    const origen = { url: e.base.url, nombre: e.base.nombre };
    const leidos = Number((await consultar<{ n: number }>(origen.url, origen.nombre, 'SELECT count(*)::int AS n FROM avisos_negocio WHERE leido_en IS NOT NULL'))[0]!.n);
    const porEstado = await consultar(origen.url, origen.nombre, 'SELECT entrega_correo, count(*)::int AS n FROM avisos_negocio GROUP BY entrega_correo ORDER BY entrega_correo');
    expect(leidos).toBeGreaterThanOrEqual(1);
    expect(porEstado.map(f => f['entrega_correo'])).toEqual(expect.arrayContaining(['ENVIADO', 'FALLIDO', 'OMITIDO', 'PENDIENTE', 'NO_APLICA']));

    const usuario = docker('exec', CONTENEDOR, 'sh', '-c', 'echo $POSTGRES_USER').trim();
    const volcado = docker('exec', CONTENEDOR, 'pg_dump', '-U', usuario, '--no-owner', '--no-privileges', origen.nombre);
    expect(volcado).toContain('CREATE TABLE public.avisos_negocio ');
    expect(volcado).toContain('leido_en');
    copia = await baseAislada003();
    execFileSync('docker', ['exec', '-i', CONTENEDOR, 'psql', '-U', usuario, '-d', copia.nombre, '-v', 'ON_ERROR_STOP=1', '-q'], { input: volcado, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: entorno });
    const destino = { url: copia.url, nombre: copia.nombre };

    // Contenido idéntico fila a fila (todas las columnas) y los mismos recuentos de lectura y entrega.
    const sqlTabla = (tabla: string) => `SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, ',' ORDER BY x::text), '')) AS h FROM ${tabla} x`;
    for (const tabla of ['avisos_negocio', 'contrataciones', 'solicitudes']) expect([tabla, await huella(destino, sqlTabla(tabla))]).toEqual([tabla, await huella(origen, sqlTabla(tabla))]);
    expect(await consultar(destino.url, destino.nombre, 'SELECT entrega_correo, count(*)::int AS n FROM avisos_negocio GROUP BY entrega_correo ORDER BY entrega_correo')).toEqual(porEstado);
    expect(Number((await consultar<{ n: number }>(destino.url, destino.nombre, 'SELECT count(*)::int AS n FROM avisos_negocio WHERE leido_en IS NOT NULL'))[0]!.n)).toBe(leidos);

    // La migración 012 queda registrada (29 en total) y su estructura (índices y disparadores) es idéntica.
    const migraciones = await consultar<{ name: string }>(destino.url, destino.nombre, 'SELECT name FROM migrations ORDER BY id');
    expect(migraciones).toHaveLength(29);
    expect(migraciones[migraciones.length - 1]!.name).toMatch(/1796000000012$/);
    expect(await consultar(destino.url, destino.nombre, 'SELECT name FROM migrations ORDER BY id')).toEqual(await consultar(origen.url, origen.nombre, 'SELECT name FROM migrations ORDER BY id'));
    const estructura = "SELECT 'indice' AS k, indexname AS n, indexdef AS d FROM pg_indexes WHERE tablename = 'avisos_negocio' UNION ALL "
      + "SELECT 'disparador', tgname, tgenabled::text FROM pg_trigger WHERE NOT tgisinternal AND tgrelid = 'avisos_negocio'::regclass UNION ALL "
      + "SELECT 'restriccion', conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'avisos_negocio'::regclass ORDER BY 1, 2";
    const estructuraOrigen = await consultar(origen.url, origen.nombre, estructura);
    expect(estructuraOrigen.map(r => r['n'])).toEqual(expect.arrayContaining(['avisos_negocio_proteger', 'avisos_negocio_entrega_dominio', 'avisos_negocio_entrega_coherente']));
    expect(await consultar(destino.url, destino.nombre, estructura)).toEqual(estructuraOrigen);

    // Las garantías de la 006 siguen vigentes en la base restaurada.
    const leido = (await consultar<{ id: string }>(destino.url, destino.nombre, 'SELECT id FROM avisos_negocio WHERE leido_en IS NOT NULL LIMIT 1'))[0]!.id;
    const enviado = (await consultar<{ id: string }>(destino.url, destino.nombre, "SELECT id FROM avisos_negocio WHERE entrega_correo = 'ENVIADO' LIMIT 1"))[0]!.id;
    await expect(consultar(destino.url, destino.nombre, 'DELETE FROM avisos_negocio WHERE id = $1', [leido])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, 'UPDATE avisos_negocio SET leido_en = NULL WHERE id = $1', [leido])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, "UPDATE avisos_negocio SET tipo = 'SOLICITUD_CERRADA' WHERE id = $1", [leido])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, "UPDATE avisos_negocio SET entrega_correo = 'PENDIENTE', proximo_intento_en = now(), enviado_en = NULL WHERE id = $1", [enviado])).rejects.toThrow();
    // Y nada de lo anterior cambió el contenido restaurado.
    expect([await huella(destino, sqlTabla('avisos_negocio'))]).toEqual([await huella(origen, sqlTabla('avisos_negocio'))]);
  }, 240000);
});
