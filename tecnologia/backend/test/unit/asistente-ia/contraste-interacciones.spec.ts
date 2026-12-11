import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ClasificacionVigente007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import type { CalibracionVocabulario007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import { GeminiInteractions007, partesFijas007, type PeticionTransporte007, type Transporte007, urlInteracciones007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import {
  calibracionVigente007, comprobarContinuacion007, comprobarNoRepetida007, ejecutarContraste007, huellaBaseT061, planModo007, referenciaC1007, topeModo007, validarSalidaContraste007, interaccionesConsumidas007, sanearError007, huellaContraste007, maximoInteracciones007, planContraste007, textoLargoFicticio007,
} from '../../../scripts/contraste-interacciones-007.js';
import { leerEvidencias007 } from '../../../scripts/proteccion-calibracion-007.js';
import { leerCorpusD705 } from '../../soporte/asistente-ia/evaluacion-d705.js';

/** Herramienta de contraste T045/T047 (máximo 5 interacciones autorizadas el 2026-12-11), verificada solo con transporte simulado. */
const CLAVE = 'CLAVE-FICTICIA-0123456789-NO-REAL';
const corpus = leerCorpusD705();
const textoCorpus = (id: string) => corpus.casos.find(c => c.id === id)!.descripcion;
const vigentes: ClasificacionVigente007[] = corpus.catalogoReferencia.clasificaciones.map(c => ({ id: c.nombre, nombre: c.nombre, categoriaPadreId: c.padre, nombrePadre: c.padre }));
/** Calibración con la forma de la propuesta de T061 (valores de ~4 c/token): suficiente para ejercitar el flujo. */
const calibracion: CalibracionVocabulario007 = {
  modelo: 'gemini-3.5-flash-lite', huellaBase: partesFijas007().huella, tokensBase: 319, margenPorEntrada: 2, evidencia: 'prueba',
  tokensPorEtiqueta: Object.fromEntries(vigentes.map(v => [v.nombre, Math.ceil(v.nombre.length / 4)])),
};
const plan = planContraste007(textoCorpus);
const huella = huellaContraste007(plan, calibracion);
const sinEspera = { esperar: async () => {} };

function simulado(responder: (cuerpo: Record<string, unknown>, n: number) => { status: number; cuerpo: unknown }) {
  const llamadas: { url: string; peticion: PeticionTransporte007 }[] = [];
  const transporte: Transporte007 = async (url, peticion) => {
    llamadas.push({ url, peticion });
    const r = responder(JSON.parse(peticion.body) as Record<string, unknown>, llamadas.length);
    return { status: r.status, headers: { get: () => null }, text: async () => JSON.stringify(r.cuerpo) };
  };
  return { transporte, llamadas };
}
const interaccion = (salida: unknown, entrada = 300, extra: Record<string, unknown> = {}) => ({
  status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(salida) }] }],
  usage: { total_input_tokens: entrada, total_output_tokens: 20, total_thought_tokens: 30, total_tokens: entrada + 50 }, ...extra,
});
const propuesta = { estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: 'Coberturas de techo (calamina, teja, policarbonato)' }] };
/** Lista cerrada efectivamente enviada (el `enum` de `nombre` en el esquema). */
const enumEnviado = (cuerpo: Record<string, unknown>): string[] =>
  ((cuerpo['response_format'] as { schema: { properties: { sugerencias: { items: { properties: { nombre: { enum: string[] } } } } } } }).schema.properties.sugerencias.items.properties.nombre.enum);
/** Proveedor correcto: propone la primera etiqueta de la lista que recibió. */
const ok = (cuerpo: Record<string, unknown>) => ({ status: 200, cuerpo: interaccion({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: enumEnviado(cuerpo)[0] }] }) });

describe('plan de contraste', () => {
  it('tiene 5 casos como máximo, con textos ficticios de hasta 500 caracteres', () => {
    expect(plan).toHaveLength(maximoInteracciones007);
    expect(maximoInteracciones007).toBe(5);
    expect([...textoLargoFicticio007].length).toBeLessThanOrEqual(500);
    expect(plan.map(c => c.vocabulario)).toEqual(['seleccion', 'categorias', 'seleccion', 'seleccion', 'seleccion']);
  });
});

