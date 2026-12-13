import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import type { InterpreteNecesidad007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { montar007, validador007, type Entorno007 } from '../../soporte/asistente-ia/aplicacion.js';
import { catalogoFicticio007 as c } from '../../soporte/asistente-ia/fixtures.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';
import { casos007, responderPorCatalogo007 } from '../../soporte/asistente-ia/respuestas-simuladas.js';

/**
 * T033 · PR05 / CA-IA-19. Dos adaptadores del puerto `InterpreteNecesidad007` con implementaciones distintas se inyectan solo por composición
 * (`crearAplicacionCompleta007`) sobre bases desechables propias. El contrato, las propuestas, la confirmación y la contratación deben ser idénticos:
 * entidades, casos de uso, catálogo y búsqueda no cambian al sustituir el adaptador.
 *
 * - A: simulador tabular (salidas exactas por descripción).
 * - B: adaptador por palabras clave, con grafías distintas (mayúsculas, sin tildes, espacios), latencia propia y otra cota de tokens. WasiMaki normaliza y
 *   resuelve contra su catálogo, de modo que el resultado observable no depende del adaptador.
 */
const adaptadorA = interpreteSimulado({ responder: responderPorCatalogo007 });

function adaptadorPorPalabras(): InterpreteNecesidad007 & { llamadas(): number } {
  const reglas: [RegExp, unknown][] = [
    [/insuficiente|vengan a reparar$/i, { estado: 'ACLARACION_NECESARIA' }],
    [/perro/i, { estado: 'SIN_CLASIFICACION' }],
    [/tuber[ií]a.*pintar.*enchufes/i, { estado: 'PROPUESTA', sugerencias: [
      { filtro: 'categoria', nombre: 'PLOMERIA' }, { filtro: 'categoria', nombre: ' pintura ' }, { filtro: 'especialidad', nombre: 'electricidad' }] }],
    [/pared agrietada/i, { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'REPARACIÓN', padre: 'construccion' }] }],
    [/fuga de agua/i, { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'plomeria' }] }],
    [/instalaci[oó]n el[eé]ctrica/i, { estado: 'PROPUESTA', sugerencias: [{ nombre: 'ELECTRICIDAD', filtro: 'especialidad' }] }],
    [/muro de ladrillo/i, { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'albañileria', padre: 'CONSTRUCCION' }] }],
  ];
  let llamadas = 0;
  return {
    llamadas: () => llamadas,
    cotaEntrada: texto => 300 + 2 * texto.length,
    async interpretar(texto, { signal, plazoMs }) {
      signal.throwIfAborted();
      llamadas++;
      await esperar(Math.min(25, plazoMs), undefined, { signal });
      return reglas.find(([patron]) => patron.test(texto))?.[1] ?? { estado: 'SIN_CLASIFICACION' };
    },
  };
}
const adaptadorB = adaptadorPorPalabras();

let a: Entorno007; let b: Entorno007; let validar: Awaited<ReturnType<typeof validador007>>;
beforeAll(async () => {
  // Cuota por cuenta ampliada solo en estas bases desechables para encadenar los casos; la cuota real se prueba en T024.
  const limites = { minutoCuenta: 50, diaCuenta: 50 };
  [a, b] = await Promise.all([montar007({ interprete: adaptadorA, limites }), montar007({ interprete: adaptadorB, limites })]);
  validar = await validador007();
}, 240000);
afterAll(async () => { await Promise.all([a?.cerrar(), b?.cerrar()]); });

const conforme = (componente: string, cuerpo: unknown) => {
  const r = validar(componente, cuerpo);
  expect([componente, r.valido, r.errores.slice(0, 2)]).toEqual([componente, true, []]);
};

