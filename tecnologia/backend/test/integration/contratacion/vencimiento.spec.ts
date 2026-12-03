import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, hora, montar004, relojControlable, type Entorno004 } from '../../soporte/contratacion/escenarios.js';
import { leerIntervaloDeVencimiento004, leerPlazoDeConfirmacion004 } from '../../../src/composicion/vencimiento-004.js';

// Vencimiento de selecciones (US2, FR-408) con reloj controlable. Cada prueba afirma sobre sus propias contrataciones.
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const fila = async (sql: string, ...p: unknown[]) => (await e.db.query(sql, p) as Record<string, unknown>[])[0]!;

describe('vencimiento periódico', () => {
  test('vence la selección pasada su fecha límite: libera la cotización, registra avisos a ambas partes y deja el historial del sistema', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    reloj.avanzar(24 * hora + 1000);
    await e.vencer();
    const id = elegida.body.contratacionId;
    expect(await fila('SELECT estado, version FROM contrataciones WHERE id = $1', id)).toEqual({ estado: 'VENCIDA', version: 2 });
    expect(await fila('SELECT estado, seleccion_pendiente FROM cotizaciones WHERE id = $1', s.cotizaciones.ana!.cotizacionId)).toEqual({ estado: 'ACTIVA', seleccion_pendiente: false });
    expect(await fila('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual({ estado: 'ABIERTA' });
    const avisos = await e.db.query("SELECT cuenta_destinatario_id FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'SELECCION_VENCIDA'", [id]) as { cuenta_destinatario_id: string }[];
    expect(avisos.map(a => a.cuenta_destinatario_id).sort()).toEqual([s.cliente.cuentaId, s.cotizaciones.ana!.prestador.cuentaId].sort());
    const hist = (await e.historial(s.clienteToken, id).expect(200)).body.elementos as { hacia: string; actor: string }[];
    expect(hist.map(t => `${t.hacia}:${t.actor}`)).toEqual(['EN_CONFIRMACION:CLIENTE', 'VENCIDA:SISTEMA']);
    expect((await e.confirmar(s.cotizaciones.ana!.token, id, { version: 1 }).expect(409)).body.codigo).toBe('SELECCION_VENCIDA');
  });

  test('es idempotente: dos ejecuciones simultáneas vencen cada selección una sola vez', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    reloj.avanzar(25 * hora);
    const [a, b] = await Promise.all([e.vencer(), e.vencer()]);
    expect(a.vencidas + b.vencidas).toBeGreaterThanOrEqual(1);
    expect(a.fallidas + b.fallidas).toBe(0);
    const id = elegida.body.contratacionId;
    expect(await fila('SELECT count(*)::int AS n FROM contrataciones_transiciones WHERE contratacion_id = $1 AND hacia = $2', id, 'VENCIDA')).toEqual({ n: 1 });
    expect(await fila("SELECT count(*)::int AS n FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'SELECCION_VENCIDA'", id)).toEqual({ n: 2 });
    expect(await e.vencer()).toEqual({ vencidas: 0, fallidas: 0 });
  });

  test('no toca las selecciones a tiempo ni las ya resueltas', async () => {
    const aTiempo = await escenario004(e);
    const resuelta = await escenario004(e);
    const pendiente = await elegirDe(e, aTiempo, 'ana').expect(201);
    const confirmada = await elegirDe(e, resuelta, 'ana').expect(201);
    await e.confirmar(resuelta.cotizaciones.ana!.token, confirmada.body.contratacionId, { version: 1 }).expect(200);
    reloj.avanzar(2 * hora);
    await e.vencer();
    expect(await fila('SELECT estado FROM contrataciones WHERE id = $1', pendiente.body.contratacionId)).toEqual({ estado: 'EN_CONFIRMACION' });
    expect(await fila('SELECT estado FROM contrataciones WHERE id = $1', confirmada.body.contratacionId)).toEqual({ estado: 'CONFIRMADA' });
    reloj.avanzar(30 * hora);
    await e.vencer();
    expect(await fila('SELECT estado FROM contrataciones WHERE id = $1', pendiente.body.contratacionId)).toEqual({ estado: 'VENCIDA' });
    expect(await fila('SELECT estado FROM contrataciones WHERE id = $1', confirmada.body.contratacionId)).toEqual({ estado: 'CONFIRMADA' });
  });

  test('una cotización liberada tras el vencimiento se puede elegir de nuevo si sigue vigente', async () => {
    const s = await escenario004(e);
    await elegirDe(e, s, 'ana').expect(201);
    reloj.avanzar(25 * hora);
    await e.vencer();
    await elegirDe(e, s, 'ana').expect(201);
  });
});

describe('configuración del proceso', () => {
  test('lee el intervalo y el plazo con límites y rechaza valores no válidos', () => {
    expect(leerIntervaloDeVencimiento004({})).toBe(60);
    expect(leerIntervaloDeVencimiento004({ CONTRATACION_VENCIMIENTO_SEGUNDOS: '15' })).toBe(15);
    for (const malo of ['0', '3601', 'abc', '1.5', '-1']) expect(() => leerIntervaloDeVencimiento004({ CONTRATACION_VENCIMIENTO_SEGUNDOS: malo })).toThrow();
    expect(leerPlazoDeConfirmacion004({})).toBe(24);
    expect(leerPlazoDeConfirmacion004({ CONTRATACION_PLAZO_CONFIRMACION_HORAS: '12' })).toBe(12);
    for (const malo of ['0', '25', 'x', '2.5']) expect(() => leerPlazoDeConfirmacion004({ CONTRATACION_PLAZO_CONFIRMACION_HORAS: malo })).toThrow();
  });
});
