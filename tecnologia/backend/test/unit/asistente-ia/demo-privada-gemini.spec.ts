import { inspect } from 'node:util';
import { describe, expect, it, jest } from '@jest/globals';
import { ErrorAplicacion } from '../../../src/compartido/dominio/errores.js';
import {
  AdmisionRestringida007, configurarAsistenciaDesdeEntorno007, cuentaAdmitida007, leerCuentasPermitidas007, limitesDemoPrivada007, maximoCuentasDemo007,
  reservaNanoDemo007,
} from '../../../src/composicion/asistencia-gemini-privada-007.js';
import type { ConfiguracionAsistencia007 } from '../../../src/composicion/configuracion-asistencia-007.js';
import type { CalibracionVocabulario007 } from '../../../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import { InterpretarBusqueda } from '../../../src/modulos/catalogo/aplicacion/interpretar-busqueda.js';
import type {
  AdmisionAsistencia007, ClasificacionVigente007, DecisionAdmision007, ResultadoIntento007, SenalCircuito007,
} from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { ResolverClasificacionesAsistidas } from '../../../src/modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import {
  GeminiInteractions007, type OpcionesGemini007, partesFijas007, type PeticionTransporte007, type RespuestaTransporte007, type Transporte007, urlInteracciones007,
} from '../../../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { evaluarPrivacidad } from '../../../src/modulos/catalogo/infraestructura/privacidad-descripcion.js';
import { BusquedasAsistidasController, type ServiciosAsistencia007 } from '../../../src/modulos/catalogo/presentacion/busquedas-asistidas.controller.js';
import { leerCorpusD705 } from '../../soporte/asistente-ia/evaluacion-d705.js';

/**
 * Demostración privada de la 007 con Gemini conectado a la aplicación (2026-12-13). **Solo simuladores**: ningún caso sale a la red ni usa una clave real.
 * Comprueba que el modo sigue deshabilitado por omisión, que exige configuración explícita, que restringe las cuentas, que acota el presupuesto y que
 * la clave no aparece en errores, serializaciones ni inspecciones.
 */
const CLAVE = 'CLAVE-FICTICIA-DEMO-0123456789-NO-REAL';
const DEMO = '5f0c7a52-3b1e-4c8d-9a6f-0d2e4b6c8a10';
const PERMITIDA = '0b6f3c1e-7a2d-4e59-8c41-2f9d6e8a1b30';
const AJENA = '9e1d2c3b-4a5f-4678-9abc-def012345678';
const ENV = {
  ASISTENCIA_IA_MODO: 'gemini-demo-privada', ASISTENCIA_IA_DEMOSTRACION: DEMO, ASISTENCIA_IA_CUENTAS_PERMITIDAS: PERMITIDA,
  ASISTENCIA_IA_MAX_INTENTOS: '30', GEMINI_API_KEY: CLAVE,
} as const;
const sinRed: Transporte007 = async () => { throw new Error('no debe llamarse'); };
const fabricaSinRed = (o: OpcionesGemini007) => new GeminiInteractions007({ ...o, transporte: sinRed });

function respuesta(status: number, cuerpo: unknown): RespuestaTransporte007 {
  const texto = JSON.stringify(cuerpo);
  return { status, headers: { get: () => null }, text: async () => texto };
}
const interaccion = (salida: unknown) => ({
  id: 'int-ficticia', status: 'completed', model: 'gemini-3.5-flash-lite',
  steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(salida) }] }],
  usage: { total_input_tokens: 900, total_output_tokens: 30, total_thought_tokens: 0, total_tokens: 930 },
});

