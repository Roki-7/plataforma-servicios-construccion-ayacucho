import { describe, expect, it } from '@jest/globals';
import type { EventoMetrica007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { MetricasAsistenciaEnMemoria } from '../../../src/modulos/catalogo/infraestructura/metricas-asistencia-007.js';

/** T034 · métricas seguras: campos fijos, valores cerrados, sin identidad ni texto y tolerancia a un colector caído. */
describe('MetricasAsistenciaEnMemoria', () => {
  it('agrega solicitudes, envíos, desenlaces, tramos de duración y consumo estimado', () => {
    const m = new MetricasAsistenciaEnMemoria();
    m.registrar({ resultado: 'propuesta', enviado: true, duracionMs: 420 });
    m.registrar({ resultado: 'bloqueo_privacidad', enviado: false, duracionMs: 3 });
    m.registrar({ resultado: 'indisponible', enviado: true, duracionMs: 5100 });
    m.registrar({ resultado: 'saturacion', enviado: true, duracionMs: 9000 });
    expect(m.resumen()).toEqual({
      solicitudes: 4, enviados: 3, consumoEstimadoNano: 3_763_200,
      resultados: { propuesta: 1, bloqueo_privacidad: 1, indisponible: 1, saturacion: 1 },
      duracion: { '<=1000': 2, '<=7000': 1, '>8000': 1 },
    });
  });

  it('emite una línea JSON con cinco campos fijos y descarta cualquier propiedad adicional del evento', () => {
    const lineas: string[] = [];
    const m = new MetricasAsistenciaEnMemoria(l => lineas.push(l));
    const contaminado = {
      resultado: 'bloqueo_tokens', enviado: false, duracionMs: 12.6,
      cuentaId: '00000000-0000-4000-8000-000000000007', texto: 'Soy Rosa Ficticia', clave: 'clave-idem', token: 'tok', huella: 'h',
    } as unknown as EventoMetrica007;
    m.registrar(contaminado);
    expect(lineas).toEqual(['{"evento":"asistencia_007","resultado":"bloqueo_tokens","enviado":false,"duracion_ms":13,"consumo_estimado_nano":0}']);
  });

  it('cierra valores no tipados: desenlace desconocido, envío no booleano y duración inválida', () => {
    const lineas: string[] = [];
    const m = new MetricasAsistenciaEnMemoria(l => lineas.push(l));
    m.registrar({ resultado: 'Rosa 966 000 007', enviado: 'si', duracionMs: Number.NaN } as unknown as EventoMetrica007);
    m.registrar({ resultado: 'propuesta', enviado: true, duracionMs: -5 });
    expect(lineas.map(l => JSON.parse(l) as unknown)).toEqual([
      { evento: 'asistencia_007', resultado: 'indisponible', enviado: false, duracion_ms: 0, consumo_estimado_nano: 0 },
      { evento: 'asistencia_007', resultado: 'propuesta', enviado: true, duracion_ms: 0, consumo_estimado_nano: 1_254_400 },
    ]);
    expect(lineas.join()).not.toContain('Rosa');
  });

  it('un colector que falla no interrumpe el registro ni la respuesta', () => {
    const m = new MetricasAsistenciaEnMemoria(() => { throw new Error('colector caído'); });
    expect(() => m.registrar({ resultado: 'propuesta', enviado: true, duracionMs: 1 })).not.toThrow();
    expect(m.resumen().solicitudes).toBe(1);
  });
});
