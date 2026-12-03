import { describe, expect, test } from '@jest/globals';
import {
  accionesPermitidas, calcularFechaLimite, dentroDePlazo, exigirDentroDePlazo, exigirPendiente, motivosDeNoElegibilidad, puedeTransicionar, transicionar, type Contratacion,
} from '../../../src/modulos/contrataciones/dominio/contratacion.js';
import {
  causasDeCancelacion, estadosActivos, estadosDeContratacion, estadosTerminales, plazoMaximoDeConfirmacionHoras, transicionesPermitidas, type EstadoContratacion,
} from '../../../src/modulos/contrataciones/dominio/estados.js';
import { ErrorAplicacion } from '../../../src/compartido/dominio/errores.js';

// T017 y PR11: reglas puras del dominio de Contrataciones, sin base de datos ni reloj real.
const hora = 3_600_000;
const t0 = new Date('2031-03-01T10:00:00.000Z');
const base: Contratacion = {
  id: '11111111-1111-4111-8111-111111111111', solicitudId: '22222222-2222-4222-8222-222222222222', cotizacionId: '33333333-3333-4333-8333-333333333333',
  clienteCuentaId: '44444444-4444-4444-8444-444444444444', prestadorId: '55555555-5555-4555-8555-555555555555', prestadorCuentaId: '66666666-6666-4666-8666-666666666666',
  estado: 'EN_CONFIRMACION', causa: null, fechaLimite: new Date(t0.getTime() + 24 * hora), version: 1, creadaEn: t0, actualizadaEn: t0,
};
const codigoDe = (f: () => unknown): string | undefined => { try { f(); } catch (e) { return e instanceof ErrorAplicacion ? e.codigo : `otro:${String(e)}`; } return undefined; };