describe('ejecución con transporte simulado', () => {
  it('envía como máximo 5 interacciones al host v1 fijo, con el cuerpo del adaptador, sin Api-Revision ni la clave fuera de la cabecera', async () => {
    const { transporte, llamadas } = simulado(ok);
    const e = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte, ...sinEspera });
    expect(e.fallo).toBeUndefined();
    expect([e.interacciones, llamadas.length]).toEqual([5, 5]);
    for (const { url, peticion } of llamadas) {
      expect(url).toBe(urlInteracciones007);
      expect(Object.keys(peticion.headers).map(h => h.toLowerCase()).sort()).toEqual(['content-type', 'x-goog-api-key']);
      const cuerpo = JSON.parse(peticion.body) as Record<string, unknown>;
      expect(cuerpo).toMatchObject({ model: 'gemini-3.5-flash-lite', store: false, background: false, stream: false, generation_config: { max_output_tokens: 256, thinking_level: 'minimal' } });
      expect(peticion.body).not.toContain(CLAVE);
    }
    expect(JSON.stringify(e)).not.toContain(CLAVE);
    expect(e.apiRevisionEnviada).toBe(false);
  });

  it('C1 envía el catálogo completo y C2 solo las 14 categorías; registra uso, cota y margen', async () => {
    const { transporte, llamadas } = simulado(ok);
    const e = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte, ...sinEspera });
    const enumDe = (i: number) => ((JSON.parse(llamadas[i]!.peticion.body) as { response_format: { schema: { properties: { sugerencias: { items: { properties: { nombre: { enum: string[] } } } } } } } })
      .response_format.schema.properties.sugerencias.items.properties.nombre.enum);
    expect(enumDe(0)).toHaveLength(85);
    expect(enumDe(1)).toHaveLength(14);
    const [c1] = e.resultados;
    expect(c1).toMatchObject({ id: 'C1', etiquetas: 85, vocabularioCompleto: true, http: 200, estadoInteraccion: 'completed' });
    expect(c1!.uso).toEqual({ total_input_tokens: 300, total_output_tokens: 20, total_thought_tokens: 30, total_tokens: 350 });
    expect(c1!.margenCota).toBe(300 - c1!.cotaCalibrada);
    expect(c1!.salida).toMatchObject({ estado: 'PROPUESTA', sugerencias: [{ nombre: enumDe(0)[0] }] });
    expect(c1!.validacion).toMatchObject({ valida: true, enCatalogo: 1, enVocabularioEnviado: 1 });
  });

  it.each([
    ['HTTP 400 (cuerpo incompatible con v1)', () => ({ status: 400, cuerpo: { error: { message: `rechazo ${CLAVE}` } } }), 'http'],
    ['HTTP 402 (facturación)', () => ({ status: 402, cuerpo: {} }), 'http'],
    ['interacción incompleta', () => ({ status: 200, cuerpo: interaccion(propuesta, 1200, { status: 'incomplete' }) }), 'incompleta'],
    ['nombre fuera de la lista', () => ({ status: 200, cuerpo: interaccion({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Inventado' }] }) }), null],
  ])('se detiene en la primera respuesta incompatible: %s', async (_n, r, motivo) => {
    const { transporte, llamadas } = simulado((c, n) => (n === 1 ? r() : ok(c)));
    const e = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte, ...sinEspera });
    if (motivo === null) {
      // El adaptador no filtra nombres (lo hace el caso de uso): la salida queda registrada para revisión y la ejecución sigue.
      expect(e.resultados[0]!.salida).toMatchObject({ estado: 'PROPUESTA' });
      return;
    }
    expect([llamadas.length, e.interacciones, e.fallo]).toEqual([1, 1, { id: 'C1', motivo }]);
    expect(e.resultados[0]!.http).toBe(r().status);
    expect(JSON.stringify(e)).not.toContain(CLAVE);
  });

  it('se detiene si el uso real supera la cota calibrada o no se informa', async () => {
    const mayor = simulado(() => ({ status: 200, cuerpo: interaccion(propuesta, 2000) }));
    const e1 = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte: mayor.transporte, ...sinEspera });
    expect([mayor.llamadas.length, e1.fallo]).toEqual([1, { id: 'C1', motivo: 'uso-real-mayor-que-la-cota' }]);
    const sinUso = simulado(() => ({ status: 200, cuerpo: { ...interaccion(propuesta), usage: undefined } }));
    const e2 = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte: sinUso.transporte, ...sinEspera });
    expect(e2.fallo).toEqual({ id: 'C1', motivo: 'uso-no-informado' });
  });

  it('el adaptador rechaza un uso mayor que 2 048 y la ejecución se detiene', async () => {
    const { transporte, llamadas } = simulado(() => ({ status: 200, cuerpo: interaccion(propuesta, 2049) }));
    const e = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte, ...sinEspera });
    expect([llamadas.length, e.fallo?.motivo, e.resultados[0]!.uso['total_input_tokens']]).toEqual([1, 'consumo', 2049]);
  });

  it('un fallo de transporte detiene sin reintentar', async () => {
    let n = 0;
    const e = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte: async () => { n += 1; throw new Error(CLAVE); }, ...sinEspera });
    expect([n, e.fallo?.motivo]).toEqual([1, 'transporte']);
    expect(JSON.stringify(e)).not.toContain(CLAVE);
  });

  it('respeta la pausa de 6,1 s entre interacciones (≤ 10 por minuto)', async () => {
    const esperas: number[] = [];
    await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte: simulado(ok).transporte, esperar: async ms => { esperas.push(ms); } });
    expect(esperas).toEqual([6100, 6100, 6100, 6100]);
  });
});

