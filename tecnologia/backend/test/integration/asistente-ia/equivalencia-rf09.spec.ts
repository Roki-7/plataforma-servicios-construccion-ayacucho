import { afterAll, beforeAll, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { normalizarNombre } from '../../../src/modulos/catalogo/dominio/gestion-clasificaciones.js';
import { montar007, type Entorno007 } from '../../soporte/asistente-ia/aplicacion.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';

// INC-007-05. Instantánea sin cuentas. El orden de los UUID y de los nombres P01…P28 es determinista.
const oferta = JSON.parse(readFileSync(new URL('../../soporte/asistente-ia/oferta-rf09.json', import.meta.url), 'utf8')) as {
  clasificaciones: { clave: string; nombre: string; padre: string | null }[];
  perfiles: { codigo: string; especialidades: string[]; distritos: string[]; disponibilidadDeclarada: boolean }[];
  servicios: { titular: string; categoria: string; titulo: string }[];
};
const id = (n: number) => '00000000-0000-4000-9000-' + String(n).padStart(12, '0');
const clases = oferta.clasificaciones.map((c, i) => ({ ...c, id: id(100 + i) }));
const perfiles = oferta.perfiles.map((p, i) => ({ ...p, id: id(200 + i) }));
const servicios = oferta.servicios.map((s, i) => ({ ...s, id: id(300 + i) }));
const clase = (clave: string) => clases.find(c => c.clave === clave)!;
const titular = (codigo: string) => perfiles.find(p => p.codigo === codigo)!;
let e: Entorno007;

beforeAll(async () => {
  e = await montar007({ interprete: interpreteSimulado({ responder: () => { throw new Error('Confirmar no debe interpretar'); } }) });
  for (const c of clases) {
    await e.aplicacion.db.query(`INSERT INTO catalogo_clasificaciones(id,nombre,nombre_normalizado,categoria_padre_id,nivel,activa)
      VALUES ($1,$2,$3,$4,$5,true)`, [c.id, c.nombre, normalizarNombre(c.nombre), c.padre ? clase(c.padre).id : null, c.padre ? 2 : 1]);
  }
  for (const p of perfiles) {
    await e.aplicacion.db.query(`INSERT INTO catalogo_proyeccion_prestadores
      (prestador_id,nombre_publico,tipo,disponibilidad_declarada,especialidades,distritos,publicable)
      VALUES ($1,$2,'TECNICO',$3,$4,$5,true)`, [p.id, p.codigo, p.disponibilidadDeclarada, p.especialidades.map(k => clase(k).id), p.distritos]);
  }
  for (const s of servicios) {
    await e.aplicacion.db.query(`INSERT INTO catalogo_servicios(id,prestador_id,categoria_id,titulo,descripcion,estado)
      VALUES ($1,$2,$3,$4,'Oferta ficticia de prueba','PUBLICADO')`, [s.id, titular(s.titular).id, clase(s.categoria).id, s.titulo]);
  }
}, 120_000);
afterAll(async () => { await e?.cerrar(); });

type Tipo = 'servicios' | 'prestadores';
type Extra = { distrito?: string; disponibilidad?: boolean; pagina?: number; tamano?: number };
type Pagina = { elementos: { servicioId?: string; prestadorId: string }[]; total: number; pagina: number; tamano: number };

// Oráculo directo de pertenencia. No usa los filtros del intérprete, el traductor de la UI ni SQL.
function esperados(tipo: Tipo, clave: string, extra: Extra) {
  const admite = (p: typeof perfiles[number]) => (!extra.distrito || p.distritos.includes(extra.distrito))
    && (extra.disponibilidad === undefined || p.disponibilidadDeclarada === extra.disponibilidad);
  const visibles = servicios.filter(s => (s.categoria === clave || clase(s.categoria).padre === clave) && admite(titular(s.titular)));
  if (tipo === 'servicios') return visibles.map(s => s.id);
  return perfiles.filter(p => admite(p) && (clase(clave).padre ? p.especialidades.includes(clave)
    : visibles.some(s => s.titular === p.codigo))).map(p => p.id);
}

async function comparar(clave: string, tipo: Tipo, extra: Extra = {}) {
  const { pagina = 1, tamano = 20 } = extra;
  const todos = esperados(tipo, clave, extra);
  const ids = todos.slice((pagina - 1) * tamano, pagina * tamano);
  const c = clase(clave);
  const consulta = new URLSearchParams();
  consulta.set(tipo === 'prestadores' && c.padre ? 'especialidad' : 'categoria', c.id);
  for (const [k, v] of Object.entries(extra)) consulta.set(k, String(v));
  const manual = await e.manual(tipo, consulta.toString()).expect(200);
  const comprobar = (p: Pagina, ruta: string) => {
    const obtenidos = p.elementos.map(x => tipo === 'servicios' ? x.servicioId : x.prestadorId);
    expect({ clave, tipo, ruta, ids: obtenidos, total: p.total, pagina: p.pagina, tamano: p.tamano })
      .toEqual({ clave, tipo, ruta, ids, total: todos.length, pagina, tamano });
  };
  comprobar(manual.body, 'manual');
  for (const filtro of ['categoria', 'especialidad']) {
    const r = await e.confirmar({ tipo, criterio: { filtro, clasificacionId: c.id }, ...extra }).expect(200);
    comprobar(r.body.resultados, filtro);
    expect(r.body.resultados).toEqual(manual.body);
  }
}

const sub = clases.filter(c => c.padre);
test('RF09 · 71 especialidades, 56 publicaciones y 16 subcategorías con profesionales pero sin servicio', () => {
  expect(sub).toHaveLength(71);
  expect(servicios).toHaveLength(56);
  expect(perfiles).toHaveLength(28);
  expect(sub.filter(c => !esperados('servicios', c.clave, {}).length)).toHaveLength(16);
  expect(sub.every(c => esperados('prestadores', c.clave, {}).length > 0)).toBe(true);
  expect(esperados('servicios', 'instalaciones-electricas-interiores', {})).toEqual([id(328)]);
  expect(esperados('servicios', 'energia-solar', {})).toEqual([id(329)]);
  for (const k of ['pararrayos', 'redes-electricas-alumbrado-publico']) {
    expect(esperados('servicios', k, {})).toEqual([]);
    expect(esperados('prestadores', k, {})).toEqual([titular('P15').id]);
  }
  expect(esperados('prestadores', 'muros-ladrillo-bloque', {})).toEqual([titular('P03').id, titular('P09').id]);
  expect(esperados('servicios', 'pisos-madera-laminados-vinilicos', {})).toEqual([]);
});

for (const tipo of ['servicios', 'prestadores'] as const) {
  test.each(clases.map(c => c.clave))('RF09 · ' + tipo + ' · %s · manual y ambos criterios asistidos', async clave => comparar(clave, tipo));
  test('RF09 · ' + tipo + ' · distrito, disponibilidad y todas las páginas con orden estable', async () => {
    await comparar('muros-piedra-canteria', tipo, { disponibilidad: false });
    await comparar('muros-piedra-canteria', tipo, { disponibilidad: true });
    await comparar('pintura-edificaciones', tipo, { distrito: 'ayacucho', disponibilidad: true });
    for (const pagina of [1, 2, 3, 4]) await comparar('pintura-edificaciones', tipo, { pagina, tamano: 1 });
  });
}