describe('fecha límite (D-04)', () => {
  test('es la menor entre 24 horas y la vigencia de la cotización', () => {
    expect(calcularFechaLimite(t0, new Date(t0.getTime() + 72 * hora))).toEqual(new Date(t0.getTime() + 24 * hora));
    expect(calcularFechaLimite(t0, new Date(t0.getTime() + 5 * hora))).toEqual(new Date(t0.getTime() + 5 * hora));
    expect(calcularFechaLimite(t0, new Date(t0.getTime() + 24 * hora))).toEqual(new Date(t0.getTime() + 24 * hora));
    expect(calcularFechaLimite(t0, new Date(t0.getTime() + 72 * hora), 12)).toEqual(new Date(t0.getTime() + 12 * hora));
  });
  test('una cotización vencida o que vence ahora no se puede elegir (VENCIDA)', () => {
    for (const vigencia of [t0, new Date(t0.getTime() - 1), new Date(t0.getTime() - 10 * hora)]) {
      const e = (() => { try { calcularFechaLimite(t0, vigencia); } catch (x) { return x as ErrorAplicacion & { detalles?: unknown }; } return undefined; })();
      expect(e).toBeInstanceOf(ErrorAplicacion);
      expect(e!.http).toBe(422);
    }
  });
  test('el plazo configurado debe estar entre 1 y 24 horas', () => {
    for (const malo of [0, -1, 25, 24.0001 * 1, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => calcularFechaLimite(t0, new Date(t0.getTime() + 99 * hora), malo)).toThrow(RangeError);
    expect(plazoMaximoDeConfirmacionHoras).toBe(24);
    for (const bueno of [1, 12, 24]) expect(() => calcularFechaLimite(t0, new Date(t0.getTime() + 99 * hora), bueno)).not.toThrow();
  });
  test('se puede responder hasta la fecha límite inclusive y no después', () => {
    expect(dentroDePlazo(base.fechaLimite, base.fechaLimite)).toBe(true);
    expect(dentroDePlazo(base.fechaLimite, new Date(base.fechaLimite.getTime() + 1))).toBe(false);
    expect(dentroDePlazo(base.fechaLimite, t0)).toBe(true);
  });
});

describe('acciones permitidas por papel, estado y hora', () => {
  test('en confirmación y a tiempo: el prestador confirma o rechaza; el cliente retira', () => {
    expect(accionesPermitidas('EN_CONFIRMACION', 'PRESTADOR', base.fechaLimite, t0)).toEqual(['CONFIRMAR', 'RECHAZAR']);
    expect(accionesPermitidas('EN_CONFIRMACION', 'CLIENTE', base.fechaLimite, t0)).toEqual(['RETIRAR']);
  });
  test('pasada la fecha límite no hay acciones aunque el proceso periódico aún no la haya vencido', () => {
    const tarde = new Date(base.fechaLimite.getTime() + 1);
    for (const rol of ['CLIENTE', 'PRESTADOR'] as const) expect(accionesPermitidas('EN_CONFIRMACION', rol, base.fechaLimite, tarde)).toEqual([]);
  });
  test('ningún estado resuelto ofrece acciones a ningún papel', () => {
    for (const estado of estadosDeContratacion.filter(e => e !== 'EN_CONFIRMACION')) for (const rol of ['CLIENTE', 'PRESTADOR'] as const)
      expect([estado, rol, accionesPermitidas(estado, rol, base.fechaLimite, t0)]).toEqual([estado, rol, []]);
  });
});

describe('PR11 · matriz estado × estado destino', () => {
  test('la matriz de transiciones es exactamente la aprobada (004 + 005): EN_CONFIRMACION → CONFIRMADA|RECHAZADA|VENCIDA|CANCELADA, CONFIRMADA → CIERRE_SOLICITADO → FINALIZADA', () => {
    for (const desde of estadosDeContratacion) for (const hacia of estadosDeContratacion) {
      const esperado = (desde === 'EN_CONFIRMACION' && ['CONFIRMADA', 'RECHAZADA', 'VENCIDA', 'CANCELADA'].includes(hacia)) || (desde === 'CONFIRMADA' && hacia === 'CIERRE_SOLICITADO') || (desde === 'CIERRE_SOLICITADO' && hacia === 'FINALIZADA');
      expect([desde, hacia, puedeTransicionar(desde, hacia)]).toEqual([desde, hacia, esperado]);
    }
    for (const terminal of estadosTerminales) expect(transicionesPermitidas[terminal]).toEqual([]);
  });
  test('las transiciones prohibidas se rechazan con SELECCION_NO_PENDIENTE y no devuelven un estado nuevo', () => {
    for (const desde of estadosDeContratacion) for (const hacia of estadosDeContratacion) {
      if (puedeTransicionar(desde, hacia)) continue;
      const causa = hacia === 'CANCELADA' ? 'SELECCION_RETIRADA' as const : null;
      expect([desde, hacia, codigoDe(() => transicionar({ ...base, estado: desde }, hacia, t0, causa))]).toEqual([desde, hacia, 'SELECCION_NO_PENDIENTE']);
    }
  });
  test('una transición permitida avanza la versión, fija la causa y no muta la original', () => {
    const copia = JSON.stringify(base);
    for (const hacia of ['CONFIRMADA', 'RECHAZADA', 'VENCIDA'] as const) {
      const r = transicionar(base, hacia, new Date(t0.getTime() + hora));
      expect(r).toMatchObject({ estado: hacia, causa: null, version: 2, actualizadaEn: new Date(t0.getTime() + hora) });
    }
    for (const causa of causasDeCancelacion) expect(transicionar(base, 'CANCELADA', t0, causa)).toMatchObject({ estado: 'CANCELADA', causa, version: 2 });
    expect(JSON.stringify(base)).toBe(copia);
  });
  test('la causa solo acompaña a la cancelación: cancelar sin causa o resolver con causa es un error de programación', () => {
    expect(() => transicionar(base, 'CANCELADA', t0, null)).toThrow(TypeError);
    for (const hacia of ['CONFIRMADA', 'RECHAZADA', 'VENCIDA'] as const) expect(() => transicionar(base, hacia, t0, 'SELECCION_RETIRADA')).toThrow(TypeError);
  });
  test('solo EN_CONFIRMACION y CONFIRMADA ocupan la solicitud (una sola contratación activa)', () => {
    expect(estadosActivos).toEqual(expect.arrayContaining(['EN_CONFIRMACION', 'CONFIRMADA']));
    for (const libre of ['RECHAZADA', 'VENCIDA', 'CANCELADA'] as EstadoContratacion[]) expect(estadosActivos).not.toContain(libre);
  });
});

describe('exigir pendiente y plazo', () => {
  test('una selección resuelta responde SELECCION_NO_PENDIENTE; una vencida o fuera de plazo, SELECCION_VENCIDA', () => {
    for (const estado of ['CONFIRMADA', 'RECHAZADA', 'CANCELADA'] as const) expect(codigoDe(() => exigirPendiente({ estado }))).toBe('SELECCION_NO_PENDIENTE');
    expect(codigoDe(() => exigirPendiente({ estado: 'EN_CONFIRMACION' }))).toBeUndefined();
    expect(codigoDe(() => exigirDentroDePlazo({ estado: 'VENCIDA', fechaLimite: base.fechaLimite }, t0))).toBe('SELECCION_VENCIDA');
    expect(codigoDe(() => exigirDentroDePlazo(base, new Date(base.fechaLimite.getTime() + 1)))).toBe('SELECCION_VENCIDA');
    expect(codigoDe(() => exigirDentroDePlazo(base, base.fechaLimite))).toBeUndefined();
    expect(codigoDe(() => exigirDentroDePlazo({ estado: 'CONFIRMADA', fechaLimite: base.fechaLimite }, t0))).toBe('SELECCION_NO_PENDIENTE');
  });
});

describe('elegibilidad de la cotización (S-1)', () => {
  test('solo una definitiva sin motivos de no aceptabilidad es elegible', () => {
    expect(motivosDeNoElegibilidad({ tipo: 'DEFINITIVA', motivosNoAceptable: [] })).toEqual([]);
    expect(motivosDeNoElegibilidad({ tipo: 'ESTIMADA', motivosNoAceptable: [] })).toEqual(['ESTIMADA']);
    expect(motivosDeNoElegibilidad({ tipo: 'DEFINITIVA', motivosNoAceptable: ['VENCIDA', 'PENDIENTE_REVISION'] })).toEqual(['VENCIDA', 'PENDIENTE_REVISION']);
    expect(motivosDeNoElegibilidad({ tipo: 'ESTIMADA', motivosNoAceptable: ['RETIRADA'] })).toEqual(['ESTIMADA', 'RETIRADA']);
  });
});
