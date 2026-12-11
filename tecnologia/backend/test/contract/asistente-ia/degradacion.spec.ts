import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { proveedorControlable007 } from '../../soporte/asistente-ia/control-proveedor.js';
import { catalogoFicticio007 as c } from '../../soporte/asistente-ia/fixtures.js';
import { montar007, validador007, type Entorno007 } from '../../soporte/asistente-ia/aplicacion.js';
import { casos007 } from '../../soporte/asistente-ia/respuestas-simuladas.js';

/**
 * T023 · Estados de degradación de `POST /busquedas/interpretacion` con los límites reales de D-704 y el proveedor programable (sin red). Comprueba 429
 * local con `Retry-After` solo ante espera calculable, 503 seguro para pausa, plazo agotado o salida inválida, y continuidad de la búsqueda manual (GET).
 */
const proveedor = proveedorControlable007();
let e: Entorno007; let validar: Awaited<ReturnType<typeof validador007>>;
beforeAll(async () => { e = await montar007({ interprete: proveedor.interprete }); validar = await validador007(); }, 180000);
afterAll(async () => { await e?.cerrar(); });
beforeEach(async () => {
  proveedor.reiniciar();
  // Estado inicial de la demostración de esta suite. Solo afecta a la base desechable propia.
  await e.aplicacion.db.query('DELETE FROM catalogo_asistencia_intentos WHERE demostracion=$1', [e.demostracion]);
  await e.aplicacion.db.query(`UPDATE catalogo_asistencia_demostraciones SET intentos=0, coste=0, fallos_consecutivos=0, pausa_hasta=NULL,
    concesion_intento=NULL, concesion_hasta=NULL WHERE id=$1`, [e.demostracion]);
});

const conforme = (componente: string, cuerpo: unknown) => {
  const r = validar(componente, cuerpo);
  expect([componente, r.valido, r.errores.slice(0, 2)]).toEqual([componente, true, []]);
};
const cuerpoSeguro = (cuerpo: unknown) => {
  const texto = JSON.stringify(cuerpo);
  for (const fragmento of [casos007.fuga, 'simulad', 'Gemini', 'proveedor', 'Error', 'stack']) expect(texto).not.toContain(fragmento);
};
const manualOperativa = async () => {
  const r = await e.manual('servicios', `categoria=${c.plomeria}&pagina=2&tamano=5`);
  expect([r.status, r.body.pagina, r.body.tamano]).toEqual([200, 2, 5]);
  expect(r.body.total).toBeGreaterThan(5);
};

describe('429 local de cuota (CA-IA-11)', () => {
  test('la cuarta solicitud de una cuenta en un minuto recibe LIMITE con Retry-After ≤ 60 s, sin llamar al proveedor; otra cuenta sigue', async () => {
    for (let i = 0; i < 3; i++) expect((await e.interpretar(casos007.fuga)).status).toBe(200);
    const r = await e.interpretar(casos007.fuga);
    expect([r.status, r.body.codigo]).toEqual([429, 'LIMITE_ASISTENCIA_ALCANZADO']); conforme('C007Error429', r.body); cuerpoSeguro(r.body);
    expect(r.headers['cache-control']).toBe('no-store');
    const espera = Number(r.headers['retry-after']);
    expect(Number.isInteger(espera) && espera >= 1 && espera <= 60).toBe(true);
    expect(proveedor.llamadas()).toBe(3);
    expect((await e.interpretar(casos007.fuga, e.datos.tokens.doble)).status).toBe(200);
    await manualOperativa();
  });

  test('el presupuesto agotado responde PRESUPUESTO sin Retry-After (espera no calculable) y sin llamada', async () => {
    await e.aplicacion.db.query('UPDATE catalogo_asistencia_demostraciones SET intentos=3000 WHERE id=$1', [e.demostracion]);
    const r = await e.interpretar(casos007.fuga);
    expect([r.status, r.body.codigo, r.headers['retry-after']]).toEqual([429, 'PRESUPUESTO_ASISTENCIA_AGOTADO', undefined]);
    conforme('C007Error429', r.body); cuerpoSeguro(r.body);
    expect(proveedor.llamadas()).toBe(0);
    await manualOperativa();
  });
});