describe('cupo total de 5 interacciones entre ejecuciones', () => {
  const archivo = (nombre: string, datos: unknown) => ({ nombre, contenido: JSON.stringify(datos) });
  const marca = (sello: string) => archivo(`contraste-inicio-${sello}.json`, { interacciones: null });
  const final = (sello: string, n: number) => archivo(`contraste-${sello}.json`, { interacciones: n });

  it('sin ejecuciones previas quedan 5 y no se exige autorización', () => {
    expect(interaccionesConsumidas007([])).toBe(0);
    expect(comprobarContinuacion007([], huella, undefined)).toBe(5);
  });

  it('suma las interacciones de cada ejecución; una marca sin resultado cuenta las 5 (cierre seguro)', () => {
    expect(interaccionesConsumidas007([marca('a'), final('a', 1)])).toBe(1);
    expect(interaccionesConsumidas007([marca('a'), final('a', 1), marca('b'), final('b', 2)])).toBe(3);
    expect(interaccionesConsumidas007([marca('a')])).toBe(5);
    expect(interaccionesConsumidas007([final('x', 2)])).toBe(2);
  });

  it('continuar con las restantes exige la autorización explícita con la huella exacta', () => {
    const previos = [marca('a'), final('a', 1)];
    expect(() => comprobarContinuacion007(previos, huella, undefined)).toThrow(`AUTORIZO_CONTINUAR_CONTRASTE_007=${huella}`);
    expect(() => comprobarContinuacion007(previos, huella, 'si')).toThrow('4 restantes');
    expect(comprobarContinuacion007(previos, huella, huella)).toBe(4);
  });

  it('agotadas las 5, ninguna autorización basta', () => {
    expect(() => comprobarContinuacion007([marca('a'), final('a', 1), marca('b'), final('b', 4)], huella, huella)).toThrow('ya se consumieron');
    expect(() => comprobarContinuacion007([marca('a')], huella, huella)).toThrow('ya se consumieron');
  });

  it('una evidencia ilegible bloquea', () => {
    expect(() => comprobarContinuacion007([{ nombre: 'contraste-inicio-roto.json', contenido: '{' }], huella, huella)).toThrow('ilegible');
  });

  it('con 4 restantes ejecuta como máximo los 4 primeros casos', async () => {
    const { transporte, llamadas } = simulado(ok);
    const e = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte, restantes: 4, ...sinEspera });
    expect([e.interacciones, llamadas.length, e.resultados.map(r => r.id)]).toEqual([4, 4, ['C1', 'C2', 'C3', 'C4']]);
    await expect(ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte, restantes: 0, ...sinEspera })).rejects.toThrow('No quedan');
  });

  const carpetaReal = fileURLToPath(new URL('../../../../.local/evidencia/007/contraste-interacciones/', import.meta.url));
  (existsSync(carpetaReal) ? it : it.skip)('las evidencias reales del 2026-12-11 (HTTP 400, diagnóstico C1 y C3 + C2) cuentan 4 consumidas: queda 1 y continuar exige autorización', () => {
    const archivos = leerEvidencias007(carpetaReal);
    expect(interaccionesConsumidas007(archivos)).toBe(4);
    expect(() => comprobarContinuacion007(archivos, huella, 'si')).toThrow('1 restantes');
    expect(() => comprobarContinuacion007(archivos, huella, undefined)).toThrow('AUTORIZO_CONTINUAR_CONTRASTE_007');
  });
});

