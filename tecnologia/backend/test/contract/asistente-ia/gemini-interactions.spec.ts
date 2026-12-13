import { inspect } from 'node:util';
import { describe, expect, it, jest } from '@jest/globals';
import { InterpretarBusqueda, validarSalidaInterprete } from '../../../src/modulos/catalogo/aplicacion/interpretar-busqueda.js';
import {
  type AdmisionAsistencia007, type CandidataVocabulario007, type ClasificacionVigente007, type ResultadoIntento007, SaturacionProveedor007, type SenalCircuito007,
} from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { ResolverClasificacionesAsistidas } from '../../../src/modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import type { CalibracionVocabulario007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import {
  esperaIndicada007, etiquetasVocabulario007, GeminiInteractions007, maximoSalidaTokens007, partesFijas007, type PeticionTransporte007,
  type RespuestaTransporte007, type Transporte007, urlInteracciones007,
} from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { evaluarPrivacidad } from '../../../src/modulos/catalogo/infraestructura/privacidad-descripcion.js';

/**
 * T050 y decisión I-4 · Contrato del adaptador REST de Gemini (Interactions API, revisión estable `v1`) con **transporte simulado**: ninguna prueba sale
 * a la red ni usa una clave real. Verifica host fijo y cabecera, un solo POST, rechazo de redirecciones, límite de salida, lista cerrada de nombres en el
 * esquema y tratamiento de 429, plazo agotado o resultado incompleto sin reintentar ni exponer contenido.
 */
const CLAVE = 'CLAVE-FICTICIA-0123456789-NO-REAL-zzzz';
const CENTINELA = 'CENTINELA-CUERPO-PROVEEDOR-7f3a';
const TEXTO = 'Quiero levantar un muro de ladrillo';
const modelo = 'gemini-3.5-flash-lite' as const;
const VOCAB: readonly CandidataVocabulario007[] = [
  { nombre: 'Construcción', padre: null }, { nombre: 'Mantenimiento', padre: null }, { nombre: 'Pintura', padre: null },
  { nombre: 'Albañilería', padre: 'Construcción' }, { nombre: 'Reparación', padre: 'Construcción' }, { nombre: 'Reparación', padre: 'Mantenimiento' },
];
const ETIQUETAS = ['Construcción', 'Mantenimiento', 'Pintura', 'Albañilería', 'Reparación (Construcción)', 'Reparación (Mantenimiento)'];
/** Calibración ficticia solo para ejercitar el flujo: no acredita la cota real (T047). */
const calibracion: CalibracionVocabulario007 = {
  modelo, huellaBase: partesFijas007().huella, tokensBase: 300, tokensPorEtiqueta: Object.fromEntries(ETIQUETAS.map(e => [e, 4])), margenPorEntrada: 2,
  evidencia: 'prueba-simulada',
};

