import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, hora, montar004, relojControlable, type Entorno004, type Escenario004 } from '../../soporte/contratacion/escenarios.js';

// PR09 · carreras de la 004 (FR-404, FR-420): la regla «una sola contratación activa por solicitud» y la resolución única de cada selección se sostienen bajo concurrencia.
// Cada ronda crea su propio escenario con la API real y lanza las peticiones a la vez, con claves de idempotencia distintas salvo donde se indica.
const RONDAS = 100; const SIMULTANEAS = 10;
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const activas = async (solicitudId: string) => (await filas("SELECT estado FROM contrataciones WHERE solicitud_id = $1 AND estado IN ('EN_CONFIRMACION','CONFIRMADA')", solicitudId)).length;
const pendientes = async (solicitudId: string) => (await filas('SELECT id FROM cotizaciones WHERE solicitud_id = $1 AND seleccion_pendiente', solicitudId)).length;
const codigos = (rs: { status: number; body: { codigo?: string } }[]) => rs.map(r => r.status === 201 || r.status === 200 ? String(r.status) : `${r.status}:${r.body.codigo}`).sort();

describe('elegir', () => {
  test(`${RONDAS} rondas × ${SIMULTANEAS} elecciones simultáneas de tres cotizaciones: exactamente una gana y no queda más de una selección pendiente`, async () => {
    const quienes = ['ana', 'beto', 'gema'] as const;
    for (let ronda = 0; ronda < RONDAS; ronda += 1) {
      const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA', gema: 'DEFINITIVA' } });
      const rs = await Promise.all(Array.from({ length: SIMULTANEAS }, (_, i) => elegirDe(e, s, quienes[i % 3]!)));
      const resultado = codigos(rs);
      expect([ronda, resultado.filter(c => c === '201').length]).toEqual([ronda, 1]);
      expect([ronda, resultado.filter(c => c !== '201' && c !== '409:CONTRATACION_ACTIVA_EXISTENTE')]).toEqual([ronda, []]);
      expect([ronda, await activas(s.solicitudId), await pendientes(s.solicitudId)]).toEqual([ronda, 1, 1]);
    }
  }, 600000);

  test('diez peticiones con la MISMA clave producen un único efecto y la misma respuesta', async () => {
    for (let ronda = 0; ronda < 10; ronda += 1) {
      const s = await escenario004(e);
      const clave = randomUUID();
      const rs = await Promise.all(Array.from({ length: SIMULTANEAS }, () => elegirDe(e, s, 'ana', clave)));
      const exitosas = rs.filter(r => r.status === 201);
      expect(exitosas.length).toBeGreaterThanOrEqual(1);
      expect(new Set(exitosas.map(r => r.body.contratacionId)).size).toBe(1);
      // Las que coincidieron con la primera en vuelo reciben el mismo resultado o un 409 de «en proceso», nunca un segundo efecto.
      expect(rs.filter(r => r.status !== 201).every(r => r.status === 409)).toBe(true);
      expect([await activas(s.solicitudId), (await filas('SELECT id FROM contrataciones WHERE solicitud_id = $1', s.solicitudId)).length]).toEqual([1, 1]);
    }
  }, 300000);
});

