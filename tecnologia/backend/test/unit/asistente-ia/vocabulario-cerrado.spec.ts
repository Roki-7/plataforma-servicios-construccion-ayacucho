import { describe, expect, it, jest } from '@jest/globals';
import { dependenciaNoDisponible } from '../../../src/compartido/dominio/errores.js';
import { InterpretarBusqueda, mensajes007 } from '../../../src/modulos/catalogo/aplicacion/interpretar-busqueda.js';
import type {
  AdmisionAsistencia007, CandidataVocabulario007, ClasificacionVigente007, ControlInterpretacion007, InterpreteNecesidad007, ResultadoIntento007, SenalCircuito007,
} from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { ResolverClasificacionesAsistidas } from '../../../src/modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import { enVocabulario007, seleccionarVocabulario007 } from '../../../src/modulos/catalogo/aplicacion/vocabulario-asistido-007.js';
import { evaluarPrivacidad } from '../../../src/modulos/catalogo/infraestructura/privacidad-descripcion.js';

/**
 * Decisión I-4, opción A · Vocabulario cerrado con simuladores. Selección completa o progresiva por categorías, validación de la salida contra la lista
 * enviada y contra los identificadores oficiales vigentes, aclaración o búsqueda manual cuando no hay clasificación válida, y consumo: ningún rechazo
 * previo reserva cuota ni llama al intérprete.
 */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const raiz = (n: number, nombre: string): ClasificacionVigente007 => ({ id: id(n), nombre, categoriaPadreId: null, nombrePadre: null });
const hija = (n: number, nombre: string, padre: ClasificacionVigente007): ClasificacionVigente007 => ({ id: id(n), nombre, categoriaPadreId: padre.id, nombrePadre: padre.nombre });
const construccion = raiz(1, 'Construcción');
const mantenimiento = raiz(2, 'Mantenimiento');
const sanitarias = raiz(3, 'Instalaciones sanitarias');
const catalogo: ClasificacionVigente007[] = [
  construccion, mantenimiento, sanitarias,
  hija(11, 'Muros de ladrillo', construccion), hija(12, 'Reparación', construccion), hija(13, 'Techos y coberturas de calamina y teja andina', construccion),
  hija(21, 'Reparación', mantenimiento),
  hija(31, 'Griferías', sanitarias),
];
/** Coste ficticio: 10 por entrada más 1 por carácter del texto, para dirigir la selección. */
const costePorEntrada = (texto: string, v?: readonly CandidataVocabulario007[]) => (v === undefined ? 1 : 10 * v.length + [...texto].length);

describe('selección del vocabulario', () => {
  it('envía el catálogo completo cuando cabe', () => {
    const s = seleccionarVocabulario007(catalogo, v => 100 + v.length);
    expect(s).toMatchObject({ completo: true });
    expect(s!.vocabulario).toHaveLength(catalogo.length);
    expect(s!.vocabulario[3]).toEqual({ nombre: 'Muros de ladrillo', padre: 'Construcción' });
  });

  it('si no cabe, incluye todas las categorías y grupos completos de subcategorías, del más barato al más caro, mientras quepan', () => {
    // Coste por caracteres: el grupo de Construcción es el más largo y no cabe; Mantenimiento y Sanitarias sí.
    const coste = (v: readonly CandidataVocabulario007[]) => 1500 + v.reduce((s, c) => s + c.nombre.length * 4, 0);
    const s = seleccionarVocabulario007(catalogo, coste)!;
    expect(s.completo).toBe(false);
    expect(s.vocabulario.map(v => v.nombre)).toEqual(['Construcción', 'Mantenimiento', 'Instalaciones sanitarias', 'Griferías', 'Reparación']);
    expect(s.vocabulario.find(v => v.nombre === 'Reparación')).toEqual({ nombre: 'Reparación', padre: 'Mantenimiento' });
    expect(s.cota).toBeLessThanOrEqual(2048);
  });

  it('devuelve null si ni las categorías caben o si el catálogo está vacío', () => {
    expect(seleccionarVocabulario007(catalogo, () => 2049)).toBeNull();
    expect(seleccionarVocabulario007([], () => 1)).toBeNull();
  });

  it('la pertenencia compara nombre normalizado y, si se indica, el padre', () => {
    const v = [{ nombre: 'Reparación', padre: 'Mantenimiento' }, { nombre: 'Griferías', padre: 'Instalaciones sanitarias' }];
    expect(enVocabulario007({ filtro: 'categoria', nombre: ' REPARACION ' }, v)).toBe(true);
    expect(enVocabulario007({ filtro: 'categoria', nombre: 'reparación', padre: 'mantenimiento' }, v)).toBe(true);
    expect(enVocabulario007({ filtro: 'categoria', nombre: 'Reparación', padre: 'Construcción' }, v)).toBe(false);
    expect(enVocabulario007({ filtro: 'categoria', nombre: 'Muros de ladrillo' }, v)).toBe(false);
  });
});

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
function interprete(responder: (texto: string, control: ControlInterpretacion007) => unknown, cota = costePorEntrada) {
  const controles: ControlInterpretacion007[] = [];
  const i: InterpreteNecesidad007 = {
    cotaEntrada: (texto, v) => cota(texto, v),
    interpretar: async (texto, control) => { controles.push(control); return responder(texto, control); },
  };
  return { i, controles };
}
function casoDeUso(i: InterpreteNecesidad007, a: AdmisionAsistencia007, vigentes: () => Promise<readonly ClasificacionVigente007[]> = async () => catalogo) {
  const fuente = { vigentes: jest.fn(vigentes) };
  return { uc: new InterpretarBusqueda({ interprete: i, admision: a, resolver: new ResolverClasificacionesAsistidas(fuente), privacidad: evaluarPrivacidad, vocabulario: fuente }), fuente };
}
const ejecutar = (uc: InterpretarBusqueda, descripcion: string) => uc.ejecutar('cuenta', 'clave', { descripcion });

