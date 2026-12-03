import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, confirmada, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// T031 · Avisos de negocio de la 005: cuatro tipos, un destinatario cada uno, solo identificadores y en la misma transacción (FR-516).
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const avisosDe = (contratacionId: string) => filas('SELECT tipo, cuenta_destinatario_id FROM avisos_negocio WHERE contratacion_id = $1 ORDER BY creado_en, tipo', contratacionId);

describe('avisos del seguimiento', () => {
  test('cada paso registra un único aviso para la contraparte, con el tipo esperado', async () => {
    const c = await confirmada(e);
    const cliente = (await filas('SELECT cliente_cuenta_id AS id FROM contrataciones WHERE id = $1', c.contratacionId))[0]!['id'];
    const prestador = c.escenario.cotizaciones.ana!.prestador.cuentaId;
    await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }).expect(200);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    const tipos = (await avisosDe(c.contratacionId)).filter(a => /CIERRE_SOLICITADO|OBSERVACION_|CONTRATACION_FINALIZADA/.test(String(a['tipo'])));
    expect(tipos.map(a => `${a['tipo']}:${a['cuenta_destinatario_id'] === cliente ? 'CLIENTE' : a['cuenta_destinatario_id'] === prestador ? 'PRESTADOR' : '?'}`))
      .toEqual(['CIERRE_SOLICITADO:CLIENTE', 'OBSERVACION_REGISTRADA:PRESTADOR', 'OBSERVACION_ATENDIDA:CLIENTE']);
  });
  test('la conformidad avisa al prestador de la finalización y solo hay un aviso por cada tipo', async () => {
    const c = await conCierreSolicitado(e);
    await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(200);
    const a = await avisosDe(c.contratacionId);
    expect(a.filter(x => x['tipo'] === 'CONTRATACION_FINALIZADA')).toEqual([{ tipo: 'CONTRATACION_FINALIZADA', cuenta_destinatario_id: c.escenario.cotizaciones.ana!.prestador.cuentaId }]);
    expect(a.filter(x => x['tipo'] === 'CIERRE_SOLICITADO')).toHaveLength(1);
  });
  test('un reintento idempotente no duplica el aviso', async () => {
    const c = await confirmada(e);
    const clave = 'clave-avisos-' + c.contratacionId;
    await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }, clave).expect(200);
    await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }, clave).expect(200);
    expect((await avisosDe(c.contratacionId)).filter(x => x['tipo'] === 'CIERRE_SOLICITADO')).toHaveLength(1);
  });
  test('los avisos guardan solo identificadores: ningún texto de observación ni de respuesta', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(7) }).expect(201);
    await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida(7) }).expect(200);
    const volcado = JSON.stringify(await filas('SELECT * FROM avisos_negocio WHERE contratacion_id = $1', c.contratacionId));
    expect(volcado).not.toContain('muro norte'); expect(volcado).not.toContain('acabado');
    const columnas = (await filas("SELECT column_name FROM information_schema.columns WHERE table_name = 'avisos_negocio'")).map(f => String(f['column_name']));
    expect(columnas.filter(n => /texto|mensaje|descripcion|cuerpo/.test(n))).toEqual([]);
  });
  test('un aviso rechazado deshace la operación completa (atomicidad)', async () => {
    const c = await confirmada(e);
    await e.db.query("CREATE OR REPLACE FUNCTION fallar_aviso_t031() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'falla simulada'; END $$ LANGUAGE plpgsql");
    await e.db.query("CREATE TRIGGER fallar_aviso_t031 BEFORE INSERT ON avisos_negocio FOR EACH ROW WHEN (NEW.tipo = 'CIERRE_SOLICITADO' AND NEW.contratacion_id = '" + c.contratacionId + "') EXECUTE FUNCTION fallar_aviso_t031()");
    try {
      expect((await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version })).status).toBeGreaterThanOrEqual(500);
    } finally {
      await e.db.query('DROP TRIGGER fallar_aviso_t031 ON avisos_negocio'); await e.db.query('DROP FUNCTION fallar_aviso_t031()');
    }
    expect((await filas('SELECT estado FROM contrataciones WHERE id = $1', c.contratacionId))[0]).toEqual({ estado: 'CONFIRMADA' });
    expect((await avisosDe(c.contratacionId)).filter(x => x['tipo'] === 'CIERRE_SOLICITADO')).toHaveLength(0);
  });
});
