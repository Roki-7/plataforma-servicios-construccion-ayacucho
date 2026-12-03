import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, confirmada, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// PR10 · idempotencia (FR-518) y atomicidad (FR-510, FR-519) del cierre, las observaciones y la conformidad con fallas inyectadas en PostgreSQL real.
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const una = async (sql: string, ...p: unknown[]) => (await filas(sql, ...p))[0]!;
/** Rastro completo de una contratación: lo que ninguna operación repetida o fallida puede alterar. */
const rastro = async (contratacionId: string, solicitudId: string) => ({
  contratacion: await una('SELECT estado, version FROM contrataciones WHERE id = $1', contratacionId),
  transiciones: (await una('SELECT count(*)::int AS n FROM contrataciones_transiciones WHERE contratacion_id = $1', contratacionId))['n'],
  avisos: (await una('SELECT count(*)::int AS n FROM avisos_negocio WHERE contratacion_id = $1', contratacionId))['n'],
  observaciones: await filas('SELECT id, estado, resolucion, version, respuesta FROM seguimiento_observaciones WHERE contratacion_id = $1 ORDER BY numero', contratacionId),
  solicitud: await una('SELECT estado, version FROM solicitudes WHERE id = $1', solicitudId),
  bitacora: (await una('SELECT count(*)::int AS n FROM solicitudes_bitacora WHERE solicitud_id = $1', solicitudId))['n'],
});

