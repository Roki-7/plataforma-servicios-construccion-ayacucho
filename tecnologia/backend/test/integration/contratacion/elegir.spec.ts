import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, hora, montar004, relojControlable, type Entorno004 } from '../../soporte/contratacion/escenarios.js';
import { cuerpoDefinitiva } from '../../soporte/solicitudes-cotizaciones/entorno-http.js';

// Elegir una cotización (US1, FR-401 a FR-406) con la aplicación real y PostgreSQL real. Base descartable `ayacucho_003_test_*`.
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const avisosDe = async (contratacionId: string) => await e.db.query('SELECT tipo, cuenta_destinatario_id FROM avisos_negocio WHERE contratacion_id = $1 ORDER BY tipo', [contratacionId]) as { tipo: string; cuenta_destinatario_id: string }[];
const filaDe = async (sql: string, id: string) => (await e.db.query(sql, [id]) as Record<string, unknown>[])[0]!;

describe('elegir una cotización', () => {
  test('caso feliz: queda EN_CONFIRMACION con plazo de 24 h, la cotización bloqueada y la solicitud ABIERTA', async () => {
    const s = await escenario004(e);
    const r = await elegirDe(e, s, 'ana').expect(201);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toMatchObject({ solicitudId: s.solicitudId, cotizacionId: s.cotizaciones.ana!.cotizacionId, estado: 'EN_CONFIRMACION', rol: 'CLIENTE', version: 1, acciones: ['RETIRAR'], precioCentimos: 250000,
      prestadorId: s.cotizaciones.ana!.prestador.prestadorId, prestadorNombrePublico: 'Ana Albañil' });
    expect(new Date(r.body.fechaLimite).getTime() - reloj.ahora().getTime()).toBe(24 * hora);
    expect(JSON.stringify(r.body)).not.toMatch(/cuenta|correo|telefono|example\.invalid/i);
    expect(await filaDe('SELECT estado, version FROM solicitudes WHERE id = $1', s.solicitudId)).toMatchObject({ estado: 'ABIERTA' });
    expect(await filaDe('SELECT estado, seleccion_pendiente FROM cotizaciones WHERE id = $1', s.cotizaciones.ana!.cotizacionId)).toMatchObject({ estado: 'ACTIVA', seleccion_pendiente: true });
    const avisos = await avisosDe(r.body.contratacionId);
    expect(avisos).toEqual([{ tipo: 'SELECCION_RECIBIDA', cuenta_destinatario_id: s.cotizaciones.ana!.prestador.cuentaId }]);
  });

  test('la instantánea de términos es exacta e inmutable y el historial registra la creación', async () => {
    const s = await escenario004(e);
    const r = await elegirDe(e, s, 'ana').expect(201);
    const detalle = await e.contratacion(s.clienteToken, r.body.contratacionId).expect(200);
    expect(detalle.body.terminos).toMatchObject({ cotizacionId: s.cotizaciones.ana!.cotizacionId, versionCotizacion: 1, versionTrabajoSolicitud: s.versionTrabajo, moneda: 'PEN', precioCentimos: 250000, plazoDias: 6,
      alcance: 'Levantar el muro de ladrillo con acabado en cemento pulido.', condicionesPago: '50 % al iniciar y 50 % al entregar.', vigenteHasta: '2031-12-31T00:00:00.000Z' });
    const hist = await e.historial(s.clienteToken, r.body.contratacionId).expect(200);
    expect(hist.body.elementos).toEqual([expect.objectContaining({ desde: null, hacia: 'EN_CONFIRMACION', causa: null, actor: 'CLIENTE' })]);
  });

  test('el plazo es el menor entre 24 h y la vigencia de la cotización', async () => {
    const s = await escenario004(e, { cotizan: { ana: { vigenteHasta: new Date(reloj.ahora().getTime() + 3 * hora).toISOString() } } });
    const r = await elegirDe(e, s, 'ana').expect(201);
    expect(new Date(r.body.fechaLimite).getTime() - reloj.ahora().getTime()).toBe(3 * hora);
  });

  test('rechaza una cotización estimada (422 con el motivo)', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'ESTIMADA' } });
    const r = await elegirDe(e, s, 'ana').expect(422);
    expect(r.body).toMatchObject({ codigo: 'COTIZACION_NO_ACEPTABLE', detalles: [{ campo: 'cotizacionId', motivo: 'ESTIMADA' }] });
  });

  test('rechaza una cotización vencida, retirada o pendiente de revisión', async () => {
    const vencida = await escenario004(e, { cotizan: { ana: { vigenteHasta: new Date(reloj.ahora().getTime() + 2 * hora).toISOString() } } });
    reloj.avanzar(3 * hora);
    expect((await elegirDe(e, vencida, 'ana').expect(422)).body.detalles).toEqual([{ campo: 'cotizacionId', motivo: 'VENCIDA' }]);

    const retirada = await escenario004(e);
    await e.retirarCotizacion(retirada.cotizaciones.ana!.token, retirada.cotizaciones.ana!.cotizacionId, { versionCotizacion: retirada.cotizaciones.ana!.version }).expect(200);
    expect((await elegirDe(e, retirada, 'ana')).status).toBe(422);

    const revisar = await escenario004(e);
    await e.editar(revisar.clienteToken, revisar.solicitudId, { version: revisar.version, descripcion: 'Necesito levantar un muro de ladrillo de 4 x 2 m en el patio trasero.' }).expect(200);
    const r = await elegirDe(e, revisar, 'ana').expect(422);
    expect(r.body.detalles).toEqual([{ campo: 'cotizacionId', motivo: 'PENDIENTE_REVISION' }]);
  });

  test('rechaza una solicitud no abierta (409 SOLICITUD_NO_ABIERTA)', async () => {
    const s = await escenario004(e);
    const cerrada = await e.solicitud(s.clienteToken, s.solicitudId).expect(200);
    await e.cerrarSolicitud(s.clienteToken, s.solicitudId, { version: cerrada.body.version }).expect(200);
    expect((await elegirDe(e, s, 'ana').expect(409)).body.codigo).toBe('SOLICITUD_NO_ABIERTA');
  });

  test('rechaza una versión de cotización desactualizada (409 VERSION_DESACTUALIZADA)', async () => {
    const s = await escenario004(e);
    const ana = s.cotizaciones.ana!;
    await e.actualizarCotizacion(ana.token, ana.cotizacionId, { ...cuerpoDefinitiva(s.versionTrabajo, { precioCentimos: 240000 }), versionCotizacion: ana.version }).expect(201);
    const r = await elegirDe(e, s, 'ana').expect(409);
    expect(r.body.codigo).toBe('VERSION_DESACTUALIZADA');
  });

  test('con una contratación activa rechaza otra elección (409 CONTRATACION_ACTIVA_EXISTENTE) sin cambiar nada', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    await elegirDe(e, s, 'ana').expect(201);
    expect((await elegirDe(e, s, 'beto').expect(409)).body.codigo).toBe('CONTRATACION_ACTIVA_EXISTENTE');
    expect(await filaDe('SELECT seleccion_pendiente FROM cotizaciones WHERE id = $1', s.cotizaciones.beto!.cotizacionId)).toEqual({ seleccion_pendiente: false });
    expect(await filaDe('SELECT count(*)::int AS n FROM contrataciones WHERE solicitud_id = $1', s.solicitudId)).toEqual({ n: 1 });
  });

  test('quien no es el cliente dueño recibe 404 indistinguible; sin perfil de cliente, 403; sin sesión, 401', async () => {
    const s = await escenario004(e);
    const otro = await e.token(e.datos.clientes.clienteDos);
    const c = s.cotizaciones.ana!;
    const ajena = await e.elegir(otro, { cotizacionId: c.cotizacionId, versionCotizacion: c.version }).expect(404);
    const inexistente = await e.elegir(otro, { cotizacionId: '00000000-0000-4000-8000-0000000000ff', versionCotizacion: 1 }).expect(404);
    expect(ajena.body).toEqual(inexistente.body);
    expect((await e.elegir(c.token, { cotizacionId: c.cotizacionId, versionCotizacion: c.version }).expect(403)).body.codigo).toBe('SIN_PERMISO');
    await e.elegir(undefined, { cotizacionId: c.cotizacionId, versionCotizacion: c.version }).expect(401);
  });

  test('una cotización con selección pendiente no se modifica ni se retira (409 COTIZACION_BLOQUEADA)', async () => {
    const s = await escenario004(e);
    const ana = s.cotizaciones.ana!;
    await elegirDe(e, s, 'ana').expect(201);
    const actualizar = await e.actualizarCotizacion(ana.token, ana.cotizacionId, { ...cuerpoDefinitiva(s.versionTrabajo, { precioCentimos: 100 }), versionCotizacion: ana.version }).expect(409);
    expect(actualizar.body).toMatchObject({ codigo: 'COTIZACION_BLOQUEADA', detalles: [{ campo: 'cotizacionId', motivo: 'SELECCION_PENDIENTE' }] });
    const retirar = await e.retirarCotizacion(ana.token, ana.cotizacionId, { versionCotizacion: ana.version }).expect(409);
    expect(retirar.body.codigo).toBe('COTIZACION_BLOQUEADA');
    const vista = await e.cotizacion(ana.token, ana.cotizacionId).expect(200);
    expect(vista.body).toMatchObject({ estado: 'VIGENTE', seleccionPendiente: true, version: ana.version });
  });

  test('valida el cuerpo: sin propiedades extra y con versión entera', async () => {
    const s = await escenario004(e);
    const c = s.cotizaciones.ana!;
    expect((await e.elegir(s.clienteToken, { cotizacionId: c.cotizacionId, versionCotizacion: 0 }).expect(400)).body.codigo).toBe('DATOS_INVALIDOS');
    expect((await e.elegir(s.clienteToken, { cotizacionId: c.cotizacionId, versionCotizacion: 1, extra: true }).expect(400)).body.codigo).toBeDefined();
  });
});