interface Llamada { readonly url: string; readonly peticion: PeticionTransporte007 }
function respuesta(status: number, cuerpo: unknown, cabeceras: Record<string, string> = {}): RespuestaTransporte007 {
  const texto = typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo);
  const h = new Map(Object.entries(cabeceras).map(([k, v]) => [k.toLowerCase(), v]));
  return { status, headers: { get: n => h.get(n.toLowerCase()) ?? null }, text: async () => texto };
}
function transporte(responder: (l: Llamada) => Promise<RespuestaTransporte007> | RespuestaTransporte007) {
  const llamadas: Llamada[] = [];
  const t: Transporte007 = async (url, peticion) => { const l = { url, peticion }; llamadas.push(l); return responder(l); };
  return { t, llamadas };
}
const interaccion = (salida: unknown, extra: Record<string, unknown> = {}) => ({
  id: 'int-ficticia', status: 'completed', model: modelo,
  steps: [{ type: 'thought', content: [] }, { type: 'model_output', content: [{ type: 'text', text: typeof salida === 'string' ? salida : JSON.stringify(salida) }] }],
  usage: { total_input_tokens: 1300, total_output_tokens: 40, total_thought_tokens: 0, total_tokens: 1340 },
  ...extra,
});
/** Salida del modelo: etiquetas del `enum`, sin padre. */
const salidaModelo = { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Albañilería' }] };
/** Lo que el adaptador entrega a la aplicación: nombre y padre oficiales. */
const salidaPuerto = { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Albañilería', padre: 'Construcción' }] };
const control = (plazoMs = 5000, signal = new AbortController().signal, vocabulario: readonly CandidataVocabulario007[] | undefined = VOCAB) =>
  ({ plazoMs, signal, ...(vocabulario ? { vocabulario } : {}) });
const adaptador = (t: Transporte007) => new GeminiInteractions007({ claveApi: CLAVE, modelo, transporte: t, calibracion });

/** Ningún error, serialización ni inspección expone la clave, el texto del cliente o el cuerpo del proveedor. */
function sinFugas(valor: unknown) {
  const s = valor instanceof Error ? `${valor.name} ${valor.message} ${valor.stack ?? ''} ${JSON.stringify(valor)}` : `${JSON.stringify(valor)} ${inspect(valor, { depth: 5, showHidden: true })}`;
  for (const secreto of [CLAVE, CENTINELA, TEXTO]) expect(s.includes(secreto)).toBe(false);
}
async function error(p: Promise<unknown>): Promise<Error> {
  try { await p; } catch (e) { return e as Error; }
  throw new Error('Se esperaba un error.');
}
interface Esquema {
  additionalProperties: boolean;
  properties: { estado: { enum: string[] }; sugerencias: { minItems?: number; maxItems?: number; items: { additionalProperties: boolean; required: string[];
    properties: Record<string, { enum?: string[] }> } } };
}
const esquemaDe = (cuerpo: string) => (JSON.parse(cuerpo) as { response_format: { schema: Esquema } }).response_format.schema;

describe('el límite de sugerencias lo impone la aplicación, no el esquema del proveedor', () => {
  it.each([[0], [4]])('una salida con %i sugerencias que el esquema ya no limita se descarta en la aplicación', n => {
    const salida = { estado: 'PROPUESTA', sugerencias: Array.from({ length: n }, () => ({ filtro: 'categoria', nombre: 'Construcción' })) };
    expect(validarSalidaInterprete(salida)).toBeNull();
  });
  it('de 1 a 3 sugerencias siguen siendo válidas', () => {
    for (const n of [1, 3]) {
      expect(validarSalidaInterprete({ estado: 'PROPUESTA', sugerencias: Array.from({ length: n }, () => ({ filtro: 'categoria', nombre: 'Construcción' })) })).not.toBeNull();
    }
  });
});

describe('petición: host fijo, cabecera y un solo POST síncrono sin estado', () => {
  it('envía un único POST a la URL estable con x-goog-api-key, sin redirecciones y con los parámetros de D-704', async () => {
    const { t, llamadas } = transporte(() => respuesta(200, interaccion(salidaModelo)));
    expect(await adaptador(t).interpretar(TEXTO, control())).toEqual(salidaPuerto);
    expect(llamadas).toHaveLength(1);
    const [{ url, peticion }] = llamadas as [Llamada];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1/interactions');
    expect(url).toBe(urlInteracciones007);
    expect(peticion.method).toBe('POST');
    expect(peticion.redirect).toBe('error');
    expect(peticion.headers).toEqual({ 'content-type': 'application/json', 'x-goog-api-key': CLAVE });
    const cuerpo = JSON.parse(peticion.body) as Record<string, unknown>;
    expect(Object.keys(cuerpo).sort()).toEqual(['background', 'generation_config', 'input', 'model', 'response_format', 'store', 'stream', 'system_instruction']);
    expect(cuerpo).toMatchObject({
      model: modelo, input: TEXTO, store: false, background: false, stream: false,
      generation_config: { max_output_tokens: 256, thinking_level: 'minimal' },
      response_format: { type: 'text', mime_type: 'application/json' },
    });
    expect(maximoSalidaTokens007).toBe(256);
    expect(peticion.body.includes(CLAVE)).toBe(false);
    for (const prohibido of ['tools', 'previous_interaction_id', 'agent', 'environment']) expect(Object.hasOwn(cuerpo, prohibido)).toBe(false);
  });

  it('el esquema lleva la lista cerrada de nombres (enum), estados y filtros acotados, sin minItems/maxItems y sin padre ni campos adicionales', () => {
    const esquema = esquemaDe(adaptador(transporte(() => respuesta(200, {})).t).cuerpo(TEXTO, VOCAB));
    expect(esquema.additionalProperties).toBe(false);
    expect(esquema.properties.estado.enum).toEqual(['PROPUESTA', 'ACLARACION_NECESARIA', 'SIN_CLASIFICACION']);
    expect(esquema.properties.sugerencias.maxItems).toBeUndefined();
    expect(esquema.properties.sugerencias.minItems).toBeUndefined();
    expect(JSON.stringify(esquema)).not.toMatch(/minItems|maxItems/);
    expect(esquema.properties.sugerencias.items.additionalProperties).toBe(false);
    expect(esquema.properties.sugerencias.items.required).toEqual(['filtro', 'nombre']);
    expect(Object.keys(esquema.properties.sugerencias.items.properties)).toEqual(['filtro', 'nombre']);
    expect(esquema.properties.sugerencias.items.properties['filtro']!.enum).toEqual(['categoria', 'especialidad']);
    expect(esquema.properties.sugerencias.items.properties['nombre']!.enum).toEqual(ETIQUETAS);
  });

  it('las etiquetas de homónimos incluyen el padre y se traducen a nombre y padre oficiales', () => {
    const porEtiqueta = etiquetasVocabulario007(VOCAB);
    expect([...porEtiqueta.keys()]).toEqual(ETIQUETAS);
    expect(porEtiqueta.get('Reparación (Mantenimiento)')).toEqual({ nombre: 'Reparación', padre: 'Mantenimiento' });
  });

  it('no llama si la señal ya está cancelada, el plazo no es válido o falta el vocabulario', async () => {
    const { t, llamadas } = transporte(() => respuesta(200, interaccion(salidaModelo)));
    const cancelado = new AbortController(); cancelado.abort();
    await expect(adaptador(t).interpretar(TEXTO, control(5000, cancelado.signal))).rejects.toBeDefined();
    await expect(adaptador(t).interpretar(TEXTO, control(0))).rejects.toBeDefined();
    await expect(adaptador(t).interpretar(TEXTO, control(5000, new AbortController().signal, null as unknown as undefined))).rejects.toBeDefined();
    await expect(adaptador(t).interpretar(TEXTO, control(5000, new AbortController().signal, []))).rejects.toBeDefined();
    expect(llamadas).toHaveLength(0);
  });
});

describe('respuesta: solo una interacción completa y dentro de los límites', () => {
  it('traduce etiquetas de homónimos, quita sugerencias vacías y deja una etiqueta desconocida para que la aplicación la descarte', async () => {
    const { t } = transporte(() => respuesta(200, interaccion({ estado: 'PROPUESTA', sugerencias: [
      { filtro: 'categoria', nombre: 'Reparación (Mantenimiento)' }, { filtro: 'especialidad', nombre: 'Pintura', padre: 'Inventado' },
      { filtro: 'categoria', nombre: 'Inventada' }] })));
    expect(await adaptador(t).interpretar(TEXTO, control())).toEqual({ estado: 'PROPUESTA', sugerencias: [
      { filtro: 'categoria', nombre: 'Reparación', padre: 'Mantenimiento' }, { filtro: 'especialidad', nombre: 'Pintura' },
      { filtro: 'categoria', nombre: 'Inventada' }] });
    const { t: t2 } = transporte(() => respuesta(200, interaccion({ estado: 'SIN_CLASIFICACION', sugerencias: [] })));
    expect(await adaptador(t2).interpretar(TEXTO, control())).toEqual({ estado: 'SIN_CLASIFICACION' });
  });

  it.each([
    ['incompleta (límite de salida alcanzado)', respuesta(200, interaccion(salidaModelo, { status: 'incomplete' }))],
    ['fallida', respuesta(200, interaccion(salidaModelo, { status: 'failed' }))],
    ['salida truncada', respuesta(200, interaccion('{"estado":"PROPUESTA","sugerencias":[{"filtro":"categ'))],
    ['sin pasos de salida', respuesta(200, { status: 'completed', steps: [] })],
    ['cuerpo no JSON', respuesta(200, `<html>${CENTINELA}</html>`)],
    ['salida mayor que 256 tokens', respuesta(200, interaccion(salidaModelo, { usage: { total_input_tokens: 100, total_output_tokens: 257 } }))],
    ['razonamiento mayor que 256 tokens', respuesta(200, interaccion(salidaModelo, { usage: { total_input_tokens: 100, total_output_tokens: 10, total_thought_tokens: 300 } }))],
    ['entrada facturada mayor que 2 048 tokens', respuesta(200, interaccion(salidaModelo, { usage: { total_input_tokens: 2049, total_output_tokens: 10 } }))],
    ['cuerpo excesivo declarado', respuesta(200, interaccion(salidaModelo), { 'content-length': String(65 * 1024) })],
    ['cuerpo excesivo leído', respuesta(200, interaccion({ ...salidaModelo, relleno: `${CENTINELA}${'x'.repeat(70 * 1024)}` }))],
    ['error del servidor', respuesta(500, { error: { message: CENTINELA } })],
    ['clave rechazada', respuesta(403, { error: { message: CENTINELA } })],
    ['saldo agotado', respuesta(402, { error: { message: CENTINELA } })],
    ['redirección devuelta', respuesta(302, '', { location: 'https://ejemplo.invalid/' })],
  ])('rechaza %s con un error sin contenido y sin reintentar', async (_caso, r) => {
    const { t, llamadas } = transporte(() => r);
    const e = await error(adaptador(t).interpretar(TEXTO, control()));
    expect(e).not.toBeInstanceOf(SaturacionProveedor007);
    expect(llamadas).toHaveLength(1);
    sinFugas(e);
  });

  it('un fallo del transporte (incluida la redirección rechazada por fetch) produce un error fijo y una sola llamada', async () => {
    const { t, llamadas } = transporte(() => { throw new TypeError(`fetch failed: redirect ${CENTINELA} ${CLAVE}`); });
    const e = await error(adaptador(t).interpretar(TEXTO, control()));
    expect(llamadas).toHaveLength(1);
    sinFugas(e);
  });
});

describe('HTTP 429 y plazo agotado', () => {
  it.each([
    ['Retry-After en segundos', respuesta(429, { error: { message: CENTINELA } }, { 'retry-after': '42' }), 42000],
    ['RetryInfo del cuerpo', respuesta(429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '30.5s' }] } }), 30500],
    ['sin espera indicada', respuesta(429, { error: { message: CENTINELA } }), null],
    ['espera no válida', respuesta(429, '', { 'retry-after': '999999999' }), null],
  ])('traduce el 429 (%s) a SaturacionProveedor007 sin reintentar', async (_caso, r, espera) => {
    const { t, llamadas } = transporte(() => r);
    const e = await error(adaptador(t).interpretar(TEXTO, control()));
    expect(e).toBeInstanceOf(SaturacionProveedor007);
    expect((e as SaturacionProveedor007).esperaMs).toBe(espera);
    expect(llamadas).toHaveLength(1);
    sinFugas(e);
  });

  it('acepta Retry-After como fecha HTTP futura', () => {
    expect(esperaIndicada007(new Date(Date.UTC(2026, 11, 10, 0, 1, 0)).toUTCString(), '', Date.UTC(2026, 11, 10, 0, 0, 0))).toBe(60000);
    expect(esperaIndicada007('no-es-fecha', '{}')).toBeNull();
  });

  it('corta la espera con su propio plazo aunque el llamador no cancele', async () => {
    const { t, llamadas } = transporte(({ peticion }) => new Promise((_, rechazar) => {
      peticion.signal.addEventListener('abort', () => rechazar(peticion.signal.reason), { once: true });
    }));
    const inicio = performance.now();
    const e = await error(adaptador(t).interpretar(TEXTO, control(60)));
    expect(performance.now() - inicio).toBeLessThan(2000);
    expect(llamadas).toHaveLength(1);
    sinFugas(e);
  });
});

