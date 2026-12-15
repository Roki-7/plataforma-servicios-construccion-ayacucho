import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { catalogoFicticio007 as c, plomeriaVisibles007 } from '../../soporte/asistente-ia/fixtures.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';
import { montar007, type Entorno007 } from '../../soporte/asistente-ia/aplicacion.js';
import { casos007, responderPorCatalogo007 } from '../../soporte/asistente-ia/respuestas-simuladas.js';

/** T015 · Integridad del catálogo y equivalencia de la confirmación con la búsqueda manual de la 002 (CA-IA-01 a CA-IA-07) en PostgreSQL aislado. */
const simulador = interpreteSimulado({ responder: responderPorCatalogo007 });
let e: Entorno007;
beforeAll(async () => { e = await montar007({ interprete: simulador, limites: { minutoCuenta: 1000, minutoGlobal: 1000, diaCuenta: 1000, diaGlobal: 1000 } }); }, 180000);
afterAll(async () => { await e?.cerrar(); });

type Alternativa = { filtro: 'categoria' | 'especialidad'; clasificacionId: string; nombre: string };
const proponer = async (texto: string) => {
  const r = await e.interpretar(texto);
  expect(r.status).toBe(200);
  return r.body as { estado: string; alternativas?: Alternativa[]; mensaje?: string };
};
const consultaManual = (a: { filtro: string; clasificacionId: string }, extra: Record<string, string | number | boolean> = {}) =>
  new URLSearchParams({ [a.filtro]: a.clasificacionId, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, String(v)])) }).toString();
const fijarActiva = (id: string, activa: boolean) => e.aplicacion.db.query('UPDATE catalogo_clasificaciones SET activa=$2 WHERE id=$1', [id, activa]);

describe('CA-IA-01 · casos claros y equivalencia con los filtros manuales', () => {
  test.each([
    [casos007.muro, 'categoria', c.albanileria],
    [casos007.fuga, 'categoria', c.plomeria],
    [casos007.electrica, 'categoria', c.electricidad], // T066: categoría principal sugerida como especialidad
    [casos007.especialidadSubcategoria, 'especialidad', c.albanileria], // T066: subcategoría conserva el filtro específico
  ])('«%s» propone %s y la confirmación devuelve la misma página que la 002 en ambos tipos', async (texto, filtro, id) => {
    const propuesta = await proponer(texto);
    expect(propuesta.estado).toBe('PROPUESTA');
    const [a] = propuesta.alternativas!;
    expect([a!.filtro, a!.clasificacionId]).toEqual([filtro, id]);
    for (const tipo of ['servicios', 'prestadores'] as const) {
      for (const filtros of [{}, { distrito: 'ayacucho' }, { disponibilidad: true }, { distrito: 'carmen-alto', disponibilidad: false }, { pagina: 2, tamano: 5 }]) {
        const confirmada = await e.confirmar({ tipo, criterio: { filtro: a!.filtro, clasificacionId: a!.clasificacionId }, ...filtros });
        // La pantalla manual elige la especialidad del perfil solo para prestadores con subcategoría.
        const manual = await e.manual(tipo, consultaManual({
          filtro: tipo === 'prestadores' && id === c.albanileria ? 'especialidad' : 'categoria', clasificacionId: id,
        }, filtros));
        expect([tipo, filtros, confirmada.status]).toEqual([tipo, filtros, 200]);
        expect([tipo, filtros, confirmada.body.resultados]).toEqual([tipo, filtros, manual.body]);
      }
    }
  });

  test('solo aparecen registros visibles bajo las reglas de la 002 (sin pausados, privados ni clasificaciones heredadas inactivas)', async () => {
    const r = await e.confirmar({ tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: c.plomeria }, tamano: 50 });
    const titulos = (r.body.resultados.elementos as { titulo: string }[]).map(x => x.titulo);
    expect(r.body.resultados.total).toBe(plomeriaVisibles007);
    expect(titulos).not.toContain('Servicio ficticio pausado');
    expect(titulos).not.toContain('Servicio ficticio privado');
  });

  test('una categoría raíz incluye sus subcategorías activas igual que la 002', async () => {
    const raiz = { filtro: 'categoria', clasificacionId: c.construccion };
    const confirmada = await e.confirmar({ tipo: 'servicios', criterio: raiz, tamano: 50 });
    expect(confirmada.body.resultados).toEqual((await e.manual('servicios', consultaManual(raiz, { tamano: 50 }))).body);
    expect((confirmada.body.resultados.elementos as { titulo: string }[]).map(x => x.titulo).sort()).toEqual(['Muro ficticio de ladrillo', 'Reparación ficticia de muro']);
  });
});

