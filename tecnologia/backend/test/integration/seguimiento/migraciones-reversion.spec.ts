import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, confirmada, montar005, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// T009 · reversión de las migraciones 011 a 008 (con la 012 de la 006 revertida antes: sin avisos leídos ni entregas registradas) sin perder datos de la 003 y la 004, y negativa a revertir cuando existen datos nuevos. Usa una base descartable.
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const huella = async () => JSON.stringify(await filas(`SELECT 'c' AS t, md5(string_agg(x::text, ',' ORDER BY x::text)) AS h FROM contrataciones x UNION ALL SELECT 's', md5(string_agg(x::text, ',' ORDER BY x::text)) FROM solicitudes x
  UNION ALL SELECT 'a', md5(string_agg(x::text, ',' ORDER BY x::text)) FROM (SELECT cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id FROM avisos_negocio) x ORDER BY 1`));

/** La 006 no se revierte mientras haya lectura o entrega registradas. En estas bases descartables se normalizan los avisos para poder probar la reversión de la 005. */
const normalizarAvisos = async (q: (sql: string) => Promise<unknown>) => {
  await q('ALTER TABLE avisos_negocio DISABLE TRIGGER USER');
  await q("UPDATE avisos_negocio SET leido_en = NULL, entrega_correo = 'NO_APLICA', prioridad = 0, intentos_entrega = 0, proximo_intento_en = NULL, lease_hasta = NULL, enviado_en = NULL, recuperaciones = 0, motivo_entrega = NULL");
  await q('ALTER TABLE avisos_negocio ENABLE TRIGGER USER');
};

describe('reversión', () => {
  test('con datos nuevos (observación, cierre, finalización) la reversión se niega con un mensaje claro y no cambia nada', async () => {
    const c = await conCierreSolicitado(e);
    await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    const antes = await huella();
    await normalizarAvisos(sql => e.db.query(sql)); await e.db.undoLastMigration({ transaction: 'each' }); // la 012 (006) se revierte primero
    await expect(e.db.undoLastMigration({ transaction: 'each' })).rejects.toThrow(/observaciones registradas/);
    expect(await huella()).toEqual(antes);
  });

  test('sin datos nuevos se revierte y se reaplica en orden conservando íntegras las contrataciones y las solicitudes de la 004', async () => {
    // Una base descartable propia de esta prueba: la anterior ya tiene datos de la 005.
    const otro = await montar005();
    try {
      const q = (sql: string, ...p: unknown[]) => otro.db.query(sql, p) as Promise<Record<string, unknown>[]>;
      const c = await confirmada(otro);
      const antes = JSON.stringify(await q('SELECT * FROM contrataciones ORDER BY id'));
      await normalizarAvisos(sql => otro.db.query(sql));
      for (let i = 0; i < 5; i += 1) await otro.db.undoLastMigration({ transaction: 'each' });
      expect((await q("SELECT 1 FROM pg_tables WHERE tablename = 'seguimiento_observaciones'"))).toHaveLength(0);
      expect(JSON.stringify(await q('SELECT * FROM contrataciones ORDER BY id'))).toEqual(antes);
      // Con el estado anterior de la restricción, un estado de la 005 ya no es admisible.
      await expect(q("UPDATE contrataciones SET estado = 'CIERRE_SOLICITADO', version = version + 1 WHERE id = $1", c.contratacionId)).rejects.toThrow();
      expect((await otro.db.runMigrations({ transaction: 'each' })).map(m => m.name)).toEqual([expect.stringMatching(/1796000000008$/), expect.stringMatching(/1796000000009$/), expect.stringMatching(/1796000000010$/), expect.stringMatching(/1796000000011$/), expect.stringMatching(/1796000000012$/)]);
      expect(JSON.stringify(await q('SELECT * FROM contrataciones ORDER BY id'))).toEqual(antes);
      await otro.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }).expect(200);
    } finally { await otro.cerrar(); }
  }, 240000);
});