describe('configuración de la demostración privada', () => {
  it('sigue deshabilitada por omisión y el modo público gemini sigue rechazado', () => {
    expect(configurarAsistenciaDesdeEntorno007({}, fabricaSinRed)).toEqual({ modo: 'deshabilitada' });
    expect(configurarAsistenciaDesdeEntorno007({ ASISTENCIA_IA_MODO: 'deshabilitada', GEMINI_API_KEY: CLAVE }, fabricaSinRed)).toEqual({ modo: 'deshabilitada' });
    expect(() => configurarAsistenciaDesdeEntorno007({ ...ENV, ASISTENCIA_IA_MODO: 'gemini' }, fabricaSinRed)).toThrow();
    expect(() => configurarAsistenciaDesdeEntorno007({ ...ENV, ASISTENCIA_IA_MODO: 'simulada' }, fabricaSinRed)).toThrow();
  });

  it('se compone solo con todas las variables explícitas', () => {
    const fabrica = jest.fn(fabricaSinRed);
    const c = configurarAsistenciaDesdeEntorno007(ENV, fabrica);
    expect(c).toMatchObject({ modo: 'gemini-demo-privada', demostracion: DEMO, limites: { intentos: 30, presupuestoNano: 30 * reservaNanoDemo007, diaGlobal: 30 } });
    expect(fabrica).toHaveBeenCalledWith({ claveApi: CLAVE, modelo: 'gemini-3.5-flash-lite' });
    for (const falta of ['ASISTENCIA_IA_DEMOSTRACION', 'ASISTENCIA_IA_CUENTAS_PERMITIDAS', 'ASISTENCIA_IA_MAX_INTENTOS', 'GEMINI_API_KEY'] as const) {
      expect(() => configurarAsistenciaDesdeEntorno007({ ...ENV, [falta]: undefined }, fabricaSinRed)).toThrow(falta);
    }
  });

  it.each([['0'], ['151'], ['-1'], ['1e2'], ['30.5'], ['abc']])('rechaza el tope de intentos %s', valor => {
    expect(() => configurarAsistenciaDesdeEntorno007({ ...ENV, ASISTENCIA_IA_MAX_INTENTOS: valor }, fabricaSinRed)).toThrow('ASISTENCIA_IA_MAX_INTENTOS');
  });

  it.each(['CI', 'GITHUB_ACTIONS'])('no se compone en CI (%s)', marca => {
    expect(() => configurarAsistenciaDesdeEntorno007({ ...ENV, [marca]: 'true' }, fabricaSinRed)).toThrow(marca);
  });

  it('valida la lista cerrada de cuentas', () => {
    expect([...leerCuentasPermitidas007(` ${PERMITIDA.toUpperCase()} , ${AJENA},${PERMITIDA}`)]).toEqual([PERMITIDA, AJENA]);
    expect(() => leerCuentasPermitidas007('')).toThrow();
    expect(() => leerCuentasPermitidas007('cuenta-ficticia-d705-1')).toThrow('UUID');
    const demasiadas = Array.from({ length: maximoCuentasDemo007 + 1 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`).join(',');
    expect(() => leerCuentasPermitidas007(demasiadas)).toThrow('máximo');
  });

  it('acota el presupuesto: 150 intentos como máximo, unos US$0,19 de referencia', () => {
    expect(limitesDemoPrivada007(150)).toEqual({ intentos: 150, presupuestoNano: 188_160_000, diaGlobal: 150 });
    expect(limitesDemoPrivada007(5)).toEqual({ intentos: 5, presupuestoNano: 6_272_000, diaGlobal: 5 });
  });

  it('la calibración es opcional y, si se indica, debe corresponder al modelo y a las instrucciones vigentes', () => {
    const valida = { modelo: 'gemini-3.5-flash-lite', huellaBase: partesFijas007().huella, tokensBase: 319, tokensPorEtiqueta: { Pintura: 2 }, margenPorEntrada: 2, evidencia: 'prueba' };
    const fabrica = jest.fn(fabricaSinRed);
    const leer = (contenido: unknown) => () => JSON.stringify(contenido);
    configurarAsistenciaDesdeEntorno007({ ...ENV, ASISTENCIA_IA_CALIBRACION: '/config/calibracion.json' }, fabrica, leer({ provisional: true, calibracion: valida }));
    expect(fabrica).toHaveBeenLastCalledWith({ claveApi: CLAVE, modelo: 'gemini-3.5-flash-lite', calibracion: valida });
    const con = (contenido: unknown) => () => configurarAsistenciaDesdeEntorno007({ ...ENV, ASISTENCIA_IA_CALIBRACION: '/config/c.json' }, fabricaSinRed, leer(contenido));
    expect(con({ ...valida, modelo: 'otro' })).toThrow('otro modelo');
    expect(con({ ...valida, huellaBase: '0'.repeat(64) })).toThrow('instrucciones');
    expect(con({ ...valida, tokensBase: -1 })).toThrow('formato');
    expect(() => configurarAsistenciaDesdeEntorno007({ ...ENV, ASISTENCIA_IA_CALIBRACION: '/secreto/ruta.json' }, fabricaSinRed, () => { throw new Error('ENOENT /secreto/ruta.json'); }))
      .toThrow(/^Demostración privada 007: no se pudo leer ASISTENCIA_IA_CALIBRACION\.$/);
  });

  it('la clave no aparece en errores, serializaciones ni inspecciones', () => {
    const mensajes: string[] = [];
    for (const env of [{ ...ENV, GEMINI_API_KEY: 'corta' }, { ...ENV, GEMINI_API_KEY: `${CLAVE} con espacios` }, { ...ENV, ASISTENCIA_IA_DEMOSTRACION: 'x' }]) {
      try { configurarAsistenciaDesdeEntorno007(env, o => new GeminiInteractions007(o)); } catch (e) { mensajes.push(String(e), inspect(e)); }
    }
    expect(mensajes).toHaveLength(6);
    const c = configurarAsistenciaDesdeEntorno007(ENV, o => new GeminiInteractions007(o));
    for (const texto of [...mensajes, JSON.stringify(c), inspect(c, { depth: 5 }), inspect(c, { depth: 5, showHidden: true })]) expect(texto).not.toContain(CLAVE);
  });
});

describe('acceso restringido a las cuentas permitidas', () => {
  const config = configurarAsistenciaDesdeEntorno007(ENV, fabricaSinRed);

  it('solo las cuentas de la lista quedan admitidas; los demás modos no restringen', () => {
    expect(cuentaAdmitida007(config, PERMITIDA)).toBe(true);
    expect(cuentaAdmitida007(config, PERMITIDA.toUpperCase())).toBe(true);
    expect(cuentaAdmitida007(config, AJENA)).toBe(false);
    expect(cuentaAdmitida007({ modo: 'deshabilitada' }, AJENA)).toBe(true);
  });

  it('la admisión no reserva ni despacha para una cuenta ajena', async () => {
    const interna: AdmisionAsistencia007 = {
      admitir: jest.fn(async (): Promise<DecisionAdmision007> => ({ tipo: 'reservada', id: 'r1' })),
      despachar: async (_id, iniciar) => ({ enviado: true, resultado: iniciar() }),
      finalizar: jest.fn(async () => undefined), abandonar: jest.fn(async () => undefined),
    };
    const restringida = new AdmisionRestringida007(interna, new Set([PERMITIDA]));
    expect(await restringida.admitir(AJENA, 'k', 'texto')).toEqual({ tipo: 'indisponible' });
    expect(interna.admitir).not.toHaveBeenCalled();
    expect(await restringida.admitir(PERMITIDA, 'k', 'texto')).toEqual({ tipo: 'reservada', id: 'r1' });
    expect(interna.admitir).toHaveBeenCalledWith(PERMITIDA, 'k', 'texto');
  });

  it('el controlador responde la indisponibilidad permanente a una cuenta ajena sin invocar la interpretación', async () => {
    const ejecutar = jest.fn(async (..._args: unknown[]) => ({ estado: 'SIN_CLASIFICACION' as const, mensaje: 'm' }));
    const interpretar = { iniciarPlazo: () => undefined, ejecutar } as unknown as InterpretarBusqueda;
    const servicios: ServiciosAsistencia007 = { interpretar, confirmar: {} as ServiciosAsistencia007['confirmar'], cuentaAdmitida: c => cuentaAdmitida007(config, c) };
    const usuarios = (cuentaId: string) => ({ exigir: jest.fn(async () => ({ cuentaId, sesionId: 's', perfiles: ['cliente'] as const })) });
    const req = (cuentaId: string) => ({ headers: { authorization: `Bearer ${'t'.repeat(43)}` }, get: () => 'clave-1', cuentaId });
    const ajeno = new BusquedasAsistidasController(servicios, usuarios(AJENA) as never);
    await expect(ajeno.interpretar(req(AJENA) as never, { descripcion: 'Pintar una pared' })).rejects.toMatchObject({
      http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE', detalles: [{ motivo: 'deshabilitada' }],
    });
    expect(ejecutar).not.toHaveBeenCalled();
    const permitido = new BusquedasAsistidasController(servicios, usuarios(PERMITIDA) as never);
    await expect(permitido.interpretar(req(PERMITIDA) as never, { descripcion: 'Pintar una pared' })).resolves.toEqual({ estado: 'SIN_CLASIFICACION', mensaje: 'm' });
    expect(ejecutar).toHaveBeenCalledWith(PERMITIDA, 'clave-1', { descripcion: 'Pintar una pared' }, undefined);
  });
});

describe('flujo completo con el adaptador real y transporte simulado', () => {
  // Catálogo de referencia del corpus D-705 (tamaño realista); como en su evaluación, los nombres hacen de identificadores ficticios.
  const corpus = leerCorpusD705();
  const vigentes: ClasificacionVigente007[] = corpus.catalogoReferencia.clasificaciones.map(c => ({
    id: c.nombre, nombre: c.nombre, categoriaPadreId: c.padre, nombrePadre: c.padre,
  }));
  const ladrillo = vigentes.find(v => v.nombre === 'Muros de ladrillo y bloque (albañilería)')!;

  /** Admisión en memoria que reserva siempre: la cuota duradera se prueba en `cuotas-y-circuito`. */
  function admision() {
    const finalizados: { resultado: ResultadoIntento007; senal: SenalCircuito007 }[] = [];
    const a: AdmisionAsistencia007 = {
      admitir: async () => ({ tipo: 'reservada', id: 'r1' }),
      despachar: async (_id, iniciar) => ({ enviado: true, resultado: iniciar() }),
      finalizar: async (_id, resultado, senal) => { finalizados.push({ resultado, senal }); },
      abandonar: async () => undefined,
    };
    return { a, finalizados };
  }
  /** Calibración ficticia con la huella vigente (como la de D-705: base medida y coste por etiqueta). */
  const calibracion: CalibracionVocabulario007 = {
    modelo: 'gemini-3.5-flash-lite', huellaBase: partesFijas007().huella, tokensBase: 319, margenPorEntrada: 2, evidencia: 'prueba',
    tokensPorEtiqueta: Object.fromEntries(vigentes.map(v => [v.nombre, Math.ceil(v.nombre.length / 4)])),
  };
  function componer(t: Transporte007, calibrada = true) {
    const env = calibrada ? { ...ENV, ASISTENCIA_IA_CALIBRACION: '/config/calibracion.json' } : ENV;
    const config = configurarAsistenciaDesdeEntorno007(env, o => new GeminiInteractions007({ ...o, transporte: t }), () => JSON.stringify(calibracion)) as Extract<ConfiguracionAsistencia007, { modo: 'gemini-demo-privada' }>;
    const { a, finalizados } = admision();
    const vigentesFn = async () => vigentes;
    const caso = new InterpretarBusqueda({
      interprete: config.interprete, admision: new AdmisionRestringida007(a, config.cuentasPermitidas), privacidad: evaluarPrivacidad,
      resolver: new ResolverClasificacionesAsistidas({ vigentes: vigentesFn }), vocabulario: { vigentes: vigentesFn },
    });
    return { caso, finalizados };
  }

  it('un único POST al host fijo, sin almacenar la interacción, y alternativas resueltas contra el catálogo', async () => {
    const llamadas: { url: string; peticion: PeticionTransporte007 }[] = [];
    const { caso, finalizados } = componer(async (url, peticion) => {
      llamadas.push({ url, peticion });
      return respuesta(200, interaccion({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: ladrillo.nombre }] }));
    });
    const propuesta = await caso.ejecutar(PERMITIDA, 'clave-1', { descripcion: 'Quiero levantar un muro de ladrillo en mi patio' });
    expect(propuesta).toEqual({ estado: 'PROPUESTA', alternativas: [expect.objectContaining({ filtro: 'especialidad', clasificacionId: ladrillo.id, nombre: ladrillo.nombre, nombrePadre: 'Albañilería y muros' })] });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]!.url).toBe(urlInteracciones007);
    expect(llamadas[0]!.peticion).toMatchObject({ method: 'POST', redirect: 'error', headers: { 'x-goog-api-key': CLAVE } });
    const cuerpo = JSON.parse(llamadas[0]!.peticion.body) as { response_format: { schema: { properties: { sugerencias: { items: { properties: { nombre: { enum: string[] } } } } } } } };
    expect(cuerpo).toMatchObject({ model: 'gemini-3.5-flash-lite', store: false, stream: false, background: false, generation_config: { max_output_tokens: 256 } });
    // Con la calibración, el vocabulario cerrado completo cabe en los 2 048 tokens de D-704a.
    expect(cuerpo.response_format.schema.properties.sugerencias.items.properties.nombre.enum).toHaveLength(vigentes.length);
    expect(finalizados).toEqual([{ resultado: { tipo: 'propuesta', propuesta }, senal: 'exito' }]);
  });

  it('sin calibración envía un vocabulario reducido que cabe en la cota y sigue resolviendo categorías', async () => {
    const enums: string[][] = [];
    const raiz = vigentes.find(v => v.nombre === 'Albañilería y muros')!;
    const { caso } = componer(async (_url, peticion) => {
      enums.push((JSON.parse(peticion.body) as { response_format: { schema: { properties: { sugerencias: { items: { properties: { nombre: { enum: string[] } } } } } } } })
        .response_format.schema.properties.sugerencias.items.properties.nombre.enum);
      return respuesta(200, interaccion({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: raiz.nombre }] }));
    }, false);
    const propuesta = await caso.ejecutar(PERMITIDA, 'clave-5', { descripcion: 'Levantar un muro' });
    expect(propuesta).toEqual({ estado: 'PROPUESTA', alternativas: [expect.objectContaining({ filtro: 'categoria', clasificacionId: raiz.id })] });
    expect(enums[0]!.length).toBeLessThan(vigentes.length);
    expect(enums[0]).toContain(raiz.nombre);
  });

  it('con datos personales no envía nada y pide corregir', async () => {
    const t = jest.fn(sinRed);
    const { caso } = componer(t);
    await expect(caso.ejecutar(PERMITIDA, 'clave-2', { descripcion: 'Llamar al 900 000 001 para reparar el muro' })).rejects.toMatchObject({ http: 422 });
    expect(t).not.toHaveBeenCalled();
  });

  it('una cuenta ajena no llega al proveedor', async () => {
    const t = jest.fn(sinRed);
    const { caso } = componer(t);
    await expect(caso.ejecutar(AJENA, 'clave-3', { descripcion: 'Pintar una pared' })).rejects.toMatchObject({ http: 503 });
    expect(t).not.toHaveBeenCalled();
  });

  it.each([
    ['error HTTP', async () => respuesta(500, { error: 'x' })],
    ['saturación', async () => respuesta(429, { error: 'x' })],
    ['red caída', async () => { throw new Error('sin red'); }],
    ['salida fuera de contrato', async () => respuesta(200, interaccion({ estado: 'PROPUESTA', sugerencias: [], extra: 1 }))],
  ] as const)('si Gemini falla (%s) responde 503 y la búsqueda manual sigue disponible', async (_caso, responder) => {
    let n = 0;
    const { caso, finalizados } = componer(async () => { n++; return responder(); });
    const error = await caso.ejecutar(PERMITIDA, 'clave-4', { descripcion: 'Arreglar una fuga en el baño' }).catch(e => e as ErrorAplicacion);
    expect(error).toBeInstanceOf(ErrorAplicacion);
    expect(error).toMatchObject({ http: 503, message: expect.stringContaining('filtros de búsqueda') });
    expect(n).toBe(1);
    expect(finalizados).toHaveLength(1);
    expect(JSON.stringify(error)).not.toContain(CLAVE);
  });
});
