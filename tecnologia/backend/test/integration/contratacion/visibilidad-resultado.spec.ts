import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, montar004, type Entorno004 } from '../../soporte/contratacion/escenarios.js';

// T048 · FR-411 y FR-416: el resultado de la contratación es visible en las lecturas de la 003 para el autor y para el cliente, y una cotización seleccionada o no seleccionada
// rechaza su modificación y su retiro con un conflicto distinguible. Todo por la API HTTP real, con PostgreSQL real.
let e: Entorno004;
beforeAll(async () => { e = await montar004(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

interface CotizacionVista { cotizacionId: string; estado: string; seleccionPendiente: boolean; motivosNoAceptable: string[] }
const deLista = (cuerpo: { elementos: CotizacionVista[] }, id: string) => cuerpo.elementos.find(c => c.cotizacionId === id)!;

describe('resultado visible en las lecturas de la 003', () => {
  test('una selección pendiente se ve como tal para el cliente (recibidas) y para el autor (mis cotizaciones) y la cotización sigue ACTIVA', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    await elegirDe(e, s, 'ana').expect(201);
    const ana = s.cotizaciones.ana!; const beto = s.cotizaciones.beto!;
    const recibidas = (await e.cotizacionesDe(s.clienteToken, s.solicitudId).expect(200)).body;
    expect(deLista(recibidas, ana.cotizacionId)).toMatchObject({ estado: 'VIGENTE', seleccionPendiente: true });
    expect(deLista(recibidas, ana.cotizacionId).motivosNoAceptable).toContain('SELECCION_PENDIENTE');
    expect(deLista(recibidas, beto.cotizacionId)).toMatchObject({ seleccionPendiente: false });
    const mias = (await e.misCotizaciones(ana.token).expect(200)).body;
    expect(deLista(mias, ana.cotizacionId)).toMatchObject({ seleccionPendiente: true });
    expect((await e.cotizacion(ana.token, ana.cotizacionId).expect(200)).body).toMatchObject({ seleccionPendiente: true });
    expect((await e.solicitud(s.clienteToken, s.solicitudId).expect(200)).body.estado).toBe('ABIERTA');
  });

  test('al confirmar, la elegida es SELECCIONADA, las demás NO_SELECCIONADA y la solicitud CONTRATADA, visible para cliente, autores y en el filtro de la lista', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(200);
    const ana = s.cotizaciones.ana!; const beto = s.cotizaciones.beto!;

    const recibidas = (await e.cotizacionesDe(s.clienteToken, s.solicitudId).expect(200)).body;
    expect(deLista(recibidas, ana.cotizacionId)).toMatchObject({ estado: 'SELECCIONADA', seleccionPendiente: false });
    expect(deLista(recibidas, beto.cotizacionId)).toMatchObject({ estado: 'NO_SELECCIONADA', seleccionPendiente: false });
    expect(deLista((await e.misCotizaciones(ana.token).expect(200)).body, ana.cotizacionId).estado).toBe('SELECCIONADA');
    expect(deLista((await e.misCotizaciones(beto.token).expect(200)).body, beto.cotizacionId).estado).toBe('NO_SELECCIONADA');
    expect((await e.cotizacion(beto.token, beto.cotizacionId).expect(200)).body.estado).toBe('NO_SELECCIONADA');

    expect((await e.solicitud(s.clienteToken, s.solicitudId).expect(200)).body.estado).toBe('CONTRATADA');
    const filtradas = (await e.solicitudes(s.clienteToken, '?estado=CONTRATADA').expect(200)).body.elementos as { solicitudId: string; estado: string }[];
    expect(filtradas.map(x => x.solicitudId)).toContain(s.solicitudId);
    expect(filtradas.every(x => x.estado === 'CONTRATADA')).toBe(true);
    // El autor de una cotización de la solicitud también ve que está contratada.
    expect((await e.solicitud(beto.token, s.solicitudId).expect(200)).body.estado).toBe('CONTRATADA');
  });
});

describe('FR-411 · cotizaciones seleccionada y no seleccionada', () => {
  test('rechazan modificación y retiro con 409 COTIZACION_BLOQUEADA, sin cambiar nada', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(200);
    for (const quien of ['ana', 'beto'] as const) {
      const c = s.cotizaciones[quien]!;
      const antes = (await e.cotizacion(c.token, c.cotizacionId).expect(200)).body;
      const actualizar = await e.actualizarCotizacion(c.token, c.cotizacionId, { ...c.cuerpo, alcance: 'Intento de cambio después de la contratación.', versionCotizacion: antes.version });
      const retirar = await e.retirarCotizacion(c.token, c.cotizacionId, { versionCotizacion: antes.version });
      expect([quien, actualizar.status, actualizar.body.codigo]).toEqual([quien, 409, 'COTIZACION_BLOQUEADA']);
      expect([quien, retirar.status, retirar.body.codigo]).toEqual([quien, 409, 'COTIZACION_BLOQUEADA']);
      const despues = (await e.cotizacion(c.token, c.cotizacionId).expect(200)).body;
      expect([despues.estado, despues.version]).toEqual([antes.estado, antes.version]);
    }
  });
});
