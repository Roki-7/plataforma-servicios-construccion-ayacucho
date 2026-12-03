import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { baseAislada003 } from '../../soporte/solicitudes-cotizaciones/postgres.js';
import { consultar } from '../../soporte/solicitudes-cotizaciones/respaldo.js';
import { conCierreSolicitado, confirmada, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// R-005-03 · Las tablas de la 005 viven en la misma base que las de la 003 y la 004 y el respaldo es un volcado completo de la base. Esta prueba demuestra, con PostgreSQL real, que ese
// volcado incluye `seguimiento_observaciones`, el cierre y la conformidad, y que restaurarlo en una base nueva deja todo idéntico fila a fila, con sus índices y disparadores y con las
// garantías de inmutabilidad intactas (sin borrado, sin reescritura del texto original, sin reapertura). Origen y destino son bases descartables `ayacucho_003_test_*`; el volcado se hace
// dentro del contenedor de PostgreSQL del entorno integrado, sin tocar ninguna base preexistente.
const CONTENEDOR = 'ayacucho-003-validacion-postgres-1';
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });

let e: Entorno005;
let copia: Awaited<ReturnType<typeof baseAislada003>>;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { try { await copia?.cerrar(); } finally { await e?.cerrar(); } }, 120000);

const huella = async (b: { url: string; nombre: string }, sql: string) => JSON.stringify(await consultar(b.url, b.nombre, sql));
const tablas = ['contrataciones', 'contrataciones_transiciones', 'seguimiento_observaciones', 'solicitudes', 'solicitudes_bitacora', 'avisos_negocio'];

describe('R-005-03 · respaldo completo de la base y restauración en una base nueva', () => {
  test('el volcado incluye las tablas de la 005 y la restauración las deja idénticas, con sus disparadores e índices, y las garantías siguen activas', async () => {
    const finalizada = await conCierreSolicitado(e);
    const o1 = await e.observar(finalizada.clienteToken, finalizada.contratacionId, { texto: textoValido(1) }).expect(201);
    await e.atender(finalizada.prestadorToken, finalizada.contratacionId, o1.body.observacionId, { version: 1, texto: respuestaValida(1) }).expect(200);
    await e.conformidad(finalizada.clienteToken, finalizada.contratacionId, { version: finalizada.version }).expect(200);
    const revision = await conCierreSolicitado(e);
    await e.observar(revision.clienteToken, revision.contratacionId, { texto: textoValido(2) }).expect(201);
    await confirmada(e);

    const origen = { url: e.base.url, nombre: e.base.nombre };
    const estados = await consultar<{ estado: string }>(origen.url, origen.nombre, 'SELECT estado FROM contrataciones ORDER BY estado');
    expect(estados.map(f => f.estado)).toEqual(['CIERRE_SOLICITADO', 'CONFIRMADA', 'FINALIZADA']);

    const usuario = docker('exec', CONTENEDOR, 'sh', '-c', 'echo $POSTGRES_USER').trim();
    const volcado = docker('exec', CONTENEDOR, 'pg_dump', '-U', usuario, '--no-owner', '--no-privileges', origen.nombre);
    expect(volcado).toContain('CREATE TABLE public.seguimiento_observaciones ');
    copia = await baseAislada003();
    execFileSync('docker', ['exec', '-i', CONTENEDOR, 'psql', '-U', usuario, '-d', copia.nombre, '-v', 'ON_ERROR_STOP=1', '-q'], { input: volcado, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
    const destino = { url: copia.url, nombre: copia.nombre };

    for (const tabla of tablas) {
      const sql = `SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, ',' ORDER BY x::text), '')) AS h FROM ${tabla} x`;
      expect([tabla, await huella(destino, sql)]).toEqual([tabla, await huella(origen, sql)]);
    }
    expect(Number((await consultar<{ n: number }>(destino.url, destino.nombre, 'SELECT count(*)::int AS n FROM seguimiento_observaciones'))[0]!.n)).toBe(2);
    expect((await consultar<{ estado: string; resolucion: string | null }>(destino.url, destino.nombre, 'SELECT estado, resolucion FROM seguimiento_observaciones WHERE contratacion_id = $1', [finalizada.contratacionId]))[0])
      .toEqual({ estado: 'RESUELTA', resolucion: 'CONFORMIDAD' });
    const estructura = "SELECT 'indice' AS k, indexname AS n, indexdef AS d FROM pg_indexes WHERE tablename IN ('contrataciones','contrataciones_transiciones','seguimiento_observaciones') UNION ALL "
      + "SELECT 'disparador', tgname, tgenabled::text FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('contrataciones'::regclass, 'contrataciones_transiciones'::regclass, 'seguimiento_observaciones'::regclass, 'solicitudes'::regclass) ORDER BY 1, 2";
    const estructuraOrigen = await consultar(origen.url, origen.nombre, estructura);
    expect(estructuraOrigen.map(r => r['n'])).toEqual(expect.arrayContaining(['seguimiento_observaciones_al_modificar', 'seguimiento_observaciones_al_insertar', 'contrataciones_cierre_pendiente']));
    expect(await consultar(destino.url, destino.nombre, estructura)).toEqual(estructuraOrigen);

    // Las garantías siguen vigentes en la base restaurada.
    const oid = (await consultar<{ id: string }>(destino.url, destino.nombre, 'SELECT id FROM seguimiento_observaciones WHERE contratacion_id = $1', [finalizada.contratacionId]))[0]!.id;
    await expect(consultar(destino.url, destino.nombre, 'DELETE FROM seguimiento_observaciones WHERE id = $1', [oid])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, "UPDATE seguimiento_observaciones SET texto = 'Texto reescrito después de la conformidad' WHERE id = $1", [oid])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, "UPDATE seguimiento_observaciones SET estado = 'ABIERTA', version = version + 1 WHERE id = $1", [oid])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, "UPDATE contrataciones SET estado = 'CIERRE_SOLICITADO' WHERE id = $1", [finalizada.contratacionId])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, 'DELETE FROM contrataciones_transiciones WHERE contratacion_id = $1', [finalizada.contratacionId])).rejects.toThrow();
    expect((await consultar<{ estado: string }>(destino.url, destino.nombre, 'SELECT estado FROM solicitudes WHERE id = $1', [finalizada.solicitudId]))[0]!.estado).toBe('COMPLETADA');
  }, 240000);
});