/** Instala un disparador que falla al insertar o actualizar `tabla` cuando se cumple `condicion`; lo retira siempre. */
async function conFalla(tabla: string, evento: 'INSERT' | 'UPDATE', condicion: string, trabajo: () => Promise<void>): Promise<void> {
  const nombre = `falla_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  await e.db.query(`CREATE FUNCTION ${nombre}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF ${condicion} THEN RAISE EXCEPTION 'fallo inyectado' USING ERRCODE = 'XX000'; END IF; RETURN NEW; END; $f$`);
  await e.db.query(`CREATE TRIGGER ${nombre} BEFORE ${evento} ON ${tabla} FOR EACH ROW EXECUTE FUNCTION ${nombre}()`);
  try { await trabajo(); } finally { await e.db.query(`DROP TRIGGER ${nombre} ON ${tabla}`); await e.db.query(`DROP FUNCTION ${nombre}()`); }
}

describe('idempotencia: repetir con la misma clave devuelve lo mismo y no duplica nada', () => {
  test('cierre, observación, respuesta, resolución y conformidad', async () => {
    const c = await confirmada(e);
    const paso = async (nombre: string, enviar: (clave: string) => ReturnType<typeof e.solicitarCierre>, esperado: number) => {
      const clave = randomUUID();
      const a = await enviar(clave).expect(esperado);
      const despues = await rastro(c.contratacionId, c.solicitudId);
      const b = await enviar(clave).expect(esperado);
      expect([nombre, b.body]).toEqual([nombre, a.body]);
      expect([nombre, await rastro(c.contratacionId, c.solicitudId)]).toEqual([nombre, despues]);
      return a;
    };
    await paso('cierre', k => e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }, k), 200);
    const o = await paso('observar', k => e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }, k), 201);
    await paso('atender', k => e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }, k), 200);
    await paso('resolver', k => e.resolver(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 2 }, k), 200);
    await paso('conformidad', k => e.conformidad(c.clienteToken, c.contratacionId, { version: c.version + 1 }, k), 200);
  });

  test('la misma clave con otro contenido es 409 CLAVE_IDEMPOTENCIA_REUTILIZADA y no cambia nada; la clave exige UUID', async () => {
    const c = await conCierreSolicitado(e);
    const clave = randomUUID();
    await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(1) }, clave).expect(201);
    const antes = await rastro(c.contratacionId, c.solicitudId);
    expect((await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(2) }, clave).expect(409)).body.codigo).toBe('CLAVE_IDEMPOTENCIA_REUTILIZADA');
    expect(await rastro(c.contratacionId, c.solicitudId)).toEqual(antes);
    expect((await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(3) }, 'no-es-uuid')).status).toBe(400);
    expect(await rastro(c.contratacionId, c.solicitudId)).toEqual(antes);
  });
});

describe('atomicidad: si cualquier escritura falla, no queda nada a medias y reintentar con la misma clave funciona', () => {
  test('cierre: falla al registrar el aviso o la transición', async () => {
    const casos: [string, 'INSERT' | 'UPDATE', string][] = [['avisos_negocio', 'INSERT', "NEW.tipo = 'CIERRE_SOLICITADO'"], ['contrataciones_transiciones', 'INSERT', "NEW.hacia = 'CIERRE_SOLICITADO'"],
      ['contrataciones', 'UPDATE', "NEW.estado = 'CIERRE_SOLICITADO'"]];
    for (const [tabla, evento, condicion] of casos) {
      const c = await confirmada(e);
      const antes = await rastro(c.contratacionId, c.solicitudId);
      const clave = randomUUID();
      await conFalla(tabla, evento, condicion, async () => { expect([tabla, (await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }, clave)).status]).toEqual([tabla, 503]); });
      expect([tabla, await rastro(c.contratacionId, c.solicitudId)]).toEqual([tabla, antes]);
      await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }, clave).expect(200);
    }
  });

  test('observar, atender y resolver: una falla al escribir la observación o el aviso lo deja todo como estaba', async () => {
    const c = await conCierreSolicitado(e);
    let antes = await rastro(c.contratacionId, c.solicitudId);
    await conFalla('avisos_negocio', 'INSERT', "NEW.tipo = 'OBSERVACION_REGISTRADA'", async () => { expect((await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() })).status).toBe(503); });
    await conFalla('seguimiento_observaciones', 'INSERT', 'TRUE', async () => { expect((await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() })).status).toBe(503); });
    expect(await rastro(c.contratacionId, c.solicitudId)).toEqual(antes);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    antes = await rastro(c.contratacionId, c.solicitudId);
    await conFalla('avisos_negocio', 'INSERT', "NEW.tipo = 'OBSERVACION_ATENDIDA'", async () => { expect((await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() })).status).toBe(503); });
    await conFalla('seguimiento_observaciones', 'UPDATE', "NEW.estado = 'ATENDIDA'", async () => { expect((await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() })).status).toBe(503); });
    expect(await rastro(c.contratacionId, c.solicitudId)).toEqual(antes);
    await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    antes = await rastro(c.contratacionId, c.solicitudId);
    await conFalla('seguimiento_observaciones', 'UPDATE', "NEW.estado = 'RESUELTA'", async () => { expect((await e.resolver(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 2 })).status).toBe(503); });
    expect(await rastro(c.contratacionId, c.solicitudId)).toEqual(antes);
  });

  test('conformidad: una falla tras cualquier paso (observaciones, transición, estado, bitácora de la solicitud o aviso) revierte contratación, solicitud, observaciones y avisos', async () => {
    const casos: [string, 'INSERT' | 'UPDATE', string][] = [
      ['seguimiento_observaciones', 'UPDATE', "NEW.resolucion = 'CONFORMIDAD'"],
      ['contrataciones_transiciones', 'INSERT', "NEW.hacia = 'FINALIZADA'"],
      ['contrataciones', 'UPDATE', "NEW.estado = 'FINALIZADA'"],
      ['solicitudes_bitacora', 'INSERT', "NEW.tipo = 'COMPLETADA'"],
      ['solicitudes', 'UPDATE', "NEW.estado = 'COMPLETADA'"],
      ['avisos_negocio', 'INSERT', "NEW.tipo = 'CONTRATACION_FINALIZADA'"],
    ];
    for (const [tabla, evento, condicion] of casos) {
      const c = await conCierreSolicitado(e);
      const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
      await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
      const antes = await rastro(c.contratacionId, c.solicitudId);
      const clave = randomUUID();
      await conFalla(tabla, evento, condicion, async () => { expect([tabla, (await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }, clave)).status]).toEqual([tabla, 503]); });
      // Ni FINALIZADA ni COMPLETADA ni observaciones resueltas ni aviso: nada a medias.
      expect([tabla, await rastro(c.contratacionId, c.solicitudId)]).toEqual([tabla, antes]);
      await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }, clave).expect(200);
      expect(await una('SELECT estado FROM contrataciones WHERE id = $1', c.contratacionId)).toEqual({ estado: 'FINALIZADA' });
      expect(await una('SELECT estado FROM solicitudes WHERE id = $1', c.solicitudId)).toEqual({ estado: 'COMPLETADA' });
    }
  });
});