describe('CA-IA-02 y CA-IA-03 · varias alternativas, falta de detalle y ausencia de clasificación', () => {
  test('varias interpretaciones: hasta tres alternativas con nombres del catálogo y una sola por par filtro y clasificacionId', async () => {
    const multi = await proponer(casos007.multitrabajo);
    expect(multi.alternativas!.map(a => [a.filtro, a.clasificacionId, a.nombre])).toEqual([
      ['categoria', c.plomeria, 'Plomería'], ['categoria', c.pintura, 'Pintura'], ['categoria', c.electricidad, 'Electricidad']]);
    const equivalentes = await proponer(casos007.equivalentes);
    expect(equivalentes.alternativas!.map(a => `${a.filtro}:${a.clasificacionId}:${a.nombre}`)).toEqual([`categoria:${c.plomeria}:Plomería`]); // T066: normalizada y deduplicada
  });

  test('una descripción insuficiente pide el detalle y una necesidad sin clasificación lo informa, sin consultar la oferta', async () => {
    expect(await proponer(casos007.insuficiente)).toMatchObject({ estado: 'ACLARACION_NECESARIA', mensaje: expect.stringContaining('filtros') });
    expect(await proponer(casos007.sinClasificacion)).toMatchObject({ estado: 'SIN_CLASIFICACION', mensaje: expect.stringContaining('filtros') });
  });
});

describe('CA-IA-05 · referencias inexistentes, inactivas, heredadas y homónimas', () => {
  test('excluye inexistentes, inactivas y descendientes de un padre inactivo; sin alternativa válida informa SIN_CLASIFICACION', async () => {
    expect((await proponer(casos007.inactivas)).estado).toBe('SIN_CLASIFICACION');
  });

  test('un nombre homónimo sin padre queda fuera; con el padre normalizado se resuelve a la clasificación oficial', async () => {
    expect((await proponer(casos007.homonimo)).estado).toBe('SIN_CLASIFICACION');
    const conPadre = await proponer(casos007.homonimoConPadre);
    expect(conPadre.alternativas).toEqual([{ filtro: 'categoria', clasificacionId: c.reparacionConstruccion, nombre: 'Reparación', categoriaPadreId: c.construccion, nombrePadre: 'Construcción' }]);
  });
});

