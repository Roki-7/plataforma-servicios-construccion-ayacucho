import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

// T019 · PR12 para el módulo de la 004 (Contrataciones). Las reglas viven en tecnologia/dependency-cruiser.cjs, compartido con 001, 002 y 003.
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
  const carpeta = await mkdtemp(resolve(base, 'arquitectura-004-'));
  try {
    for (const [archivo, contenido] of Object.entries(archivos)) { const destino = resolve(carpeta, archivo); await mkdir(resolve(destino, '..'), { recursive: true }); await writeFile(destino, contenido); }
    comprobar(cruzar([relative(process.cwd(), carpeta).replaceAll(sep, '/')]).summary.violations);
  } finally {
    const ruta = await realpath(carpeta); const hijo = relative(await realpath(base), ruta);
    if (hijo.startsWith('arquitectura-004-') && !hijo.includes(sep) && !isAbsolute(hijo)) await rm(ruta, { recursive: true, force: true });
  }
}
const reglas = (h: Violacion[]) => h.map(x => x.rule.name);
let real: Cruce | undefined;
const grafo = (): Cruce => (real ??= cruzar(['src', '../frontend/src']));
const archivosTs = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap(e => e.isDirectory() ? archivosTs(resolve(carpeta, e.name)) : e.name.endsWith('.ts') ? [resolve(carpeta, e.name)] : []);
const ruta = (s: string) => s.replaceAll('\\', '/');
const capaDe = (s: string) => /modulos\/contrataciones\/(dominio|aplicacion|infraestructura|presentacion)\//.exec(ruta(s))?.[1] ?? (/modulos\/contrataciones\/api-publica\./.test(ruta(s)) ? 'api-publica' : 'raiz');

test('el código actual cumple todas las reglas, con las de la 004 incluidas', () => {
  expect(grafo().summary.violations.map(v => `${v.rule.name}: ${v.from} -> ${v.to}`)).toEqual([]);
}, 90000);

test('el análisis cubre todos los archivos del módulo y registra importaciones de tipo (sin listas fijas)', () => {
  const enDisco = archivosTs(resolve('src/modulos/contrataciones')).map(f => ruta(relative(process.cwd(), f))).sort();
  const analizados = grafo().modules.map(m => ruta(m.source)).filter(s => s.startsWith('src/modulos/contrataciones/')).sort();
  expect(analizados).toEqual(enDisco);
  expect(enDisco.length).toBeGreaterThan(15);
}, 90000);

