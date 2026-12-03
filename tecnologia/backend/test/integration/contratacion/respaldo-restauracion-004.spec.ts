import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, montar004, type Entorno004 } from '../../soporte/contratacion/escenarios.js';
import { baseAislada003 } from '../../soporte/solicitudes-cotizaciones/postgres.js';
import { consultar } from '../../soporte/solicitudes-cotizaciones/respaldo.js';

// R-004-03 · Las tablas de la 004 viven en la misma base que las de la 003 y el respaldo es un volcado completo de la base. Esta prueba demuestra, con PostgreSQL real, que ese volcado
// incluye las tablas de la 004 y que restaurarlo en una base nueva las deja idénticas fila a fila, con sus índices y disparadores y con las garantías de inmutabilidad intactas.
// No sustituye al ensayo de respaldo y restauración de la 003 (que sigue siendo el procedimiento operativo con puerta, objetos y Redis): solo cubre los datos de la 004.
// Origen y destino son bases descartables `ayacucho_003_test_*`; el volcado se hace dentro del contenedor de PostgreSQL del entorno integrado, sin tocar ninguna base preexistente.
const CONTENEDOR = 'ayacucho-003-validacion-postgres-1';
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });

let e: Entorno004;
let copia: Awaited<ReturnType<typeof baseAislada003>>;
beforeAll(async () => { e = await montar004(); }, 240000);
afterAll(async () => { try { await copia?.cerrar(); } finally { await e?.cerrar(); } }, 120000);

const huella = async (b: { url: string; nombre: string }, sql: string) => JSON.stringify(await consultar(b.url, b.nombre, sql));
const tablas = ['contrataciones', 'contrataciones_transiciones', 'cotizaciones', 'cotizaciones_versiones', 'solicitudes', 'avisos_negocio'];

describe('R-004-03 · respaldo completo de la base y restauración en una base nueva', () => {
  test('el volcado incluye las tablas de la 004 y la restauración las deja idénticas, con sus disparadores e índices, y las garantías de inmutabilidad siguen activas', async () => {
    // Una contratación en cada estado que se puede alcanzar sin reloj: confirmada, rechazada y pendiente.
    const confirmada = await escenario004(e, { cotizan: { ana: 'DEFINITIVA' } });
    const c1 = await elegirDe(e, confirmada, 'ana').expect(201);
    await e.confirmar(confirmada.cotizaciones.ana!.token, c1.body.contratacionId, { version: 1 }).expect(200);
    const rechazada = await escenario004(e, { cotizan: { ana: 'DEFINITIVA' } });
    const c2 = await elegirDe(e, rechazada, 'ana').expect(201);
    await e.rechazar(rechazada.cotizaciones.ana!.token, c2.body.contratacionId, { version: 1 }).expect(200);
    const pendiente = await escenario004(e, { cotizan: { ana: 'DEFINITIVA' } });
    const c3 = await elegirDe(e, pendiente, 'ana').expect(201);

    const origen = { url: e.base.url, nombre: e.base.nombre };
    const filas = await consultar<{ estado: string }>(origen.url, origen.nombre, 'SELECT estado FROM contrataciones ORDER BY estado');
    expect(filas.map(f => f.estado)).toEqual(['CONFIRMADA', 'EN_CONFIRMACION', 'RECHAZADA']);

    // Volcado completo de la base de origen y restauración en otra base descartable con la misma exigencia que un respaldo real (ON_ERROR_STOP).
    const usuario = docker('exec', CONTENEDOR, 'sh', '-c', 'echo $POSTGRES_USER').trim();
    const volcado = docker('exec', CONTENEDOR, 'pg_dump', '-U', usuario, '--no-owner', '--no-privileges', origen.nombre);
    expect(volcado).toContain('CREATE TABLE public.contrataciones ');
    expect(volcado).toContain('CREATE TABLE public.contrataciones_transiciones ');
    copia = await baseAislada003();
    execFileSync('docker', ['exec', '-i', CONTENEDOR, 'psql', '-U', usuario, '-d', copia.nombre, '-v', 'ON_ERROR_STOP=1', '-q'], { input: volcado, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
    const destino = { url: copia.url, nombre: copia.nombre };

    for (const tabla of tablas) {
      const sql = `SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, ',' ORDER BY x::text), '')) AS h FROM ${tabla} x`;
      expect([tabla, await huella(destino, sql)]).toEqual([tabla, await huella(origen, sql)]);
    }
    expect(Number((await consultar<{ n: number }>(destino.url, destino.nombre, 'SELECT count(*)::int AS n FROM contrataciones'))[0]!.n)).toBe(3);
    expect(Number((await consultar<{ n: number }>(destino.url, destino.nombre, 'SELECT count(*)::int AS n FROM contrataciones_transiciones'))[0]!.n)).toBe(5);   // 1 + 2 + 2
    const estructura = "SELECT 'indice' AS k, indexname AS n, indexdef AS d FROM pg_indexes WHERE tablename IN ('contrataciones','contrataciones_transiciones') UNION ALL "
      + "SELECT 'disparador', tgname, tgenabled::text FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('contrataciones'::regclass, 'contrataciones_transiciones'::regclass) ORDER BY 1, 2";
    const estructuraOrigen = await consultar(origen.url, origen.nombre, estructura);
    expect(estructuraOrigen.length).toBeGreaterThan(0);
    expect(await consultar(destino.url, destino.nombre, estructura)).toEqual(estructuraOrigen);
    expect(estructuraOrigen.map(r => r['n'])).toEqual(expect.arrayContaining([expect.stringMatching(/unica|activa/i)]));   // el índice único parcial de «una activa por solicitud»

    // Las garantías siguen vigentes en la base restaurada: sin borrado, estado terminal de solo lectura, una activa por solicitud.
    await expect(consultar(destino.url, destino.nombre, "DELETE FROM contrataciones WHERE id = $1", [c1.body.contratacionId])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, "UPDATE contrataciones SET estado = 'EN_CONFIRMACION' WHERE id = $1", [c1.body.contratacionId])).rejects.toThrow();
    await expect(consultar(destino.url, destino.nombre, 'DELETE FROM contrataciones_transiciones WHERE contratacion_id = $1', [c3.body.contratacionId])).rejects.toThrow();
    expect((await consultar<{ estado: string }>(destino.url, destino.nombre, 'SELECT estado FROM contrataciones WHERE id = $1', [c1.body.contratacionId]))[0]!.estado).toBe('CONFIRMADA');
  }, 240000);
});