describe('diagnóstico de una sola interacción (C1), autorizado el 2026-12-11', () => {
  const planC1 = plan.filter(c => c.id === 'C1');

  it('envía exactamente una interacción, la de C1, aunque queden 4 en el cupo acumulado', async () => {
    const { transporte, llamadas } = simulado(ok);
    const e = await ejecutarContraste007(planC1, vigentes, { clave: CLAVE, calibracion, huella, transporte, restantes: Math.min(4, 1), ...sinEspera });
    expect([e.interacciones, llamadas.length, e.resultados.map(r => r.id)]).toEqual([1, 1, ['C1']]);
  });

  it('tiene su propia huella: autorizar el diagnóstico no autoriza el plan completo', () => {
    const huellaC1 = huellaContraste007(planC1, calibracion);
    expect(huellaC1).not.toBe(huella);
    expect(() => comprobarContinuacion007([{ nombre: 'contraste-x.json', contenido: '{"interacciones":1}' }], huella, huellaC1)).toThrow('AUTORIZO_CONTINUAR_CONTRASTE_007');
  });

  it('con HTTP 400 guarda solo el error saneado y se detiene', async () => {
    const { transporte, llamadas } = simulado(() => ({ status: 400, cuerpo: { error: { code: 400, status: 'INVALID_ARGUMENT', message: `Bad schema for ${CLAVE}` } } }));
    const e = await ejecutarContraste007(planC1, vigentes, { clave: CLAVE, calibracion, huella, transporte, restantes: 1, ...sinEspera });
    expect(llamadas).toHaveLength(1);
    expect(e.fallo?.id).toBe('C1');
    expect(e.resultados[0]?.error).toEqual({ codigo: 400, estado: 'INVALID_ARGUMENT', motivos: [], mensaje: 'Bad schema for [CLAVE]' });
    expect(JSON.stringify(e)).not.toContain(CLAVE);
  });
});

describe('calibración aplicable al esquema vigente (sin minItems/maxItems)', () => {
  const t061 = { ...calibracion, huellaBase: huellaBaseT061 };

  it('si la huella ya es la vigente, la usa tal cual', () => {
    expect(calibracionVigente007(calibracion)).toBe(calibracion);
  });

  it('deriva la medición de T061 solo porque el esquema vigente es el de T061 menos minItems/maxItems, y la marca como provisional', () => {
    const d = calibracionVigente007(t061);
    expect(d.huellaBase).toBe(partesFijas007().huella);
    expect([d.tokensBase, d.margenPorEntrada, d.tokensPorEtiqueta]).toEqual([t061.tokensBase, t061.margenPorEntrada, t061.tokensPorEtiqueta]);
    expect(d.evidencia).toContain('provisional');
  });

  it('cualquier otra huella exige una calibración nueva', () => {
    expect(() => calibracionVigente007({ ...calibracion, huellaBase: 'e'.repeat(64) })).toThrow('calibración nueva');
  });

  const propuestaReal = fileURLToPath(new URL('../../../../.local/evidencia/007/calibracion-tokens/propuesta-2026-12-10T22-50-31-542Z.json', import.meta.url));
  (existsSync(propuestaReal) ? it : it.skip)('la propuesta real de T061 se deriva sin error', () => {
    const real = (JSON.parse(readFileSync(propuestaReal, 'utf8')) as { calibracion: CalibracionVocabulario007 }).calibracion;
    expect(real.huellaBase).toBe(huellaBaseT061);
    expect(calibracionVigente007(real).tokensBase).toBe(319);
  });
});