describe('custodia de la clave (T046)', () => {
  it('no expone la clave en serialización, inspección ni errores de construcción', () => {
    const { t } = transporte(() => respuesta(200, interaccion(salidaModelo)));
    const a = adaptador(t);
    sinFugas(a);
    expect(JSON.stringify(a)).toBe('{"proveedor":"gemini","modelo":"gemini-3.5-flash-lite"}');
    expect(Object.keys(a)).toEqual([]);
    for (const claveApi of ['', 'corta', `${CLAVE} con espacio`, `${CLAVE}\n`]) {
      let e: unknown;
      try { new GeminiInteractions007({ claveApi, modelo, transporte: t }); } catch (x) { e = x; }
      expect(e).toBeInstanceOf(Error);
      expect(String((e as Error).message).includes(claveApi) && claveApi.length > 0).toBe(false);
    }
    expect(() => new GeminiInteractions007({ claveApi: CLAVE, modelo, transporte: t, calibracion: { ...calibracion, modelo: 'gemini-3.1-flash-lite' } }))
      .toThrow('otro modelo');
    for (const otro of ['gemini-2.5-pro', 'gemini-3.1-flash-lite']) {
      expect(() => new GeminiInteractions007({ claveApi: CLAVE, modelo: otro as typeof modelo, transporte: t })).toThrow('Modelo no admitido');
    }
  });
});