describe('CA-IA-04 y CA-IA-06 · selección manual de filtros y cambio de vigencia', () => {
  test('la propuesta no incluye distrito ni disponibilidad: la consulta usa solo los filtros que el cliente confirma', async () => {
    const propuesta = await proponer(casos007.electrica);
    expect(JSON.stringify(propuesta)).not.toMatch(/distrito|disponib/);
    const a = propuesta.alternativas![0]!;
    const confirmada = await e.confirmar({ tipo: 'prestadores', criterio: { filtro: a.filtro, clasificacionId: a.clasificacionId }, distrito: 'carmen-alto' });
    expect(confirmada.body.resultados).toEqual((await e.manual('prestadores', consultaManual({ filtro: 'categoria', clasificacionId: c.electricidad }, { distrito: 'carmen-alto' }))).body);
  });

  test('si la clasificación se desactiva tras la revisión, confirmar responde 409 y no amplía la búsqueda', async () => {
    const a = (await proponer(casos007.fuga)).alternativas![0]!;
    await fijarActiva(c.plomeria, false);
    try {
      const r = await e.confirmar({ tipo: 'servicios', criterio: { filtro: a.filtro, clasificacionId: a.clasificacionId } });
      expect([r.status, r.body]).toEqual([409, { codigo: 'CLASIFICACION_NO_VIGENTE', mensaje: expect.any(String), detalles: [] }]);
      expect(JSON.stringify(r.body)).not.toContain('elementos');
    } finally { await fijarActiva(c.plomeria, true); }
  });

  test('la desactivación padre hereda la inactividad: una subcategoría activa con padre desactivado también es 409', async () => {
    const a = (await proponer(casos007.muro)).alternativas![0]!;
    await fijarActiva(c.construccion, false);
    try {
      expect((await e.confirmar({ tipo: 'servicios', criterio: { filtro: a.filtro, clasificacionId: a.clasificacionId } })).status).toBe(409);
    } finally { await fijarActiva(c.construccion, true); }
  });

  test('una desactivación concurrente que retiene la revisión exclusiva se observa al confirmar: 409 sin ejecutar la consulta obsoleta', async () => {
    const otra = new Client({ connectionString: e.base.url });
    await otra.connect();
    try {
      await otra.query('BEGIN');
      await otra.query('SELECT revision FROM catalogo_revision_oferta WHERE unica FOR UPDATE');
      const pendiente = e.confirmar({ tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: c.electricidad } }).then(r => r);
      await new Promise(r => setTimeout(r, 300));
      await otra.query('UPDATE catalogo_clasificaciones SET activa=false WHERE id=$1', [c.electricidad]);
      await otra.query('UPDATE catalogo_revision_oferta SET revision=revision+1 WHERE unica');
      await otra.query('COMMIT');
      const r = await pendiente;
      expect([r.status, r.body.codigo]).toEqual([409, 'CLASIFICACION_NO_VIGENTE']);
    } finally {
      await otra.query('ROLLBACK').catch(() => undefined);
      await otra.end();
      await fijarActiva(c.electricidad, true);
    }
  });

  test('reproducir una propuesta cuya clasificación dejó de estar vigente pide revisión (409) sin volver a llamar al intérprete', async () => {
    const clave = randomUUID();
    expect((await e.interpretar(casos007.fuga, e.datos.tokens.cliente, clave)).status).toBe(200);
    const llamadas = simulador.llamadas();
    await fijarActiva(c.plomeria, false);
    try {
      const r = await e.interpretar(casos007.fuga, e.datos.tokens.cliente, clave);
      expect([r.status, r.body.codigo]).toEqual([409, 'PROPUESTA_NO_VIGENTE']);
    } finally { await fijarActiva(c.plomeria, true); }
    expect(simulador.llamadas()).toBe(llamadas);
  });
});

describe('CA-IA-07 · cero coincidencias frente a página fuera del conjunto', () => {
  test('una clasificación válida sin oferta devuelve total 0; una página fuera del conjunto conserva el total, igual que la 002', async () => {
    const a = (await proponer(casos007.sinResultados)).alternativas![0]!;
    const vacia = await e.confirmar({ tipo: 'servicios', criterio: { filtro: a.filtro, clasificacionId: a.clasificacionId } });
    expect(vacia.body).toEqual({ tipo: 'servicios', resultados: { elementos: [], total: 0, pagina: 1, tamano: 20 } });
    const fuera = await e.confirmar({ tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: c.plomeria }, pagina: 99 });
    expect(fuera.body.resultados).toEqual({ elementos: [], total: plomeriaVisibles007, pagina: 99, tamano: 20 });
    expect(fuera.body.resultados).toEqual((await e.manual('servicios', `categoria=${c.plomeria}&pagina=99`)).body);
  });
});
