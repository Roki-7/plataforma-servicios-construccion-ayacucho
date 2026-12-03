import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, montar005, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';
import { elegirDe } from '../../soporte/contratacion/escenarios.js';

// T029 · Solicitud COMPLETADA: de solo lectura por la API y por PostgreSQL, y sin contrataciones nuevas aunque haya carreras (FR-514, FR-515).
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];

async function completada() {
  const c = await conCierreSolicitado(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
  await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(200);
  return c;
}

describe('solicitud COMPLETADA por la API', () => {
  test('no se puede editar, cerrar, cotizar ni elegir y la lectura sigue disponible', async () => {
    const c = await completada();
    const sol = await e.solicitud(c.clienteToken, c.solicitudId).expect(200);
    expect(sol.body.estado).toBe('COMPLETADA');
    expect((await e.editar(c.clienteToken, c.solicitudId, { version: sol.body.version, descripcion: 'Otra descripción cualquiera de la obra.' }).expect(409)).body.codigo).toBe('SOLICITUD_NO_ABIERTA');
    expect((await e.cerrarSolicitud(c.clienteToken, c.solicitudId, { version: sol.body.version }).expect(409)).body.codigo).toBe('SOLICITUD_NO_ABIERTA');
    const beto = c.escenario.cotizaciones.beto!;
    const r = await e.cotizar(beto.token, c.solicitudId, beto.cuerpo);
    expect(r.status).toBeGreaterThanOrEqual(400); expect(r.status).toBeLessThan(500);
    expect([409, 404]).toContain((await elegirDe(e, c.escenario, 'beto')).status);
    expect((await filas('SELECT count(*)::int AS n FROM contrataciones WHERE solicitud_id = $1', c.solicitudId))[0]).toEqual({ n: 1 });
  });
});

describe('solicitud COMPLETADA en PostgreSQL', () => {
  test('rechaza cualquier UPDATE de estado o contenido, el DELETE y el regreso a un estado anterior', async () => {
    const c = await completada();
    for (const sql of ["UPDATE solicitudes SET estado = 'ABIERTA' WHERE id = $1", "UPDATE solicitudes SET estado = 'CERRADA', cerrada_en = now() WHERE id = $1", "UPDATE solicitudes SET estado = 'BORRADOR' WHERE id = $1", 'DELETE FROM solicitudes WHERE id = $1']) {
      await expect(e.db.query(sql, [c.solicitudId])).rejects.toThrow();
    }
    expect((await filas('SELECT estado FROM solicitudes WHERE id = $1', c.solicitudId))[0]).toEqual({ estado: 'COMPLETADA' });
  });
  test('no admite otra contratación sobre la solicitud ni una nueva transición de la finalizada', async () => {
    const c = await completada();
    await expect(e.db.query("UPDATE contrataciones SET estado = 'CIERRE_SOLICITADO' WHERE id = $1", [c.contratacionId])).rejects.toThrow();
    await expect(e.db.query("UPDATE contrataciones SET estado = 'CONFIRMADA' WHERE id = $1", [c.contratacionId])).rejects.toThrow();
    expect((await filas('SELECT estado FROM contrataciones WHERE id = $1', c.contratacionId))[0]).toEqual({ estado: 'FINALIZADA' });
  });
});

describe('carreras', () => {
  test('elegir otra cotización mientras se da la conformidad deja exactamente una contratación', async () => {
    const c = await conCierreSolicitado(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const [a, b] = await Promise.all([e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }), elegirDe(e, c.escenario, 'beto')]);
    expect(a.status).toBe(200); expect(b.status).toBe(409);
    expect((await filas('SELECT count(*)::int AS n FROM contrataciones WHERE solicitud_id = $1', c.solicitudId))[0]).toEqual({ n: 1 });
    expect((await filas('SELECT estado FROM solicitudes WHERE id = $1', c.solicitudId))[0]).toEqual({ estado: 'COMPLETADA' });
  });
});
