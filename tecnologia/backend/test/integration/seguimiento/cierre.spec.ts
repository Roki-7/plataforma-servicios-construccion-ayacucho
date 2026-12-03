import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { confirmada, montar005, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// Solicitar el cierre (US1, FR-501, FR-502, FR-512) con la aplicación real y PostgreSQL real.
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];

describe('solicitar el cierre', () => {
  test('el prestador autor pasa la contratación confirmada a CIERRE_SOLICITADO con su transición y un aviso al cliente', async () => {
    const c = await confirmada(e);
    const r = await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }).expect(200);
    expect(r.body).toMatchObject({ contratacionId: c.contratacionId, estado: 'CIERRE_SOLICITADO', version: c.version + 1 });
    expect(r.headers['cache-control']).toBe('no-store');
    const hist = await e.historial(c.clienteToken, c.contratacionId).expect(200);
    expect(hist.body.elementos.map((t: { desde: string | null; hacia: string; actor: string }) => `${t.desde}>${t.hacia}:${t.actor}`)).toEqual(['null>EN_CONFIRMACION:CLIENTE', 'EN_CONFIRMACION>CONFIRMADA:PRESTADOR', 'CONFIRMADA>CIERRE_SOLICITADO:PRESTADOR']);
    const avisos = await filas("SELECT tipo, cuenta_destinatario_id FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'CIERRE_SOLICITADO'", c.contratacionId);
    expect(avisos).toEqual([{ tipo: 'CIERRE_SOLICITADO', cuenta_destinatario_id: c.escenario.cliente.cuentaId }]);
    // La contratación sigue ocupando la solicitud: no admite otra elección.
    expect((await filas('SELECT estado FROM solicitudes WHERE id = $1', c.solicitudId))[0]).toEqual({ estado: 'CONTRATADA' });
  });

  test('un estado distinto de CONFIRMADA responde 409 ESTADO_INCOMPATIBLE y no cambia nada (ya solicitado y en confirmación)', async () => {
    const c = await confirmada(e);
    await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }).expect(200);
    const dos = await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version + 1 }).expect(409);
    expect(dos.body.codigo).toBe('ESTADO_INCOMPATIBLE');
    expect(await filas("SELECT 1 FROM contrataciones_transiciones WHERE contratacion_id = $1 AND hacia = 'CIERRE_SOLICITADO'", c.contratacionId)).toHaveLength(1);
  });

  test('una versión desactualizada responde 409 VERSION_DESACTUALIZADA', async () => {
    const c = await confirmada(e);
    expect((await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version - 1 }).expect(409)).body.codigo).toBe('VERSION_DESACTUALIZADA');
  });

  test('la misma clave y los mismos datos devuelven el resultado original sin duplicar; otros datos con la misma clave, 409', async () => {
    const c = await confirmada(e);
    const clave = randomUUID();
    const a = await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }, clave).expect(200);
    const b = await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }, clave).expect(200);
    expect(b.body).toEqual(a.body);
    expect(await filas("SELECT 1 FROM contrataciones_transiciones WHERE contratacion_id = $1 AND hacia = 'CIERRE_SOLICITADO'", c.contratacionId)).toHaveLength(1);
    expect(await filas("SELECT 1 FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'CIERRE_SOLICITADO'", c.contratacionId)).toHaveLength(1);
    expect((await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version + 5 }, clave).expect(409)).body.codigo).toBe('CLAVE_IDEMPOTENCIA_REUTILIZADA');
  });

  test('el cliente recibe 403; un ajeno o una contratación inexistente, el mismo 404; sin sesión, 401; sin origen, 403', async () => {
    const c = await confirmada(e);
    expect((await e.solicitarCierre(c.clienteToken, c.contratacionId, { version: c.version }).expect(403)).body.codigo).toBe('SIN_PERMISO');
    const ajeno = await e.token(e.datos.clientes.clienteDos);
    const ajenoRespuesta = await e.solicitarCierre(ajeno, c.contratacionId, { version: c.version }).expect(404);
    const inexistente = await e.solicitarCierre(c.prestadorToken, randomUUID(), { version: 2 }).expect(404);
    expect(ajenoRespuesta.body).toEqual(inexistente.body);
    expect(ajenoRespuesta.body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    await e.solicitarCierre(undefined, c.contratacionId, { version: c.version }).expect(401);
    expect((await e.sinOrigen(c.prestadorToken, c.contratacionId)).status).toBe(400);
  });

  test('datos inválidos: versión ausente o no entera responde 400', async () => {
    const c = await confirmada(e);
    await e.solicitarCierre(c.prestadorToken, c.contratacionId, {}).expect(400);
    await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: 'dos' }).expect(400);
    await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: 2, extra: true }).expect(400);
  });

  test('dos solicitudes simultáneas de cierre: exactamente una tiene éxito', async () => {
    const c = await confirmada(e);
    const rs = await Promise.all([1, 2, 3, 4].map(() => e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version })));
    expect(rs.filter(r => r.status === 200)).toHaveLength(1);
    for (const r of rs.filter(x => x.status !== 200)) expect([409]).toContain(r.status);
    expect(await filas("SELECT 1 FROM contrataciones_transiciones WHERE contratacion_id = $1 AND hacia = 'CIERRE_SOLICITADO'", c.contratacionId)).toHaveLength(1);
  });
});
