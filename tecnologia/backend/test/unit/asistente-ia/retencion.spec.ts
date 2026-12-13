import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { DataSource } from 'typeorm';
import {
  cuentaSuprimida007, iniciarRetencionPeriodica007, intervaloRetencionPorOmision007, plazosRetencion007, RetencionAsistencia007, type ResultadoRetencion007,
} from '../../../src/modulos/catalogo/infraestructura/persistencia/retencion-asistencia-007.js';

/** T054 · D4: plazos aprobados y proceso periódico de retención de la asistencia 007, sin base de datos. */
const cero: ResultadoRetencion007 = { huellasRetiradas: 0, intentosEliminados: 0, demostracionesEliminadas: 0 };
const sinBase = {} as DataSource;

describe('plazos aprobados por el PO (2026-12-11)', () => {
  it('24 h para la huella y el resultado repetible, 48 h para el vínculo con la cuenta y 90 días para las métricas técnicas', () => {
    expect(plazosRetencion007).toEqual({ huellaYResultadoHoras: 24, vinculoCuentaHoras: 48, metricasDias: 90 });
  });

  it('rechaza opciones de lote inválidas y cuentas que no son UUID o que son la cuenta suprimida', async () => {
    for (const opciones of [{ lote: 0, lotesPorPasada: 1 }, { lote: 1, lotesPorPasada: 0 }, { lote: 1.5, lotesPorPasada: 1 }, { lote: Number.NaN, lotesPorPasada: 1 }]) {
      expect(() => new RetencionAsistencia007(sinBase, opciones)).toThrow('Opciones de retención inválidas.');
    }
    const r = new RetencionAsistencia007(sinBase);
    for (const cuenta of ['', 'abc', "x' OR '1'='1", cuentaSuprimida007]) await expect(r.suprimirCuenta(cuenta)).rejects.toThrow('Cuenta inválida');
  });
});

describe('proceso periódico', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('exige al menos 60 s de intervalo y usa 900 s por omisión', () => {
    expect(intervaloRetencionPorOmision007).toBe(900);
    for (const s of [0, 59, 1.5, Number.NaN]) expect(() => iniciarRetencionPeriodica007({ ejecutar: async () => cero }, s)).toThrow('al menos 60 segundos');
  });

  it('no solapa pasadas, registra solo conteos cuando hubo cambios y se detiene esperando la pasada en curso', async () => {
    let liberar: (r: ResultadoRetencion007) => void = () => undefined;
    const ejecutar = jest.fn(() => new Promise<ResultadoRetencion007>(r => { liberar = r; }));
    const registros: unknown[] = [];
    const detener = iniciarRetencionPeriodica007({ ejecutar }, 60, c => registros.push(c));
    await jest.advanceTimersByTimeAsync(60_000);
    await jest.advanceTimersByTimeAsync(180_000);
    expect(ejecutar).toHaveBeenCalledTimes(1);
    // Un resultado con campos de más nunca llega al registro: solo los tres conteos.
    liberar({ ...cero, intentosEliminados: 2, cuenta: 'ajena', descripcion: 'texto' } as ResultadoRetencion007);
    await jest.advanceTimersByTimeAsync(0);
    expect(registros).toEqual([{ huellasRetiradas: 0, intentosEliminados: 2, demostracionesEliminadas: 0 }]);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(ejecutar).toHaveBeenCalledTimes(2);
    liberar(cero);
    await detener();
    expect(registros).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(600_000);
    expect(ejecutar).toHaveBeenCalledTimes(2);
  });

  it('un fallo no detiene el proceso: la pasada siguiente lo reintenta, sin propagar ni registrar el error', async () => {
    const ejecutar = jest.fn<() => Promise<ResultadoRetencion007>>()
      .mockRejectedValueOnce(new Error('descripcion: Necesito reparar una fuga en Jr. Lima 123'))
      .mockResolvedValue({ ...cero, huellasRetiradas: 1 });
    const registros: unknown[] = [];
    const detener = iniciarRetencionPeriodica007({ ejecutar }, 60, c => registros.push(c));
    await jest.advanceTimersByTimeAsync(60_000);
    await jest.advanceTimersByTimeAsync(60_000);
    await detener();
    expect(ejecutar).toHaveBeenCalledTimes(2);
    expect(registros).toEqual([{ huellasRetiradas: 1, intentosEliminados: 0, demostracionesEliminadas: 0 }]);
  });

  it('no ejecuta mientras la base no está disponible', async () => {
    const ejecutar = jest.fn(async () => cero);
    let activa = false;
    const detener = iniciarRetencionPeriodica007({ ejecutar }, 60, undefined, () => activa);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(ejecutar).not.toHaveBeenCalled();
    activa = true;
    await jest.advanceTimersByTimeAsync(60_000);
    await detener();
    expect(ejecutar).toHaveBeenCalledTimes(1);
  });
});
