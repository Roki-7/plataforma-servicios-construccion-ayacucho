import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

// PR12 para el módulo de la 005 (Seguimiento). Las reglas viven en tecnologia/dependency-cruiser.cjs, compartido con 001–004.
interface Violacion { rule: { name: string }; from: string; to: string }
interface Dependencia { resolved: string; couldNotResolve?: boolean; dependencyTypes: string[] }
type Cruce = { modules: { source: string; dependencies: Dependencia[] }[]; summary: { totalCruised: number; violations: Violacion[] } };

function cruzar(entradas: string[]): Cruce {
  const r = spawnSync(process.execPath, [resolve('node_modules/dependency-cruiser/bin/dependency-cruiser.mjs'), '--config', '../dependency-cruiser.cjs', '--output-type', 'json', ...entradas],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  expect(r.status).toBe(0);
  const salida = JSON.parse(r.stdout) as Cruce;
  expect(salida.summary.totalCruised).toBeGreaterThan(0);
  return salida;
}
async function conArbol(archivos: Record<string, string>, comprobar: (hallazgos: Violacion[]) => void) {
  const base = resolve('test');
  const carpeta = await mkdtemp(resolve(base, 'arquitectura-005-'));
  try {
    for (const [archivo, contenido] of Object.entries(archivos)) { const destino = resolve(carpeta, archivo); await mkdir(resolve(destino, '..'), { recursive: true }); await writeFile(destino, contenido); }
    comprobar(cruzar([relative(process.cwd(), carpeta).replaceAll(sep, '/')]).summary.violations);
  } finally {
    const ruta = await realpath(carpeta); const hijo = relative(await realpath(base), ruta);
    if (hijo.startsWith('arquitectura-005-') && !hijo.includes(sep) && !isAbsolute(hijo)) await rm(ruta, { recursive: true, force: true });
  }
}
const reglas = (h: Violacion[]) => h.map(x => x.rule.name);
let real: Cruce | undefined;
const grafo = (): Cruce => (real ??= cruzar(['src', '../frontend/src']));
const archivosTs = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap(e => e.isDirectory() ? archivosTs(resolve(carpeta, e.name)) : e.name.endsWith('.ts') ? [resolve(carpeta, e.name)] : []);
const ruta = (s: string) => s.replaceAll('\\', '/');
const capaDe = (s: string) => /modulos\/seguimiento\/(dominio|aplicacion|infraestructura|presentacion)\//.exec(ruta(s))?.[1] ?? (/modulos\/seguimiento\/api-publica\./.test(ruta(s)) ? 'api-publica' : 'raiz');

test('el código actual cumple todas las reglas, con las de la 005 incluidas', () => {
  expect(grafo().summary.violations.map(v => `${v.rule.name}: ${v.from} -> ${v.to}`)).toEqual([]);
}, 90000);

test('el análisis cubre todos los archivos del módulo (sin listas fijas)', () => {
  const enDisco = archivosTs(resolve('src/modulos/seguimiento')).map(f => ruta(relative(process.cwd(), f))).sort();
  const analizados = grafo().modules.map(m => ruta(m.source)).filter(s => s.startsWith('src/modulos/seguimiento/')).sort();
  expect(analizados).toEqual(enDisco);
  expect(enDisco.length).toBeGreaterThan(12);
}, 90000);

test('el dominio solo conoce su propio dominio; la aplicación, puertos, su dominio y APIs públicas ajenas; ninguna capa toca internos de otro módulo', () => {
  for (const m of grafo().modules.filter(x => ruta(x.source).startsWith('src/modulos/seguimiento/'))) {
    const capa = capaDe(m.source);
    for (const d of m.dependencies) {
      const destino = ruta(d.resolved); const externo = destino.includes('node_modules') || d.dependencyTypes.includes('core');
      if (capa === 'dominio') {
        if (externo) expect([m.source, destino.replace(/^node:/, '')]).toEqual([m.source, expect.stringMatching(/^(crypto)$/)]);
        else expect([m.source, /^src\/(modulos\/seguimiento\/dominio|compartido\/dominio)\//.test(destino)]).toEqual([m.source, true]);
      }
      if (capa === 'aplicacion') expect([m.source, /infraestructura|presentacion|composicion|node_modules\/(?:@nestjs|typeorm|pg|express|react)/.test(destino)]).toEqual([m.source, false]);
      const ajeno = /^src\/modulos\/(?!seguimiento\/)([^/]+)\//.exec(destino);
      if (ajeno) expect([m.source, /^src\/modulos\/[^/]+\/api-publica\./.test(destino)]).toEqual([m.source, true]);
    }
  }
}, 90000);

test('ni Solicitudes, ni Cotizaciones, ni Contrataciones conocen a Seguimiento: la coordinación va por puertos públicos y el ensamblado vive en la composición', () => {
  const dependen = grafo().modules.filter(m => /^src\/modulos\/(solicitudes|cotizaciones|contrataciones)\//.test(ruta(m.source))).flatMap(m => m.dependencies.filter(d => ruta(d.resolved).includes('modulos/seguimiento/')).map(d => `${m.source} -> ${d.resolved}`));
  expect(dependen).toEqual([]);
  expect(readFileSync(resolve('src/composicion/seguimiento-005.ts'), 'utf8')).toMatch(/SEGUIMIENTO_API_005/);
}, 90000);

test('la presentación no usa SQL ni la persistencia, la persistencia no usa HTTP y el dominio no lee reloj ni azar', () => {
  const texto = (carpeta: string) => archivosTs(resolve('src/modulos/seguimiento', carpeta)).map(f => [ruta(f), readFileSync(f, 'utf8')] as const);
  for (const [f, t] of texto('presentacion')) expect([f, /\b(SELECT|INSERT INTO|UPDATE\s+\w+\s+SET|DELETE FROM)\b/.test(t)]).toEqual([f, false]);
  for (const [f, t] of texto('infraestructura')) expect([f, /@nestjs\/common|from 'express'/.test(t)]).toEqual([f, false]);
  for (const [f, t] of texto('dominio')) expect([f, /new Date\(\)|Date\.now\(\)|Math\.random\(\)/.test(t)]).toEqual([f, false]);
});

test('detecta Seguimiento que consume internos de otro módulo, un módulo que importa internos de Seguimiento y Contrataciones que lo conoce', async () => {
  await conArbol({
    'modulos/seguimiento/aplicacion/cerrar.ts': "import '../../contrataciones/infraestructura/persistencia.js'; import '../../contrataciones/api-publica.js'; export const cerrar = 1;",
    'modulos/contrataciones/infraestructura/persistencia.ts': 'export const persistencia = 1;',
    'modulos/contrataciones/api-publica.ts': 'export const contrataciones = 1;',
    'modulos/prestadores/aplicacion/ajena.ts': "import '../../seguimiento/aplicacion/cerrar.js'; export const ajena = 1;",
    'modulos/contrataciones/aplicacion/conoce.ts': "import '../../seguimiento/api-publica.js'; export const conoce = 1;",
    'modulos/seguimiento/api-publica.ts': 'export const seguimiento = 1;',
  }, (h) => {
    expect(reglas(h)).toEqual(expect.arrayContaining(['modulos-005-consumen-apis-publicas', 'modulos-005-exponen-solo-api-publica', 'modulos-005-sin-dependientes-de-seguimiento']));
    expect(h.some(x => x.rule.name === 'modulos-005-consumen-apis-publicas' && x.from.includes('seguimiento/aplicacion/cerrar') && x.to.includes('infraestructura'))).toBe(true);
    expect(h.some(x => x.rule.name === 'modulos-005-exponen-solo-api-publica' && x.from.includes('prestadores/aplicacion/ajena'))).toBe(true);
    expect(h.some(x => x.rule.name === 'modulos-005-sin-dependientes-de-seguimiento' && x.from.includes('contrataciones/aplicacion/conoce'))).toBe(true);
  });
}, 90000);

test('permite el consumo previsto: Seguimiento usa las APIs públicas de Contrataciones, Solicitudes y Notificaciones, y la composición ensambla todo', async () => {
  await conArbol({
    'modulos/seguimiento/aplicacion/cerrar.ts': "import '../../contrataciones/api-publica.js'; import '../../solicitudes/api-publica.js'; import '../../notificaciones/api-publica.js'; import '../dominio/observacion.js'; export const cerrar = 1;",
    'modulos/seguimiento/dominio/observacion.ts': 'export const observacion = 1;',
    'modulos/seguimiento/api-publica.ts': 'export const seguimiento = 1;',
    'modulos/contrataciones/api-publica.ts': 'export const c = 1;', 'modulos/solicitudes/api-publica.ts': 'export const s = 1;', 'modulos/notificaciones/api-publica.ts': 'export const n = 1;',
    'composicion/ensamblado.ts': "import '../modulos/seguimiento/infraestructura/repositorio.js'; import '../modulos/seguimiento/api-publica.js'; export const e = 1;",
    'modulos/seguimiento/infraestructura/repositorio.ts': 'export const repositorio = 1;',
  }, (h) => { expect(reglas(h).filter(r => r.includes('005'))).toEqual([]); });
}, 90000);