describe('resolver una selección', () => {
  test('confirmar, rechazar y retirar a la vez: una sola resolución, las demás reciben 409 SELECCION_NO_PENDIENTE y el historial queda coherente', async () => {
    for (let ronda = 0; ronda < 30; ronda += 1) {
      const s = await escenario004(e);
      const elegida = await elegirDe(e, s, 'ana').expect(201);
      const id = elegida.body.contratacionId;
      const rs = await Promise.all([
        e.confirmar(s.cotizaciones.ana!.token, id, { version: 1 }), e.rechazar(s.cotizaciones.ana!.token, id, { version: 1 }), e.retirar(s.clienteToken, id, { version: 1 }),
        e.confirmar(s.cotizaciones.ana!.token, id, { version: 1 }), e.retirar(s.clienteToken, id, { version: 1 }),
      ]);
      const ok = rs.filter(r => r.status === 200);
      expect([ronda, ok.length]).toEqual([ronda, 1]);
      expect(rs.filter(r => r.status !== 200).every(r => r.status === 409 && ['SELECCION_NO_PENDIENTE', 'VERSION_DESACTUALIZADA'].includes(r.body.codigo))).toBe(true);
      const [c] = await filas('SELECT estado FROM contrataciones WHERE id = $1', id) as { estado: string }[];
      expect(c!.estado).toBe(ok[0]!.body.estado);
      expect((await filas('SELECT id FROM contrataciones_transiciones WHERE contratacion_id = $1', id)).length).toBe(2);
      expect(await pendientes(s.solicitudId)).toBe(0);
      expect((await filas('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId))[0]).toEqual({ estado: c!.estado === 'CONFIRMADA' ? 'CONTRATADA' : 'ABIERTA' });
    }
  }, 300000);

  test('confirmar frente a editar o cerrar la solicitud: gana uno y el estado final es coherente en las dos órdenes posibles', async () => {
    for (let ronda = 0; ronda < 30; ronda += 1) {
      const s = await escenario004(e);
      const elegida = await elegirDe(e, s, 'ana').expect(201);
      const id = elegida.body.contratacionId;
      const cierra = ronda % 2 === 0;
      const [conf, otra] = await Promise.all([
        e.confirmar(s.cotizaciones.ana!.token, id, { version: 1 }),
        cierra ? e.cerrarSolicitud(s.clienteToken, s.solicitudId, { version: s.version }) : e.editar(s.clienteToken, s.solicitudId, { version: s.version, descripcion: `Cambio relevante de la ronda ${ronda} para el muro del patio.` }),
      ]);
      const estado = ((await filas('SELECT estado FROM contrataciones WHERE id = $1', id))[0] as { estado: string }).estado;
      const solicitud = ((await filas('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId))[0] as { estado: string }).estado;
      if (conf.status === 200) {
        // Confirmó primero: la solicitud quedó contratada y la edición o el cierre ya no proceden.
        expect([ronda, estado, solicitud, otra.status]).toEqual([ronda, 'CONFIRMADA', 'CONTRATADA', 409]);
      } else {
        // La edición o el cierre ganó y canceló la selección: no hay contratación confirmada ni solicitud contratada.
        expect([ronda, otra.status, conf.status, estado]).toEqual([ronda, 200, 409, 'CANCELADA']);
        expect(solicitud).toBe(cierra ? 'CERRADA' : 'ABIERTA');
      }
      expect([await activas(s.solicitudId), await pendientes(s.solicitudId)]).toEqual([conf.status === 200 ? 1 : 0, 0]);
    }
  }, 300000);

  test('vencer frente a confirmar en el límite del plazo: nunca quedan una confirmada y una vencida a la vez', async () => {
    for (let ronda = 0; ronda < 20; ronda += 1) {
      const s: Escenario004 = await escenario004(e);
      const elegida = await elegirDe(e, s, 'ana').expect(201);
      const id = elegida.body.contratacionId;
      reloj.avanzar(24 * hora - 1);
      const [conf] = await Promise.all([e.confirmar(s.cotizaciones.ana!.token, id, { version: 1 }), e.vencer()]);
      const estado = ((await filas('SELECT estado FROM contrataciones WHERE id = $1', id))[0] as { estado: string }).estado;
      expect([ronda, estado]).toEqual([ronda, conf.status === 200 ? 'CONFIRMADA' : estado]);
      expect(['CONFIRMADA', 'EN_CONFIRMACION', 'VENCIDA']).toContain(estado);
      reloj.avanzar(2);
      await e.vencer();
      const final = ((await filas('SELECT estado FROM contrataciones WHERE id = $1', id))[0] as { estado: string }).estado;
      expect(final).toBe(estado === 'CONFIRMADA' ? 'CONFIRMADA' : 'VENCIDA');
      expect(await pendientes(s.solicitudId)).toBe(0);
    }
  }, 300000);
});