describe('diagnóstico saneado de errores del proveedor', () => {
  it('registra código, estado, motivos y mensaje recortado, sin la clave ni cadenas con forma de clave', async () => {
    // Cadenas con la forma de una clave de Google, construidas en ejecución: ningún valor con formato de clave queda literal en el repositorio.
    const formaApiKey = ['AI', 'za', 'Sy', 'F'.repeat(33)].join('');
    const formaAuthKey = ['AQ', '.', 'Ab8', 'F'.repeat(24)].join('');
    const cuerpo = { error: { code: 400, status: 'INVALID_ARGUMENT', message: `Invalid value at 'response_format' (${CLAVE}) ${formaApiKey} ${formaAuthKey}\n${'x'.repeat(900)}`, details: [{ reason: 'API_KEY_INVALID' }, { otro: 1 }] } };
    const e = sanearError007(cuerpo, CLAVE)!;
    expect([e.codigo, e.estado, e.motivos]).toEqual([400, 'INVALID_ARGUMENT', ['API_KEY_INVALID']]);
    expect(e.mensaje!.length).toBeLessThanOrEqual(500);
    expect(e.mensaje).toContain("Invalid value at 'response_format'");
    for (const prohibido of [CLAVE, formaApiKey.slice(0, 6), formaAuthKey.slice(0, 6), '\n']) expect(e.mensaje).not.toContain(prohibido);
    expect(sanearError007({ otra: 1 }, CLAVE)).toBeUndefined();
    expect(sanearError007(null, CLAVE)).toBeUndefined();
  });

  it('el resultado de una interacción fallida incluye el error saneado; una exitosa no lleva error', async () => {
    const { transporte } = simulado((c, n) => (n === 1 ? ok(c) : { status: 400, cuerpo: { error: { code: 'invalid_request', message: `campo ${CLAVE} no válido` } } }));
    const e = await ejecutarContraste007(plan, vigentes, { clave: CLAVE, calibracion, huella, transporte, ...sinEspera });
    expect(e.resultados[0]!.error).toBeUndefined();
    expect(e.resultados[1]!.error).toEqual({ codigo: 'invalid_request', estado: null, motivos: [], mensaje: 'campo [CLAVE] no válido' });
    expect(JSON.stringify(e)).not.toContain(CLAVE);
  });
});

