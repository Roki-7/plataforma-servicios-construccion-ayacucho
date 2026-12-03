import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, hora, montar004, relojControlable, type Entorno004 } from '../../soporte/contratacion/escenarios.js';

// Confirmar y rechazar (US2, FR-407 a FR-410) con la aplicación real y PostgreSQL real.
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const fila = async (sql: string, ...p: unknown[]) => (await e.db.query(sql, p) as Record<string, unknown>[])[0]!;
const estadoCot = async (id: string) => (await fila('SELECT estado, seleccion_pendiente FROM cotizaciones WHERE id = $1', id)) as { estado: string; seleccion_pendiente: boolean };

describe('confirmar', () => {
  test('confirma con todos sus efectos atómicos: cotización seleccionada, las demás no seleccionadas (también vencidas), retiradas excluidas, solicitud contratada, historial y avisos', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA', gema: { vigenteHasta: new Date(reloj.ahora().getTime() + 2 * hora).toISOString() } } });
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    // Beto retira su cotización antes (queda RETIRADA) y la de Gema vence antes de confirmar (queda NO_SELECCIONADA igualmente).
    await e.retirarCotizacion(s.cotizaciones.beto!.token, s.cotizaciones.beto!.cotizacionId, { versionCotizacion: s.cotizaciones.beto!.version }).expect(200);
    reloj.avanzar(3 * hora);
    const r = await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: elegida.body.version }).expect(200);
    expect(r.body).toMatchObject({ estado: 'CONFIRMADA', rol: 'PRESTADOR', version: 2, acciones: [] });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(await estadoCot(s.cotizaciones.ana!.cotizacionId)).toEqual({ estado: 'SELECCIONADA', seleccion_pendiente: false });
    expect(await estadoCot(s.cotizaciones.beto!.cotizacionId)).toEqual({ estado: 'RETIRADA', seleccion_pendiente: false });
    expect(await estadoCot(s.cotizaciones.gema!.cotizacionId)).toEqual({ estado: 'NO_SELECCIONADA', seleccion_pendiente: false });
    expect(await fila('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual({ estado: 'CONTRATADA' });
    expect(await fila("SELECT count(*)::int AS n FROM solicitudes_bitacora WHERE solicitud_id = $1 AND tipo = 'CONTRATADA'", s.solicitudId)).toEqual({ n: 1 });
    const hist = await e.historial(s.clienteToken, elegida.body.contratacionId).expect(200);
    expect(hist.body.elementos.map((t: { hacia: string; actor: string }) => `${t.hacia}:${t.actor}`)).toEqual(['EN_CONFIRMACION:CLIENTE', 'CONFIRMADA:PRESTADOR']);
    const avisos = await e.db.query('SELECT tipo, cuenta_destinatario_id FROM avisos_negocio WHERE contratacion_id = $1 ORDER BY tipo, cuenta_destinatario_id', [elegida.body.contratacionId]) as { tipo: string; cuenta_destinatario_id: string }[];
    expect(avisos.map(a => a.tipo).sort()).toEqual(['CONTRATACION_CONFIRMADA', 'COTIZACION_NO_SELECCIONADA', 'SELECCION_RECIBIDA']);
    expect(avisos.find(a => a.tipo === 'CONTRATACION_CONFIRMADA')!.cuenta_destinatario_id).toBe(s.cliente.cuentaId);
    expect(avisos.find(a => a.tipo === 'COTIZACION_NO_SELECCIONADA')!.cuenta_destinatario_id).toBe(s.cotizaciones.gema!.prestador.cuentaId);
    // El resultado se ve en la 003: la solicitud ya no admite elegir, cotizar ni editar.
    expect((await elegirDe(e, s, 'gema').expect(409)).body.codigo).toBe('CONTRATACION_ACTIVA_EXISTENTE');
    const sol = await e.solicitud(s.clienteToken, s.solicitudId).expect(200);
    expect(sol.body.estado).toBe('CONTRATADA');
    expect((await e.editar(s.clienteToken, s.solicitudId, { version: sol.body.version, descripcion: 'Un cambio cualquiera de la descripción de la obra.' }).expect(409)).body.codigo).toBe('SOLICITUD_NO_ABIERTA');
    expect((await e.cerrarSolicitud(s.clienteToken, s.solicitudId, { version: sol.body.version }).expect(409)).body.codigo).toBe('SOLICITUD_NO_ABIERTA');
    const vista = await e.cotizacion(s.cotizaciones.ana!.token, s.cotizaciones.ana!.cotizacionId).expect(200);
    expect(vista.body).toMatchObject({ estado: 'SELECCIONADA', seleccionPendiente: false });
    expect((await e.cotizacion(s.cotizaciones.gema!.token, s.cotizaciones.gema!.cotizacionId).expect(200)).body.estado).toBe('NO_SELECCIONADA');
  });

  test('tras la fecha límite responde 409 SELECCION_VENCIDA y no cambia nada', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    reloj.avanzar(25 * hora);
    const r = await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(409);
    expect(r.body.codigo).toBe('SELECCION_VENCIDA');
    expect(await fila('SELECT estado FROM contrataciones WHERE id = $1', elegida.body.contratacionId)).toEqual({ estado: 'EN_CONFIRMACION' });
    expect(await fila('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual({ estado: 'ABIERTA' });
    expect((await e.rechazar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(409)).body.codigo).toBe('SELECCION_VENCIDA');
    expect((await e.retirar(s.clienteToken, elegida.body.contratacionId, { version: 1 }).expect(409)).body.codigo).toBe('SELECCION_VENCIDA');
    // La contratación sigue consultable y ya no ofrece acciones.
    expect((await e.contratacion(s.clienteToken, elegida.body.contratacionId).expect(200)).body.acciones).toEqual([]);
  });

  test('repetir con la misma clave devuelve lo mismo; con otra clave, 409 SELECCION_NO_PENDIENTE; no hay duplicados', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const clave = randomUUID();
    const primera = await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }, clave).expect(200);
    const repetida = await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }, clave).expect(200);
    expect(repetida.body).toEqual(primera.body);
    expect((await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(409)).body.codigo).toBe('SELECCION_NO_PENDIENTE');
    expect((await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 2 }).expect(409)).body.codigo).toBe('SELECCION_NO_PENDIENTE');
    expect(await fila('SELECT count(*)::int AS n FROM contrataciones_transiciones WHERE contratacion_id = $1', elegida.body.contratacionId)).toEqual({ n: 2 });
    expect(await fila('SELECT count(*)::int AS n FROM avisos_negocio WHERE contratacion_id = $1', elegida.body.contratacionId)).toEqual({ n: 2 });
  });

  test('solo el prestador autor responde: otra cuenta, 404; el cliente, 403; versión desactualizada, 409', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const id = elegida.body.contratacionId;
    expect((await e.confirmar(s.cotizaciones.beto!.token, id, { version: 1 }).expect(404)).body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    expect((await e.rechazar(s.cotizaciones.beto!.token, id, { version: 1 }).expect(404)).body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    expect((await e.confirmar(s.clienteToken, id, { version: 1 }).expect(403)).body.codigo).toBe('SIN_PERMISO');
    await e.confirmar(undefined, id, { version: 1 }).expect(401);
    expect((await e.confirmar(s.cotizaciones.ana!.token, id, { version: 7 }).expect(409)).body.codigo).toBe('VERSION_DESACTUALIZADA');
    expect((await e.confirmar(s.cotizaciones.ana!.token, '00000000-0000-4000-8000-0000000000ff', { version: 1 }).expect(404)).body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    expect(await fila('SELECT estado FROM contrataciones WHERE id = $1', id)).toEqual({ estado: 'EN_CONFIRMACION' });
  });
});

