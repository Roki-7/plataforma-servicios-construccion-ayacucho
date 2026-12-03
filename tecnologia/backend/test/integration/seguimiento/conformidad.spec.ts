import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, confirmada, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';
import { elegirDe } from '../../soporte/contratacion/escenarios.js';

// Conformidad y finalización (US3, FR-509, FR-510, FR-513 a FR-515) con la aplicación real y PostgreSQL real.
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];

describe('dar la conformidad', () => {
  test('sin observaciones: contratación FINALIZADA, solicitud COMPLETADA con su bitácora, aviso al prestador, y los términos siguen intactos', async () => {
    const c = await conCierreSolicitado(e);
    const antes = (await filas('SELECT * FROM contrataciones_terminos WHERE contratacion_id = $1', c.contratacionId))[0];
    const r = await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(200);
    expect(r.body).toMatchObject({ contratacionId: c.contratacionId, estado: 'FINALIZADA', version: c.version + 1 });
    expect(r.headers['cache-control']).toBe('no-store');
    expect((await filas('SELECT estado FROM solicitudes WHERE id = $1', c.solicitudId))[0]).toEqual({ estado: 'COMPLETADA' });
    expect(await filas("SELECT 1 FROM solicitudes_bitacora WHERE solicitud_id = $1 AND tipo = 'COMPLETADA'", c.solicitudId)).toHaveLength(1);
    const hist = await e.historial(c.clienteToken, c.contratacionId).expect(200);
    expect(hist.body.elementos.map((t: { hacia: string; actor: string }) => `${t.hacia}:${t.actor}`)).toEqual(['EN_CONFIRMACION:CLIENTE', 'CONFIRMADA:PRESTADOR', 'CIERRE_SOLICITADO:PRESTADOR', 'FINALIZADA:CLIENTE']);
    const avisos = await filas("SELECT cuenta_destinatario_id FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'CONTRATACION_FINALIZADA'", c.contratacionId);
    expect(avisos).toEqual([{ cuenta_destinatario_id: c.escenario.cotizaciones.ana!.prestador.cuentaId }]);
    expect((await filas('SELECT * FROM contrataciones_terminos WHERE contratacion_id = $1', c.contratacionId))[0]).toEqual(antes);
    const sol = await e.solicitud(c.clienteToken, c.solicitudId).expect(200);
    expect(sol.body.estado).toBe('COMPLETADA');
    const seg = await e.seguimiento(c.prestadorToken, c.contratacionId).expect(200);
    expect(seg.body).toMatchObject({ estado: 'FINALIZADA', acciones: [] });
    expect(seg.body.resumen.finalizadaEn).toEqual(expect.any(String));
  });

  test('con observaciones ATENDIDA y ninguna ABIERTA: se resuelven por CONFORMIDAD conservando su texto, su respuesta y su historial (D2)', async () => {
    const c = await conCierreSolicitado(e);
    const a = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(1) }).expect(201);
    const b = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(2) }).expect(201);
    const d = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(3) }).expect(201);
    await e.atender(c.prestadorToken, c.contratacionId, a.body.observacionId, { version: 1, texto: respuestaValida(1) }).expect(200);
    await e.atender(c.prestadorToken, c.contratacionId, b.body.observacionId, { version: 1, texto: respuestaValida(2) }).expect(200);
    await e.atender(c.prestadorToken, c.contratacionId, d.body.observacionId, { version: 1, texto: respuestaValida(3) }).expect(200);
    await e.resolver(c.clienteToken, c.contratacionId, d.body.observacionId, { version: 2 }).expect(200);
    await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(200);
    const seg = await e.seguimiento(c.clienteToken, c.contratacionId).expect(200);
    const porNumero = Object.fromEntries(seg.body.elementos.map((o: { numero: number }) => [o.numero, o]));
    expect(porNumero[1]).toMatchObject({ estado: 'RESUELTA', resolucion: 'CONFORMIDAD', texto: textoValido(1), respuesta: respuestaValida(1), version: 3 });
    expect(porNumero[2]).toMatchObject({ estado: 'RESUELTA', resolucion: 'CONFORMIDAD', texto: textoValido(2), respuesta: respuestaValida(2), version: 3 });
    expect(porNumero[3]).toMatchObject({ estado: 'RESUELTA', resolucion: 'CLIENTE', version: 3 });
    const f = await filas('SELECT numero, resuelta_en, resuelta_por_cuenta_id FROM seguimiento_observaciones WHERE contratacion_id = $1 ORDER BY numero', c.contratacionId);
    expect(f[0]!['resuelta_en']).toEqual(f[1]!['resuelta_en']);
    expect(f.every(x => x['resuelta_por_cuenta_id'] === c.escenario.cliente.cuentaId)).toBe(true);
    expect(seg.body.resumen).toMatchObject({ abiertas: 0, atendidas: 0, resueltas: 3, total: 3 });
  });

  test('con una observación ABIERTA: 409 OBSERVACIONES_ABIERTAS y no cambia nada', async () => {
    const c = await conCierreSolicitado(e);
    await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    expect((await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(409)).body.codigo).toBe('OBSERVACIONES_ABIERTAS');
    expect((await filas('SELECT estado FROM contrataciones WHERE id = $1', c.contratacionId))[0]).toEqual({ estado: 'CIERRE_SOLICITADO' });
    expect((await filas('SELECT estado FROM solicitudes WHERE id = $1', c.solicitudId))[0]).toEqual({ estado: 'CONTRATADA' });
    expect(await filas("SELECT 1 FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'CONTRATACION_FINALIZADA'", c.contratacionId)).toHaveLength(0);
  });

  test('estado incompatible (CONFIRMADA, ya FINALIZADA), versión desactualizada e idempotencia', async () => {
    const sinCierre = await confirmada(e);
    expect((await e.conformidad(sinCierre.clienteToken, sinCierre.contratacionId, { version: sinCierre.version }).expect(409)).body.codigo).toBe('ESTADO_INCOMPATIBLE');
    const c = await conCierreSolicitado(e);
    expect((await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version - 1 }).expect(409)).body.codigo).toBe('VERSION_DESACTUALIZADA');
    const clave = randomUUID();
    const a = await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }, clave).expect(200);
    const repetida = await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }, clave).expect(200);
    expect(repetida.body).toEqual(a.body);
    expect((await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version + 1 }).expect(409)).body.codigo).toBe('ESTADO_INCOMPATIBLE');
    expect((await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version + 3 }, clave).expect(409)).body.codigo).toBe('CLAVE_IDEMPOTENCIA_REUTILIZADA');
    expect(await filas("SELECT 1 FROM solicitudes_bitacora WHERE solicitud_id = $1 AND tipo = 'COMPLETADA'", c.solicitudId)).toHaveLength(1);
    expect(await filas("SELECT 1 FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'CONTRATACION_FINALIZADA'", c.contratacionId)).toHaveLength(1);
  });

  test('una vez FINALIZADA, registrar, atender o resolver responden 409 ESTADO_INCOMPATIBLE y nada se modifica', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(200);
    expect((await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(2) }).expect(409)).body.codigo).toBe('ESTADO_INCOMPATIBLE');
    expect((await e.resolver(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 3 }).expect(409)).body.codigo).toBe('ESTADO_INCOMPATIBLE');
    expect((await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version + 1 }).expect(409)).body.codigo).toBe('ESTADO_INCOMPATIBLE');
    expect(await filas('SELECT 1 FROM seguimiento_observaciones WHERE contratacion_id = $1', c.contratacionId)).toHaveLength(1);
  });

  test('el prestador, un ajeno y un usuario sin sesión no dan la conformidad: 403, 404 y 401', async () => {
    const c = await conCierreSolicitado(e);
    expect((await e.conformidad(c.prestadorToken, c.contratacionId, { version: c.version }).expect(403)).body.codigo).toBe('SIN_PERMISO');
    const ajeno = await e.token(e.datos.clientes.clienteDos);
    expect((await e.conformidad(ajeno, c.contratacionId, { version: c.version }).expect(404)).body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    await e.conformidad(undefined, c.contratacionId, { version: c.version }).expect(401);
    await e.conformidad(c.clienteToken, c.contratacionId, {}).expect(400);
  });

  test('una solicitud COMPLETADA es de solo lectura y no admite una contratación nueva ni otra elección (FR-514, FR-515)', async () => {
    const c = await conCierreSolicitado(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(200);
    const s = c.escenario;
    // La cotización de Beto quedó NO_SELECCIONADA; ni elegirla ni editar, cerrar o cotizar la solicitud es posible.
    expect((await elegirDe(e, s, 'beto').expect(409)).body.codigo).toMatch(/CONTRATACION_ACTIVA_EXISTENTE|SOLICITUD_NO_ABIERTA/);
    const sol = await e.solicitud(c.clienteToken, c.solicitudId).expect(200);
    expect((await e.editar(c.clienteToken, c.solicitudId, { version: sol.body.version, descripcion: 'Un cambio cualquiera de la descripción de la obra.' }).expect(409)).body.codigo).toBe('SOLICITUD_NO_ABIERTA');
    expect((await e.cerrarSolicitud(c.clienteToken, c.solicitudId, { version: sol.body.version }).expect(409)).body.codigo).toBe('SOLICITUD_NO_ABIERTA');
    // En PostgreSQL: ni siquiera una escritura directa puede crear otra contratación activa sobre la solicitud ni cambiar su estado.
    await expect(e.db.query("UPDATE solicitudes SET estado = 'ABIERTA' WHERE id = $1", [c.solicitudId])).rejects.toThrow();
    await expect(e.db.query("UPDATE solicitudes SET estado = 'CERRADA', cerrada_en = now() WHERE id = $1", [c.solicitudId])).rejects.toThrow();
  });
});