describe('modo contraste-c3-c2 (preparado el 2026-12-11; ejecución real no autorizada)', () => {
  const planC3C2 = planModo007(plan, 'contraste-c3-c2');
  const huellaC3C2 = huellaContraste007(planC3C2, calibracion);
  const cuerpos = (ll: { peticion: PeticionTransporte007 }[]) => ll.map(l => JSON.parse(l.peticion.body) as Record<string, unknown>);

  it('ejecuta C3 primero y C2 después, con datos ficticios o del corpus sintético', () => {
    expect(planC3C2.map(c => c.id)).toEqual(['C3', 'C2']);
    expect(planC3C2[0]!.texto).toBe(textoLargoFicticio007);
    expect(planC3C2[1]!.texto).toBe(textoCorpus('D705-09'));
    expect(huellaC3C2).not.toBe(huella);
  });

  it('gasta como máximo 2 y conserva 1 de reserva del cupo acumulado', () => {
    expect(topeModo007(3, 'contraste-c3-c2')).toBe(2);
    expect(topeModo007(5, 'contraste-c3-c2')).toBe(2);
    expect(topeModo007(2, 'contraste-c3-c2')).toBe(1);
    expect(() => topeModo007(1, 'contraste-c3-c2')).toThrow('reserva');
    expect(() => topeModo007(0, 'contraste-c3-c2')).toThrow('reserva');
    expect(topeModo007(1, 'diagnostico-c1')).toBe(1);
  });

  it('con 3 restantes envía exactamente 2 interacciones (C3 con 73 etiquetas y C2 con las 14 categorías) y valida ambas salidas', async () => {
    const { transporte, llamadas } = simulado(ok);
    const e = await ejecutarContraste007(planC3C2, vigentes, { clave: CLAVE, calibracion, huella: huellaC3C2, transporte, restantes: topeModo007(3, 'contraste-c3-c2'), ...sinEspera });
    expect(e.fallo).toBeUndefined();
    expect([e.interacciones, llamadas.length, e.resultados.map(r => r.id)]).toEqual([2, 2, ['C3', 'C2']]);
    expect(e.resultados.map(r => r.etiquetas)).toEqual([73, 14]);
    expect(e.resultados.every(r => r.cotaCalibrada <= 2048)).toBe(true);
    const categorias = new Set(vigentes.filter(v => v.categoriaPadreId === null).map(v => v.nombre));
    expect(new Set(enumEnviado(cuerpos(llamadas)[1]!))).toEqual(categorias);
    expect(e.resultados.every(r => r.validacion?.valida === true && r.validacion.enCatalogo === 1 && r.validacion.enVocabularioEnviado === 1)).toBe(true);
  });

  it('C3 y C2 son independientes: cada una es una interacción completa sin estado compartido y su cuerpo es idéntico ejecutada sola o en el modo', async () => {
    const juntos = simulado(ok);
    await ejecutarContraste007(planC3C2, vigentes, { clave: CLAVE, calibracion, huella: huellaC3C2, transporte: juntos.transporte, restantes: 2, ...sinEspera });
    for (const [i, caso] of planC3C2.entries()) {
      const solo = simulado(ok);
      const e = await ejecutarContraste007([caso], vigentes, { clave: CLAVE, calibracion, huella: huellaC3C2, transporte: solo.transporte, restantes: 1, ...sinEspera });
      expect([e.interacciones, e.fallo]).toEqual([1, undefined]);
      expect(solo.llamadas[0]!.peticion.body).toBe(juntos.llamadas[i]!.peticion.body);
      const c = cuerpos(solo.llamadas)[0]!;
      expect([c['store'], c['background'], c['stream'], 'previous_interaction_id' in c]).toEqual([false, false, false, false]);
    }
  });

  it.each([
    ['HTTP 400', () => ({ status: 400, cuerpo: { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'x' } } })],
    ['HTTP 429', () => ({ status: 429, cuerpo: { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'x' } } })],
    ['interacción incompleta', () => ({ status: 200, cuerpo: interaccion({ estado: 'SIN_CLASIFICACION' }, 300, { status: 'incomplete' }) })],
    ['uso mayor que la cota', () => ({ status: 200, cuerpo: interaccion({ estado: 'SIN_CLASIFICACION' }, 1942) })],
    ['salida con una clasificación inexistente', () => ({ status: 200, cuerpo: interaccion({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: 'Reparación de naves espaciales' }] }) })],
    ['salida que incumple el contrato (4 sugerencias)', () => ({ status: 200, cuerpo: interaccion({ estado: 'PROPUESTA', sugerencias: Array.from({ length: 4 }, () => ({ filtro: 'categoria', nombre: 'x' })) }) })],
  ])('un fallo en C3 (%s) impide enviar C2', async (_n, r) => {
    const { transporte, llamadas } = simulado((c, n) => (n === 1 ? r() : ok(c)));
    const e = await ejecutarContraste007(planC3C2, vigentes, { clave: CLAVE, calibracion, huella: huellaC3C2, transporte, restantes: 2, ...sinEspera });
    expect(llamadas).toHaveLength(1);
    expect([e.interacciones, e.fallo?.id, e.resultados.map(x => x.id)]).toEqual([1, 'C3', ['C3']]);
  });

  it('en C2, una subcategoría del catálogo que no estaba en la lista enviada se rechaza', async () => {
    const sub = vigentes.find(v => v.categoriaPadreId !== null)!;
    const { transporte } = simulado((c, n) => (n === 1 ? ok(c) : { status: 200, cuerpo: interaccion({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: sub.nombre }] }) }));
    const e = await ejecutarContraste007(planC3C2, vigentes, { clave: CLAVE, calibracion, huella: huellaC3C2, transporte, restantes: 2, ...sinEspera });
    expect(e.fallo).toEqual({ id: 'C2', motivo: 'salida-fuera-del-catalogo-o-de-la-lista' });
    expect(e.resultados[1]!.validacion).toMatchObject({ contrato: true, enCatalogo: 1, enVocabularioEnviado: 0, valida: false });
  });

  it('la validación acepta estados sin propuesta y exige padre y nombre oficiales', async () => {
    const enviado = vigentes.map(v => ({ nombre: v.nombre, padre: v.nombrePadre }));
    await expect(validarSalidaContraste007({ estado: 'SIN_CLASIFICACION' }, vigentes, enviado)).resolves.toMatchObject({ valida: true, sugerencias: 0 });
    const sub = vigentes.find(v => v.categoriaPadreId !== null)!;
    await expect(validarSalidaContraste007({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: sub.nombre, padre: 'Padre inexistente' }] }, vigentes, enviado))
      .resolves.toMatchObject({ contrato: true, enCatalogo: 0, valida: false });
    await expect(validarSalidaContraste007('no es JSON de salida', vigentes, enviado)).resolves.toMatchObject({ contrato: false, valida: false });
  });

  it('no se repite: con evidencia de la misma huella se niega aunque haya autorización', () => {
    const previo = [{ nombre: 'contraste-inicio-a.json', contenido: JSON.stringify({ huellaConfiguracion: huellaC3C2, interacciones: null }) }];
    expect(() => comprobarNoRepetida007(previo, huellaC3C2)).toThrow('ya se realizó');
    expect(() => comprobarNoRepetida007(previo, huella)).not.toThrow();
  });

  const carpetaReal = fileURLToPath(new URL('../../../../.local/evidencia/007/contraste-interacciones/', import.meta.url));
  const propuestaReal = fileURLToPath(new URL('../../../../.local/evidencia/007/calibracion-tokens/propuesta-2026-12-10T22-50-31-542Z.json', import.meta.url));
  (existsSync(propuestaReal) ? it : it.skip)('con la calibración real derivada, C3 tiene cota 1 941 y C2 584 (≤ 2 048)', async () => {
    const real = calibracionVigente007((JSON.parse(readFileSync(propuestaReal, 'utf8')) as { calibracion: CalibracionVocabulario007 }).calibracion);
    const e = await ejecutarContraste007(planC3C2, vigentes, { clave: CLAVE, calibracion: real, huella: huellaContraste007(planC3C2, real), transporte: simulado(ok).transporte, restantes: 2, ...sinEspera });
    expect(e.resultados.map(r => [r.id, r.etiquetas, r.cotaCalibrada])).toEqual([['C3', 73, 1941], ['C2', 14, 584]]);
  });

  (existsSync(propuestaReal) ? it : it.skip)('T047: con la calibración real derivada, la cota del catálogo vigente completo está acreditada (cotaAcreditada === true)', () => {
    const real = calibracionVigente007((JSON.parse(readFileSync(propuestaReal, 'utf8')) as { calibracion: CalibracionVocabulario007 }).calibracion);
    const adaptador = new GeminiInteractions007({ claveApi: CLAVE, modelo: 'gemini-3.5-flash-lite', calibracion: real, transporte: async () => { throw new Error('sin red'); } });
    const completo = vigentes.map(v => ({ nombre: v.nombre, padre: v.nombrePadre }));
    expect(adaptador.cotaAcreditada(completo)).toBe(true);
    expect(adaptador.cotaAcreditada(completo.filter(v => v.padre === null))).toBe(true);
    // Sin calibración no hay acreditación (el modo real seguiría bloqueado).
    expect(new GeminiInteractions007({ claveApi: CLAVE, modelo: 'gemini-3.5-flash-lite', transporte: async () => { throw new Error('sin red'); } }).cotaAcreditada(completo)).toBe(false);
  });

  (existsSync(carpetaReal) ? it : it.skip)('con las evidencias reales: queda 1 (la reserva), C3 + C2 no se repite ni puede tocar la reserva, C1 tampoco se repite y su referencia es 136', () => {
    const archivos = leerEvidencias007(carpetaReal);
    expect(5 - interaccionesConsumidas007(archivos)).toBe(1);
    expect(() => topeModo007(5 - interaccionesConsumidas007(archivos), 'contraste-c3-c2')).toThrow('reserva');
    expect(() => comprobarNoRepetida007(archivos, '2acfa9521b2456a00dca6eed088f23338ce5c6c28241bc6d435d75fa17b37d75')).toThrow('ya se realizó');
    expect(() => comprobarNoRepetida007(archivos, '050de7e4b260344e1e3b7f156aeee5890ad4838c18ed2792a77dbdadb146dede')).toThrow('ya se realizó');
    expect(referenciaC1007(archivos)).toEqual({ evidencia: 'contraste-2026-12-11T16-55-54-455Z.json', totalInputTokens: 136 });
  });
});
