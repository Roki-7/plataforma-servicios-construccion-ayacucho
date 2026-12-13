import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { catalogoFicticio007 as c, plomeriaVisibles007 } from '../../soporte/asistente-ia/fixtures.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';
import { montar007, validador007, type Entorno007 } from '../../soporte/asistente-ia/aplicacion.js';
import { responderPorCatalogo007 } from '../../soporte/asistente-ia/respuestas-simuladas.js';

/** T014 · Contrato de `POST /busquedas/confirmacion` (confirmarBusqueda007): consulta de solo lectura que nunca invoca al intérprete. */
const simulador = interpreteSimulado({ responder: responderPorCatalogo007 });
let e: Entorno007; let validar: Awaited<ReturnType<typeof validador007>>;
beforeAll(async () => { e = await montar007({ interprete: simulador }); validar = await validador007(); }, 180000);
afterAll(async () => { await e?.cerrar(); });

const conforme = (componente: string, cuerpo: unknown) => {
  const r = validar(componente, cuerpo);
  expect([componente, r.valido, r.errores.slice(0, 2)]).toEqual([componente, true, []]);
};
const criterio = (clasificacionId: string = c.plomeria, filtro = 'categoria') => ({ filtro, clasificacionId });

describe('cuerpo admitido', () => {
  test('acepta servicios o prestadores con un criterio categoria o especialidad y aplica página 1 y tamaño 20 por omisión', async () => {
    const servicios = await e.confirmar({ tipo: 'servicios', criterio: criterio() });
    expect(servicios.status).toBe(200); conforme('C007Resultados', servicios.body);
    expect(servicios.headers['cache-control']).toBe('no-store');
    expect(servicios.body.tipo).toBe('servicios');
    expect(servicios.body.resultados).toMatchObject({ total: plomeriaVisibles007, pagina: 1, tamano: 20 });
    expect(servicios.body.resultados.elementos).toHaveLength(20);
    const prestadores = await e.confirmar({ tipo: 'prestadores', criterio: criterio(c.electricidad, 'especialidad'), distrito: 'carmen-alto', disponibilidad: false, pagina: 1, tamano: 50 });
    expect(prestadores.status).toBe(200); conforme('C007Resultados', prestadores.body);
    expect(prestadores.body).toMatchObject({ tipo: 'prestadores', resultados: { total: 1, pagina: 1, tamano: 50 } });
  });

  test('rechaza tipos, filtros, UUID, distritos, disponibilidad, página y tamaño fuera del contrato, y campos ajenos', async () => {
    const invalidos: object[] = [
      { criterio: criterio() }, { tipo: 'solicitudes', criterio: criterio() }, { tipo: 'servicios' },
      { tipo: 'servicios', criterio: { filtro: 'distrito', clasificacionId: c.plomeria } }, { tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: 'no-uuid' } },
      { tipo: 'servicios', criterio: criterio(), distrito: 'huanta' }, { tipo: 'servicios', criterio: criterio(), disponibilidad: 'true' },
      { tipo: 'servicios', criterio: criterio(), pagina: 0 }, { tipo: 'servicios', criterio: criterio(), tamano: 51 }, { tipo: 'servicios', criterio: criterio(), tamano: 0 },
      { tipo: 'servicios', criterio: [criterio(), criterio(c.electricidad)] },
    ];
    for (const cuerpo of invalidos) {
      const r = await e.confirmar(cuerpo);
      expect([JSON.stringify(cuerpo), r.status, r.body.codigo]).toEqual([JSON.stringify(cuerpo), 400, 'DATOS_INVALIDOS']); conforme('C007Error400', r.body);
    }
    for (const cuerpo of [{ tipo: 'servicios', criterio: criterio(), descripcion: 'texto' }, { tipo: 'servicios', criterio: { ...criterio(), nombre: 'Plomería' } }]) {
      const r = await e.confirmar(cuerpo);
      expect([r.status, r.body.codigo]).toEqual([400, 'PROPIEDAD_NO_ADMITIDA']);
    }
  });

  test('exige Origin y Bearer, y no admite Idempotency-Key como requisito', async () => {
    const sinOrigen = await e.http.post('/api/v1/busquedas/confirmacion').set('Authorization', `Bearer ${e.datos.tokens.cliente}`).send({ tipo: 'servicios', criterio: criterio() });
    expect([sinOrigen.status, sinOrigen.body.codigo]).toEqual([400, 'CABECERA_REQUERIDA']);
    const sinBearer = await e.http.post('/api/v1/busquedas/confirmacion').set('Origin', e.origen).send({ tipo: 'servicios', criterio: criterio() });
    expect([sinBearer.status, sinBearer.body.codigo]).toEqual([401, 'NO_AUTENTICADO']);
    const conClave = await e.confirmar({ tipo: 'servicios', criterio: criterio() });
    expect(conClave.status).toBe(200);
  });
});

describe('vigencia y llamadas', () => {
  test('una clasificación inexistente, inactiva o con el padre inactivo responde 409 CLASIFICACION_NO_VIGENTE', async () => {
    for (const id of [randomUUID(), c.inactiva, c.hijoDeInactiva, c.padreInactivo]) {
      const r = await e.confirmar({ tipo: 'servicios', criterio: criterio(id) });
      expect([id, r.status, r.body.codigo]).toEqual([id, 409, 'CLASIFICACION_NO_VIGENTE']); conforme('C007Error409Confirmacion', r.body);
    }
  });

  test('confirmar y paginar hacen cero llamadas al intérprete y no consumen cuota', async () => {
    const llamadas = simulador.llamadas();
    const antes = await e.aplicacion.db.query('SELECT intentos, coste FROM catalogo_asistencia_demostraciones WHERE id=$1', [e.demostracion]);
    for (const pagina of [1, 2, 3]) {
      const r = await e.confirmar({ tipo: 'servicios', criterio: criterio(), pagina, tamano: 10 });
      expect(r.status).toBe(200);
    }
    expect(simulador.llamadas()).toBe(llamadas);
    expect(await e.aplicacion.db.query('SELECT intentos, coste FROM catalogo_asistencia_demostraciones WHERE id=$1', [e.demostracion])).toEqual(antes);
    expect(await e.aplicacion.db.query('SELECT count(*)::int AS n FROM catalogo_asistencia_intentos')).toEqual([{ n: 0 }]);
  });
});