describe('503 seguro (CA-IA-09, CA-IA-12)', () => {
  test('un 429 del proveedor responde 503 sin Retry-After, activa la pausa y las solicitudes siguientes no llegan al proveedor', async () => {
    proveedor.programar({ tipo: 'saturacion', esperaMs: 90_000 });
    const r = await e.interpretar(casos007.fuga);
    expect([r.status, r.body.codigo, r.headers['retry-after']]).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE', undefined]);
    conforme('C007Error503', r.body); cuerpoSeguro(r.body);
    proveedor.programar({ tipo: 'responder' });
    for (const token of [e.datos.tokens.cliente, e.datos.tokens.doble]) {
      const durante = await e.interpretar(casos007.fuga, token);
      expect([durante.status, durante.body.codigo, durante.headers['retry-after']]).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE', undefined]);
      conforme('C007Error503', durante.body);
    }
    expect(proveedor.llamadas()).toBe(1);
    await manualOperativa();
  });

  test('un proveedor que no responde se corta a 5 s: 503, una sola llamada, el intento cuenta y la búsqueda manual sigue', async () => {
    proveedor.programar({ tipo: 'colgar' });
    const inicio = performance.now();
    const r = await e.interpretar(casos007.fuga);
    const duracion = performance.now() - inicio;
    expect([r.status, r.body.codigo]).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE']); conforme('C007Error503', r.body); cuerpoSeguro(r.body);
    expect(duracion).toBeGreaterThanOrEqual(4900);
    expect(duracion).toBeLessThan(7000);
    expect(proveedor.registro().map(l => [l.plazoMs <= 5000, l.desenlace])).toEqual([[true, 'cancelada']]);
    expect(await e.aplicacion.db.query('SELECT intentos FROM catalogo_asistencia_demostraciones WHERE id=$1', [e.demostracion])).toEqual([{ intentos: 1 }]);
    await manualOperativa();
  }, 20000);

  test.each([
    ['salida inválida', { tipo: 'invalida' } as const, 'RESPUESTA_INTERPRETACION_INVALIDA'],
    ['error técnico', { tipo: 'fallo' } as const, 'ASISTENCIA_NO_DISPONIBLE'],
  ])('%s responde 503 con mensaje de WasiMaki, sin detalles del proveedor ni reintento', async (_n, modo, codigo) => {
    proveedor.programar(modo);
    const r = await e.interpretar(casos007.fuga);
    expect([r.status, r.body.codigo, r.headers['retry-after']]).toEqual([503, codigo, undefined]); conforme('C007Error503', r.body); cuerpoSeguro(r.body);
    expect(proveedor.llamadas()).toBe(1);
    await manualOperativa();
  });

  test('la búsqueda manual pública (GET) responde igual con la asistencia en pausa', async () => {
    const antes = await e.manual('prestadores', `especialidad=${c.electricidad}`);
    await e.aplicacion.db.query("UPDATE catalogo_asistencia_demostraciones SET pausa_hasta=clock_timestamp()+interval '60 seconds' WHERE id=$1", [e.demostracion]);
    const durante = await e.manual('prestadores', `especialidad=${c.electricidad}`);
    expect([durante.status, durante.body]).toEqual([200, antes.body]);
    expect((await e.interpretar(casos007.fuga)).status).toBe(503);
    expect(proveedor.llamadas()).toBe(0);
  });
});

describe('D-706B · un 400 de validación de la 007 nunca se confunde con "asistencia no ofrecida"', () => {
  // La interfaz retira el panel solo ante 404, 503 `motivo: deshabilitada` o 400 `DATOS_INVALIDOS` con `detalles` vacío (forma de la 006 sin la 007).
  test.each([
    ['vacía', { descripcion: '' }, 'DATOS_INVALIDOS'], ['solo espacios', { descripcion: '    ' }, 'DATOS_INVALIDOS'], ['tipo', { descripcion: 7 }, 'DATOS_INVALIDOS'],
    ['más de 500', { descripcion: 'a'.repeat(501) }, 'DATOS_INVALIDOS'], ['sin campo', {}, 'DATOS_INVALIDOS'],
  ])('%s: 400 %s con detalles no vacíos, sin llamada al proveedor', async (_n, cuerpo, codigo) => {
    const r = await e.interpretar(cuerpo);
    expect([r.status, r.body.codigo]).toEqual([400, codigo]); conforme('C007Error400', r.body);
    expect(Array.isArray(r.body.detalles) && r.body.detalles.length > 0).toBe(true);
    expect(proveedor.llamadas()).toBe(0);
  });

  test('los 400 sin detalles solo surgen de peticiones que el navegador no construye (clave no UUID, JSON malformado, campo ajeno)', async () => {
    const ajeno = await e.interpretar({ descripcion: 'Pintar la sala', extra: 1 });
    // Código distinto de DATOS_INVALIDOS: la interfaz no lo toma como ausencia de la oferta aunque `detalles` esté vacío.
    expect([ajeno.status, ajeno.body.codigo]).toEqual([400, 'PROPIEDAD_NO_ADMITIDA']); conforme('C007Error400', ajeno.body);
    const clave = await e.http.post('/api/v1/busquedas/interpretacion').set('Origin', e.origen).set('Authorization', `Bearer ${e.datos.tokens.cliente}`)
      .set('Idempotency-Key', 'x').send({ descripcion: 'Pintar la sala' });
    const json = await e.http.post('/api/v1/busquedas/interpretacion').set('Origin', e.origen).set('Authorization', `Bearer ${e.datos.tokens.cliente}`)
      .set('Idempotency-Key', crypto.randomUUID()).set('Content-Type', 'application/json').send('{"descripcion":');
    expect([clave.status, json.status]).toEqual([400, 400]);
    expect([clave.body.detalles, json.body.detalles]).toEqual([[], []]);
    expect(proveedor.llamadas()).toBe(0);
  });
});