describe('composición con el caso de uso y el catálogo vigente (decisión I-4)', () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const catalogo: ClasificacionVigente007[] = [
    { id: id(1), nombre: 'Construcción', categoriaPadreId: null, nombrePadre: null },
    { id: id(2), nombre: 'Mantenimiento', categoriaPadreId: null, nombrePadre: null },
    { id: id(3), nombre: 'Albañilería', categoriaPadreId: id(1), nombrePadre: 'Construcción' },
    { id: id(4), nombre: 'Reparación', categoriaPadreId: id(1), nombrePadre: 'Construcción' },
    { id: id(5), nombre: 'Reparación', categoriaPadreId: id(2), nombrePadre: 'Mantenimiento' },
  ];
  function admision() {
    const cierres: { resultado: ResultadoIntento007; senal: SenalCircuito007 }[] = [];
    const a: AdmisionAsistencia007 = {
      admitir: jest.fn(async () => ({ tipo: 'reservada' as const, id: 'r1' })),
      despachar: async <T>(_id: string, iniciar: () => Promise<T>) => ({ enviado: true as const, resultado: iniciar() }),
      finalizar: async (_id, resultado, senal) => { cierres.push({ resultado, senal }); },
      abandonar: async () => undefined,
    };
    return { a, cierres };
  }
  const casoDeUso = (interprete: GeminiInteractions007, a: AdmisionAsistencia007, vigentes = catalogo) => {
    const fuente = { vigentes: async () => vigentes };
    return new InterpretarBusqueda({ interprete, admision: a, resolver: new ResolverClasificacionesAsistidas(fuente), privacidad: evaluarPrivacidad, vocabulario: fuente });
  };

  it('envía el catálogo vigente como lista cerrada y resuelve la etiqueta del homónimo al identificador oficial', async () => {
    const { t, llamadas } = transporte(() => respuesta(200, interaccion({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Reparación (Mantenimiento)' }] })));
    const { a, cierres } = admision();
    const interprete = new GeminiInteractions007({ claveApi: CLAVE, modelo, transporte: t, calibracion });
    expect(await casoDeUso(interprete, a).ejecutar('cuenta', 'clave', { descripcion: TEXTO })).toEqual({ estado: 'PROPUESTA', alternativas: [{
      filtro: 'categoria', clasificacionId: id(5), nombre: 'Reparación', categoriaPadreId: id(2), nombrePadre: 'Mantenimiento' }] });
    expect(llamadas).toHaveLength(1);
    expect(esquemaDe(llamadas[0]!.peticion.body).properties.sugerencias.items.properties['nombre']!.enum)
      .toEqual(['Construcción', 'Mantenimiento', 'Albañilería', 'Reparación (Construcción)', 'Reparación (Mantenimiento)']);
    expect(cierres.map(c => c.senal)).toEqual(['exito']);
  });

  it('un 429 del proveedor llega al circuito como saturación con la espera indicada', async () => {
    const { t } = transporte(() => respuesta(429, '', { 'retry-after': '90' }));
    const { a, cierres } = admision();
    await expect(casoDeUso(new GeminiInteractions007({ claveApi: CLAVE, modelo, transporte: t, calibracion }), a)
      .ejecutar('cuenta', 'clave', { descripcion: TEXTO })).rejects.toMatchObject({ http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE' });
    expect(cierres.map(c => c.senal)).toEqual([{ saturacion: 90000 }]);
  });

  it('si el catálogo no cabe ni por categorías, no hay tráfico ni reserva (503 y búsqueda manual)', async () => {
    const { t, llamadas } = transporte(() => respuesta(200, interaccion(salidaModelo)));
    const { a } = admision();
    const enorme: ClasificacionVigente007[] = Array.from({ length: 400 }, (_, i) => ({ id: id(100 + i), nombre: `Categoría ficticia de prueba número ${i} con nombre largo`, categoriaPadreId: null, nombrePadre: null }));
    await expect(casoDeUso(new GeminiInteractions007({ claveApi: CLAVE, modelo, transporte: t }), a, enorme)
      .ejecutar('cuenta', 'clave', { descripcion: TEXTO })).rejects.toMatchObject({ http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE' });
    expect(a.admitir).not.toHaveBeenCalled();
    expect(llamadas).toHaveLength(0);
  });
});