describe('rechazar', () => {
  test('deja la contratación RECHAZADA, libera la cotización y permite elegir de nuevo', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const r = await e.rechazar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(200);
    expect(r.body).toMatchObject({ estado: 'RECHAZADA', version: 2, acciones: [] });
    expect(await estadoCot(s.cotizaciones.ana!.cotizacionId)).toEqual({ estado: 'ACTIVA', seleccion_pendiente: false });
    expect(await fila('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual({ estado: 'ABIERTA' });
    const avisos = await e.db.query('SELECT tipo, cuenta_destinatario_id FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = $2', [elegida.body.contratacionId, 'SELECCION_RECHAZADA']) as { cuenta_destinatario_id: string }[];
    expect(avisos).toEqual([{ tipo: 'SELECCION_RECHAZADA', cuenta_destinatario_id: s.cliente.cuentaId }]);
    // La misma cotización (sigue vigente y elegible) y otra pueden elegirse de nuevo.
    expect((await e.cotizacion(s.cotizaciones.ana!.token, s.cotizaciones.ana!.cotizacionId).expect(200)).body).toMatchObject({ estado: 'VIGENTE', seleccionPendiente: false });
    await elegirDe(e, s, 'beto').expect(201);
    expect((await e.contrataciones(s.clienteToken, '?estado=RECHAZADA').expect(200)).body.total).toBeGreaterThanOrEqual(1);
  });

  test('una cotización rechazada que ya venció no vuelve a ser elegible', async () => {
    const s = await escenario004(e, { cotizan: { ana: { vigenteHasta: new Date(reloj.ahora().getTime() + 5 * hora).toISOString() } } });
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await e.rechazar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(200);
    reloj.avanzar(6 * hora);
    expect((await elegirDe(e, s, 'ana').expect(422)).body.detalles).toEqual([{ campo: 'cotizacionId', motivo: 'VENCIDA' }]);
  });
});
