import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { catalogoFicticio007 as c } from '../../soporte/asistente-ia/fixtures.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';
import { montar007, validador007, type Entorno007 } from '../../soporte/asistente-ia/aplicacion.js';
import { casos007, responderPorCatalogo007 } from '../../soporte/asistente-ia/respuestas-simuladas.js';

/** T013 · Contrato de `POST /busquedas/interpretacion` (interpretarBusqueda007) sobre la composición `oferta-007` con simulador. */
const simulador = interpreteSimulado({ responder: responderPorCatalogo007 });
let e: Entorno007; let validar: Awaited<ReturnType<typeof validador007>>;
beforeAll(async () => { e = await montar007({ interprete: simulador, limites: { minutoCuenta: 1000, minutoGlobal: 1000, diaCuenta: 1000, diaGlobal: 1000 } }); validar = await validador007(); }, 180000);
afterAll(async () => { await e?.cerrar(); });

const conforme = (componente: string, cuerpo: unknown) => {
  const r = validar(componente, cuerpo);
  expect([componente, r.valido, r.errores.slice(0, 2)]).toEqual([componente, true, []]);
};
const pares = (alternativas: { filtro: string; clasificacionId: string }[]) => alternativas.map(a => `${a.filtro}:${a.clasificacionId}`);

describe('cabeceras, seguridad y cuerpo cerrado', () => {
  test('exige Origin, Idempotency-Key y Bearer antes de interpretar, sin llamar al intérprete', async () => {
    const antes = simulador.llamadas();
    const sinOrigen = await e.http.post('/api/v1/busquedas/interpretacion').set('Authorization', `Bearer ${e.datos.tokens.cliente}`).set('Idempotency-Key', randomUUID()).send({ descripcion: casos007.fuga });
    expect([sinOrigen.status, sinOrigen.body.codigo]).toEqual([400, 'CABECERA_REQUERIDA']); conforme('C007Error400', sinOrigen.body);
    const otroOrigen = await e.http.post('/api/v1/busquedas/interpretacion').set('Origin', 'https://otro.example.invalid').set('Authorization', `Bearer ${e.datos.tokens.cliente}`)
      .set('Idempotency-Key', randomUUID()).send({ descripcion: casos007.fuga });
    expect([otroOrigen.status, otroOrigen.body.codigo]).toEqual([403, 'ORIGEN_NO_ADMITIDO']); conforme('C007Error403', otroOrigen.body);
    const sinClave = await e.http.post('/api/v1/busquedas/interpretacion').set('Origin', e.origen).set('Authorization', `Bearer ${e.datos.tokens.cliente}`).send({ descripcion: casos007.fuga });
    expect([sinClave.status, sinClave.body.codigo]).toEqual([400, 'CABECERA_REQUERIDA']);
    const claveCorta = await e.interpretar(casos007.fuga, e.datos.tokens.cliente, 'corta');
    expect([claveCorta.status, claveCorta.body.codigo]).toEqual([400, 'DATOS_INVALIDOS']);
    const sinBearer = await e.http.post('/api/v1/busquedas/interpretacion').set('Origin', e.origen).set('Idempotency-Key', randomUUID()).send({ descripcion: casos007.fuga });
    expect([sinBearer.status, sinBearer.body.codigo]).toEqual([401, 'NO_AUTENTICADO']); conforme('C007Error401', sinBearer.body);
    expect(sinBearer.headers['cache-control']).toBe('no-store');
    expect(simulador.llamadas()).toBe(antes);
  });

  test('rechaza campos ajenos, descripciones fuera de 1–500 caracteres y cuerpos de más de 8192 bytes', async () => {
    const antes = simulador.llamadas();
    const ajeno = await e.interpretar({ descripcion: casos007.fuga, cuentaId: e.datos.doble.id });
    expect([ajeno.status, ajeno.body.codigo]).toEqual([400, 'PROPIEDAD_NO_ADMITIDA']);
    for (const cuerpo of [{}, { descripcion: '' }, { descripcion: '   ' }, { descripcion: 7 }, { descripcion: 'x'.repeat(501) }, { descripcion: '🔨'.repeat(501) }]) {
      const r = await e.interpretar(cuerpo);
      expect([JSON.stringify(cuerpo).slice(0, 20), r.status, r.body.codigo]).toEqual([JSON.stringify(cuerpo).slice(0, 20), 400, 'DATOS_INVALIDOS']);
      conforme('C007Error400', r.body);
    }
    const grande = await e.interpretar({ descripcion: 'x'.repeat(8200) });
    expect([grande.status, grande.body.codigo]).toEqual([413, 'CUERPO_DEMASIADO_GRANDE']); conforme('C007Error413', grande.body);
    const limite = await e.interpretar('🔨'.repeat(500));
    expect(limite.status).toBe(200);
    expect(simulador.llamadas()).toBe(antes + 1);
  });
});