describe('PR05 · mismo contrato y comportamiento con dos adaptadores sustituidos por composición', () => {
  const descripciones = [casos007.fuga, casos007.electrica, casos007.multitrabajo, casos007.homonimoConPadre, casos007.muro, casos007.insuficiente, casos007.sinClasificacion];

  test.each(descripciones)('interpretación idéntica y conforme al contrato: %s', async texto => {
    const [ra, rb] = await Promise.all([a.interpretar(texto), b.interpretar(texto)]);
    expect([ra.status, rb.status]).toEqual([200, 200]);
    conforme('C007Interpretacion', ra.body); conforme('C007Interpretacion', rb.body);
    expect(rb.body).toEqual(ra.body);
    expect([ra.headers['cache-control'], rb.headers['cache-control']]).toEqual(['no-store', 'no-store']);
  });

  test('cada composición usa solo su adaptador: ninguna llamada cruzada', () => {
    expect([adaptadorA.llamadas(), adaptadorB.llamadas()]).toEqual([descripciones.length, descripciones.length]);
  });

  test('la confirmación de cada alternativa devuelve lo mismo que la búsqueda manual en ambas composiciones, sin invocar a ningún adaptador', async () => {
    const llamadas = [adaptadorA.llamadas(), adaptadorB.llamadas()];
    const criterios = [
      { tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: c.plomeria }, manual: `categoria=${c.plomeria}` },
      { tipo: 'prestadores', criterio: { filtro: 'especialidad', clasificacionId: c.electricidad }, manual: `especialidad=${c.electricidad}` },
    ] as const;
    // Cada base siembra cuentas e identificadores aleatorios: entre composiciones se comparan los valores estables de la página.
    const estable = (pagina: { total: number; pagina: number; tamano: number; elementos: Record<string, unknown>[] }) => ({
      total: pagina.total, pagina: pagina.pagina, tamano: pagina.tamano,
      elementos: pagina.elementos.map(x => JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k]) => !/Id$|^titulo$|^nombre/.test(k) || k === 'categoriaId')))).sort(),
    });
    for (const { tipo, criterio, manual } of criterios) {
      const [ca, cb] = await Promise.all([a.confirmar({ tipo, criterio }), b.confirmar({ tipo, criterio })]);
      const [ma, mb] = await Promise.all([a.manual(tipo, manual), b.manual(tipo, manual)]);
      expect([ca.status, cb.status, ma.status, mb.status]).toEqual([200, 200, 200, 200]);
      conforme('C007Resultados', ca.body); conforme('C007Resultados', cb.body);
      expect([ca.body.resultados, cb.body.resultados]).toEqual([ma.body, mb.body]);
      expect(estable(cb.body.resultados)).toEqual(estable(ca.body.resultados));
    }
    expect([adaptadorA.llamadas(), adaptadorB.llamadas()]).toEqual(llamadas);
  });

  test('contratación (004) responde igual en ambas composiciones para el cliente y para el prestador', async () => {
    for (const actor of ['cliente', 'prestador', 'doble'] as const) {
      const [ra, rb] = await Promise.all([a, b].map(e => e.http.get('/api/v1/contrataciones').set('Authorization', `Bearer ${e.datos.tokens[actor]}`)));
      expect([actor, ra!.status]).toEqual([actor, rb!.status]);
      expect([actor, rb!.body]).toEqual([actor, ra!.body]);
    }
  });
});

describe('CA-IA-19 · independencia estática de entidades y casos de uso respecto del adaptador', () => {
  const raiz = fileURLToPath(new URL('../../../src/', import.meta.url));
  const archivos = async (dir: string): Promise<string[]> => (await Promise.all((await readdir(dir, { withFileTypes: true }))
    .map(d => d.isDirectory() ? archivos(join(dir, d.name)) : Promise.resolve(d.name.endsWith('.ts') ? [join(dir, d.name)] : [])))).flat();
  const importaciones = (texto: string) => [...texto.matchAll(/from\s+'([^']+)'/g)].map(m => m[1]!);

  test('el puerto y los casos de uso no importan infraestructura, composición, SDK ni proveedor alguno', async () => {
    const aplicacion = join(raiz, 'modulos', 'catalogo', 'aplicacion');
    const propios = ['puertos/asistencia-ia.ts', 'interpretar-busqueda.ts', 'confirmar-busqueda-asistida.ts', 'resolver-clasificaciones-asistidas.ts',
      'validar-descripcion-asistida.ts', 'plazos-interpretacion-007.ts'];
    for (const f of propios) {
      const texto = await readFile(join(aplicacion, f), 'utf8');
      for (const i of importaciones(texto)) expect([f, i, /infraestructura|composicion|@google|genai|gemini|openai|fetch|undici|node:https?/i.test(i)]).toEqual([f, i, false]);
      // Solo se admite la mención documental del proveedor en comentarios; ningún identificador, host ni cabecera del SDK.
      expect([f, /x-goog|generativelanguage|GoogleGenAI|@google\/genai|apiKey/i.test(texto)]).toEqual([f, false]);
    }
  });

  test('ningún módulo fuera de catálogo depende de la asistencia 007; solo la composición elige el adaptador', async () => {
    const usuarios: string[] = [];
    for (const f of await archivos(raiz)) {
      const rel = relative(raiz, f).split(sep).join('/');
      if (importaciones(await readFile(f, 'utf8')).some(i => /asistencia-ia|asistencia-007|busqueda-asistida|interpretar-busqueda/.test(i))) usuarios.push(rel);
    }
    expect(usuarios.filter(u => !u.startsWith('modulos/catalogo/') && !u.startsWith('composicion/'))).toEqual([]);
    expect(usuarios.some(u => u.startsWith('composicion/'))).toBe(true);
  });
});