test('el dominio solo conoce su propio dominio y el dominio compartido; la aplicación, solo puertos, su dominio y las APIs públicas de otros módulos', () => {
  for (const m of grafo().modules.filter(x => ruta(x.source).startsWith('src/modulos/contrataciones/'))) {
    const capa = capaDe(m.source);
    for (const d of m.dependencies) {
      const destino = ruta(d.resolved); const externo = destino.includes('node_modules') || d.dependencyTypes.includes('core');
      if (capa === 'dominio') {
        expect([m.source, externo ? 'externo' : (/^src\/(modulos\/contrataciones\/dominio|compartido\/dominio)\//.test(destino) ? 'ok' : destino)]).toEqual([m.source, externo ? expect.stringMatching(/^externo$/) : 'ok']);
        if (externo) expect(['node:crypto', 'crypto']).toContain(d.resolved.replace(/^node:/, 'node:'));
      }
      if (capa === 'aplicacion') {
        expect([m.source, /infraestructura|presentacion|composicion|node_modules\/(?:@nestjs|typeorm|pg|express|react)/.test(destino)]).toEqual([m.source, false]);
        const ajeno = /^src\/modulos\/(?!contrataciones\/)([^/]+)\//.exec(destino);
        if (ajeno) expect([m.source, /^src\/modulos\/[^/]+\/api-publica\./.test(destino)]).toEqual([m.source, true]);
      }
      if (capa === 'infraestructura' || capa === 'presentacion') {
        const ajeno = /^src\/modulos\/(?!contrataciones\/)([^/]+)\//.exec(destino);
        if (ajeno) expect([m.source, /^src\/modulos\/[^/]+\/api-publica\./.test(destino)]).toEqual([m.source, true]);
      }
    }
  }
}, 90000);

test('Solicitudes y Cotizaciones no conocen a Contrataciones: el retiro de la selección llega por un puerto y su adaptador vive en la composición', () => {
  const dependen = grafo().modules.filter(m => /^src\/modulos\/(solicitudes|cotizaciones)\//.test(ruta(m.source))).flatMap(m => m.dependencies.filter(d => ruta(d.resolved).includes('modulos/contrataciones/')).map(d => `${m.source} -> ${d.resolved}`));
  expect(dependen).toEqual([]);
  const adaptador = readFileSync(resolve('src/composicion/contrataciones-004.ts'), 'utf8');
  expect(adaptador).toMatch(/provide: SELECCION_PENDIENTE_004[\s\S]*retirarSeleccionDeSolicitud/);
}, 90000);

test('la presentación no usa SQL ni la persistencia, y la persistencia no usa HTTP', () => {
  const texto = (carpeta: string) => archivosTs(resolve('src/modulos/contrataciones', carpeta)).map(f => [ruta(f), readFileSync(f, 'utf8')] as const);
  for (const [f, t] of texto('presentacion')) expect([f, /\b(SELECT|INSERT INTO|UPDATE\s+\w+\s+SET|DELETE FROM)\b/.test(t)]).toEqual([f, false]);
  for (const [f, t] of texto('infraestructura')) expect([f, /@nestjs\/common|from 'express'/.test(t)]).toEqual([f, false]);
  for (const [f, t] of texto('dominio')) expect([f, /new Date\(\)|Date\.now\(\)|Math\.random\(\)/.test(t)]).toEqual([f, false]);
});

test('detecta Contrataciones que consume internos de otro módulo, un módulo que importa internos de Contrataciones y Solicitudes o Cotizaciones que la conocen', async () => {
  await conArbol({
    'modulos/contrataciones/aplicacion/contratar.ts': "import '../../cotizaciones/infraestructura/persistencia.js'; import '../../solicitudes/api-publica.js'; export const contratar = 1;",
    'modulos/cotizaciones/infraestructura/persistencia.ts': 'export const persistencia = 1;',
    'modulos/solicitudes/api-publica.ts': 'export const solicitudes = 1;',
    'modulos/prestadores/aplicacion/ajena.ts': "import '../../contrataciones/aplicacion/contratar.js'; export const ajena = 1;",
    'modulos/solicitudes/aplicacion/conoce.ts': "import '../../contrataciones/api-publica.js'; export const conoce = 1;",
    'modulos/cotizaciones/aplicacion/conoce.ts': "import '../../contrataciones/api-publica.js'; export const conoce = 1;",
    'modulos/contrataciones/api-publica.ts': 'export const contrataciones = 1;',
    'modulos/contrataciones/dominio/contratacion.ts': "import '@nestjs/common'; import '../../solicitudes/api-publica.js'; export const c = 1;",
  }, (h) => {
    expect(reglas(h)).toEqual(expect.arrayContaining(['modulos-004-consumen-apis-publicas', 'modulos-004-exponen-solo-api-publica', 'modulos-003-sin-contrataciones', 'dominio-sin-detalles', 'dominio-sin-otro-modulo']));
    expect(h.some(x => x.rule.name === 'modulos-004-consumen-apis-publicas' && x.from.includes('contrataciones/aplicacion/contratar'))).toBe(true);
    expect(h.some(x => x.rule.name === 'modulos-004-exponen-solo-api-publica' && x.from.includes('prestadores/aplicacion/ajena'))).toBe(true);
    expect(h.filter(x => x.rule.name === 'modulos-003-sin-contrataciones').map(x => x.from).sort().map(f => /solicitudes|cotizaciones/.exec(f)![0])).toEqual(['cotizaciones', 'solicitudes']);
  });
}, 90000);

test('permite el consumo previsto: Contrataciones usa las APIs públicas de Solicitudes, Cotizaciones, Prestadores y Notificaciones, y la composición ensambla todo', async () => {
  await conArbol({
    'modulos/contrataciones/aplicacion/contratar.ts': [
      "import '../../solicitudes/api-publica.js'; import '../../cotizaciones/api-publica.js'; import '../../prestadores/api-publica.js'; import '../../notificaciones/api-publica.js';",
      "import '../dominio/contratacion.js'; export const contratar = 1;"].join('\n'),
    'modulos/contrataciones/dominio/contratacion.ts': 'export const contratacion = 1;',
    'modulos/contrataciones/api-publica.ts': 'export const contrataciones = 1;',
    'modulos/solicitudes/api-publica.ts': 'export const s = 1;', 'modulos/cotizaciones/api-publica.ts': 'export const c = 1;',
    'modulos/prestadores/api-publica.ts': 'export const p = 1;', 'modulos/notificaciones/api-publica.ts': 'export const n = 1;',
    'composicion/ensamblado.ts': "import '../modulos/contrataciones/infraestructura/repositorio.js'; import '../modulos/contrataciones/api-publica.js'; export const e = 1;",
    'modulos/contrataciones/infraestructura/repositorio.ts': 'export const repositorio = 1;',
  }, (h) => { expect(reglas(h).filter(r => r.includes('004') || r === 'modulos-003-sin-contrataciones')).toEqual([]); });
}, 90000);