describe('interpretación con lista cerrada', () => {
  it('envía el vocabulario vigente y resuelve la clasificación propuesta a su identificador oficial', async () => {
    const { i, controles } = interprete(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Griferías', padre: 'Instalaciones sanitarias' }] }));
    const { a, cierres } = admision();
    expect(await ejecutar(casoDeUso(i, a).uc, 'Gotea el caño de la cocina')).toEqual({ estado: 'PROPUESTA', alternativas: [{
      filtro: 'categoria', clasificacionId: id(31), nombre: 'Griferías', categoriaPadreId: id(3), nombrePadre: 'Instalaciones sanitarias' }] });
    expect(controles).toHaveLength(1);
    expect(controles[0]!.vocabulario).toHaveLength(catalogo.length);
    expect(cierres.map(c => c.senal)).toEqual(['exito']);
  });

  it('desambigua homónimos por el padre y ofrece hasta tres alternativas válidas (caso con varios trabajos)', async () => {
    const { i } = interprete(() => ({ estado: 'PROPUESTA', sugerencias: [
      { filtro: 'categoria', nombre: 'Reparación', padre: 'Mantenimiento' }, { filtro: 'categoria', nombre: 'Muros de ladrillo', padre: 'Construcción' },
      { filtro: 'especialidad', nombre: 'Griferías', padre: 'Instalaciones sanitarias' }] }));
    const r = await ejecutar(casoDeUso(i, admision().a).uc, 'Reparar la casa, levantar un muro y cambiar la grifería');
    expect(r.estado === 'PROPUESTA' && r.alternativas.map(x => x.clasificacionId)).toEqual([id(21), id(11), id(31)]);
  });

  it('un homónimo sin padre es ambiguo: no se aplica y se ofrece corregir o usar los filtros', async () => {
    const { i } = interprete(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Reparación' }] }));
    expect(await ejecutar(casoDeUso(i, admision().a).uc, 'Reparación general')).toEqual({ estado: 'SIN_CLASIFICACION', mensaje: mensajes007.sinClasificacion });
  });

  it('descarta lo que no estaba en la lista enviada, aunque exista en el catálogo, y responde sin clasificación con la vía manual', async () => {
    // Progresivo: el grupo de Construcción quedó fuera, así que «Muros de ladrillo» no se ofreció.
    const coste = (texto: string, v?: readonly CandidataVocabulario007[]) => (v === undefined ? 1 : 1500 + v.reduce((s, c) => s + c.nombre.length * 4, 0));
    const { i, controles } = interprete(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Muros de ladrillo', padre: 'Construcción' }] }), coste);
    const { a, cierres } = admision();
    expect(await ejecutar(casoDeUso(i, a).uc, 'Levantar un muro')).toEqual({ estado: 'SIN_CLASIFICACION', mensaje: mensajes007.sinClasificacion });
    expect(controles[0]!.vocabulario!.some(v => v.nombre === 'Muros de ladrillo')).toBe(false);
    expect(cierres.map(c => c.senal)).toEqual(['exito']);
  });

  it('con el progresivo, la categoría raíz sigue siendo seleccionable para que el cliente precise con los filtros', async () => {
    const coste = (texto: string, v?: readonly CandidataVocabulario007[]) => (v === undefined ? 1 : 1500 + v.reduce((s, c) => s + c.nombre.length * 4, 0));
    const { i } = interprete(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Construcción' }] }), coste);
    const r = await ejecutar(casoDeUso(i, admision().a).uc, 'Levantar un muro');
    expect(r.estado === 'PROPUESTA' && r.alternativas.map(x => x.clasificacionId)).toEqual([id(1)]);
  });

  it('una descripción insuficiente pide aclaración con un mensaje de WasiMaki', async () => {
    const { i } = interprete(() => ({ estado: 'ACLARACION_NECESARIA' }));
    expect(await ejecutar(casoDeUso(i, admision().a).uc, 'Necesito que vengan')).toEqual({ estado: 'ACLARACION_NECESARIA', mensaje: mensajes007.aclaracion });
  });

  it('una salida con un nombre inventado fuera del esquema se descarta; con campos ajenos es inválida (503) y cuenta como fallo', async () => {
    const inventada = interprete(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Prestador Juan' }] }));
    expect(await ejecutar(casoDeUso(inventada.i, admision().a).uc, 'Arreglar algo')).toMatchObject({ estado: 'SIN_CLASIFICACION' });
    const ajena = interprete(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Griferías', clasificacionId: id(31) }] }));
    const { a, cierres } = admision();
    await expect(ejecutar(casoDeUso(ajena.i, a).uc, 'Arreglar el caño')).rejects.toMatchObject({ http: 503, codigo: 'RESPUESTA_INTERPRETACION_INVALIDA' });
    expect(cierres.map(c => c.senal)).toEqual(['fallo']);
  });

  it('un error del intérprete responde 503 seguro y señala fallo al circuito, con un solo envío', async () => {
    const { i, controles } = interprete(() => { throw new Error('fallo simulado'); });
    const { a, cierres } = admision();
    await expect(ejecutar(casoDeUso(i, a).uc, 'Arreglar el caño')).rejects.toMatchObject({ http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE' });
    expect(controles).toHaveLength(1);
    expect(cierres.map(c => c.senal)).toEqual(['fallo']);
  });
});

describe('consumo: rechazos previos sin reservar cuota ni llamar', () => {
  it('si el catálogo no puede leerse responde 503 antes de admitir', async () => {
    const { i, controles } = interprete(() => ({ estado: 'SIN_CLASIFICACION' }));
    const { a } = admision();
    const { uc } = casoDeUso(i, a, async () => { throw dependenciaNoDisponible(); });
    await expect(ejecutar(uc, 'Arreglar el caño')).rejects.toMatchObject({ http: 503 });
    expect(a.admitir).not.toHaveBeenCalled();
    expect(controles).toHaveLength(0);
  });

  it('si ningún vocabulario cabe pero el texto sí, la asistencia no está disponible (503) y queda la búsqueda manual', async () => {
    const { i, controles } = interprete(() => ({ estado: 'SIN_CLASIFICACION' }), (texto, v) => (v === undefined ? 1 : v.length ? 5000 : 100));
    const { a } = admision();
    await expect(ejecutar(casoDeUso(i, a).uc, 'Arreglar el caño')).rejects.toMatchObject({ http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE' });
    expect(a.admitir).not.toHaveBeenCalled();
    expect(controles).toHaveLength(0);
  });

  it('si el texto es el que excede el límite pide reducirlo (422) sin admitir', async () => {
    const { i, controles } = interprete(() => ({ estado: 'SIN_CLASIFICACION' }), texto => (texto === '' ? 300 : 2049));
    const { a } = admision();
    await expect(ejecutar(casoDeUso(i, a).uc, 'Arreglar el caño')).rejects.toMatchObject({ http: 422, codigo: 'LIMITE_ENTRADA_INTERPRETACION' });
    expect(a.admitir).not.toHaveBeenCalled();
    expect(controles).toHaveLength(0);
  });

  it('la privacidad se comprueba antes de leer el catálogo', async () => {
    const { i } = interprete(() => ({ estado: 'SIN_CLASIFICACION' }));
    const { a } = admision();
    const { uc, fuente } = casoDeUso(i, a);
    await expect(ejecutar(uc, 'Llamar a Juan Pérez Quispe al 987 654 321')).rejects.toMatchObject({ http: 422, codigo: 'DESCRIPCION_REQUIERE_CORRECCION' });
    expect(fuente.vigentes).not.toHaveBeenCalled();
    expect(a.admitir).not.toHaveBeenCalled();
  });
});