describe('estados de la respuesta 200', () => {
  test('PROPUESTA con la clasificación oficial, su padre y Cache-Control no-store (casos claros de CA-IA-01)', async () => {
    const muro = await e.interpretar(casos007.muro);
    expect(muro.status).toBe(200); conforme('C007Interpretacion', muro.body);
    expect(muro.headers['cache-control']).toBe('no-store');
    expect(muro.body).toEqual({ estado: 'PROPUESTA', alternativas: [{ filtro: 'categoria', clasificacionId: c.albanileria, nombre: 'Albañilería', categoriaPadreId: c.construccion, nombrePadre: 'Construcción' }] });
    const fuga = await e.interpretar(casos007.fuga);
    expect(fuga.body).toEqual({ estado: 'PROPUESTA', alternativas: [{ filtro: 'categoria', clasificacionId: c.plomeria, nombre: 'Plomería', categoriaPadreId: null, nombrePadre: null }] });
    const electrica = await e.interpretar(casos007.electrica);
    // T066: «Electricidad» es una categoría principal; la sugerencia con `especialidad` se aplica como `categoria`.
    expect(electrica.body.alternativas).toEqual([{ filtro: 'categoria', clasificacionId: c.electricidad, nombre: 'Electricidad', categoriaPadreId: null, nombrePadre: null }]);
    // T066: una subcategoría conserva el filtro `especialidad` sugerido, con su identificador y su padre intactos.
    const subcategoria = await e.interpretar(casos007.especialidadSubcategoria);
    expect(subcategoria.body).toEqual({ estado: 'PROPUESTA', alternativas: [{ filtro: 'especialidad', clasificacionId: c.albanileria, nombre: 'Albañilería', categoriaPadreId: c.construccion, nombrePadre: 'Construcción' }] });
    for (const r of [fuga, electrica, subcategoria]) conforme('C007Interpretacion', r.body);
  });

  test('PROPUESTA con varias alternativas: como máximo tres y una sola por par filtro y clasificacionId aunque cambie la etiqueta', async () => {
    const multi = await e.interpretar(casos007.multitrabajo);
    conforme('C007Interpretacion', multi.body);
    expect(pares(multi.body.alternativas)).toEqual([`categoria:${c.plomeria}`, `categoria:${c.pintura}`, `categoria:${c.electricidad}`]);
    const equivalentes = await e.interpretar(casos007.equivalentes);
    conforme('C007Interpretacion', equivalentes.body);
    // T066: la sugerencia `especialidad: plomería` se normaliza a `categoria` y se deduplica con las otras dos.
    expect(pares(equivalentes.body.alternativas)).toEqual([`categoria:${c.plomeria}`]);
    expect(new Set(pares(equivalentes.body.alternativas)).size).toBe(equivalentes.body.alternativas.length);
  });

  test('ACLARACION_NECESARIA y SIN_CLASIFICACION llevan solo el mensaje controlado por WasiMaki', async () => {
    const aclaracion = await e.interpretar(casos007.insuficiente);
    conforme('C007Interpretacion', aclaracion.body);
    expect(Object.keys(aclaracion.body).sort()).toEqual(['estado', 'mensaje']);
    expect(aclaracion.body.estado).toBe('ACLARACION_NECESARIA');
    const sin = await e.interpretar(casos007.sinClasificacion);
    conforme('C007Interpretacion', sin.body);
    expect(sin.body.estado).toBe('SIN_CLASIFICACION');
    const soloInvalidas = await e.interpretar(casos007.inactivas);
    conforme('C007Interpretacion', soloInvalidas.body);
    expect(soloInvalidas.body.estado).toBe('SIN_CLASIFICACION');
  });

  test('la misma clave con la misma descripción reproduce el resultado sin otra llamada; con otra descripción responde 409', async () => {
    const clave = randomUUID();
    const primera = await e.interpretar(casos007.fuga, e.datos.tokens.cliente, clave);
    const antes = simulador.llamadas();
    const repetida = await e.interpretar(casos007.fuga, e.datos.tokens.segunda, clave);
    expect([repetida.status, repetida.body]).toEqual([200, primera.body]);
    const conflicto = await e.interpretar(casos007.muro, e.datos.tokens.cliente, clave);
    expect([conflicto.status, conflicto.body.codigo]).toEqual([409, 'CLAVE_IDEMPOTENCIA_REUTILIZADA']); conforme('C007Error409Interpretacion', conflicto.body);
    expect(simulador.llamadas()).toBe(antes);
  });
});

describe('esquema normativo de la alternativa', () => {
  const base = { filtro: 'categoria', clasificacionId: c.reparacionConstruccion, nombre: 'Reparación' };
  test('el padre exige sus dos campos o ninguno, y el esquema rechaza campos ajenos', () => {
    expect(validar('C007Alternativa', { ...base, categoriaPadreId: c.construccion, nombrePadre: 'Construcción' }).valido).toBe(true);
    expect(validar('C007Alternativa', { ...base, categoriaPadreId: null, nombrePadre: null }).valido).toBe(true);
    expect(validar('C007Alternativa', { ...base, categoriaPadreId: c.construccion, nombrePadre: null }).valido).toBe(false);
    expect(validar('C007Alternativa', { ...base, categoriaPadreId: null, nombrePadre: 'Construcción' }).valido).toBe(false);
    expect(validar('C007Alternativa', { ...base, categoriaPadreId: null, nombrePadre: null, precio: 10 }).valido).toBe(false);
    expect(validar('C007SolicitudInterpretacion', { descripcion: 'Arreglar', distrito: 'ayacucho' }).valido).toBe(false);
    expect(validar('C007Interpretacion', { estado: 'PROPUESTA', alternativas: [] }).valido).toBe(false);
  });
});
