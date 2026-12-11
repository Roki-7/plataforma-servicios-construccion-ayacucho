import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

/**
 * T039 · PR12 para la 007 (asistencia de búsqueda). Las reglas generales viven en tecnologia/dependency-cruiser.cjs, compartido con 001–006. Aquí se verifican
 * los acuerdos propios: la orquestación y los puertos en Aplicación, el proveedor y la persistencia en Infraestructura, y la conexión solo en la composición.
 * La independencia frente al cambio de adaptador en ejecución la cubre T033 (`sustitucion-adaptador.spec.ts`).
 */
interface Violacion { rule: { name: string }; from: string; to: string }
interface Dependencia { resolved: string; dependencyTypes: string[] }
type Cruce = { modules: { source: string; dependencies: Dependencia[] }[]; summary: { totalCruised: number; violations: Violacion[] } };
function cruzar(entradas: string[]): Cruce {
  const r = spawnSync(process.execPath, [resolve('node_modules/dependency-cruiser/bin/dependency-cruiser.mjs'), '--config', '../dependency-cruiser.cjs', '--output-type', 'json', ...entradas], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  expect(r.status).toBe(0); const salida = JSON.parse(r.stdout) as Cruce; expect(salida.summary.totalCruised).toBeGreaterThan(0); return salida;
}
let real: Cruce | undefined; const grafo = (): Cruce => (real ??= cruzar(['src', '../frontend/src']));
const ruta = (s: string) => s.replaceAll('\\', '/');
const archivosTs = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap(e => e.isDirectory() ? archivosTs(resolve(carpeta, e.name)) : e.name.endsWith('.ts') ? [resolve(carpeta, e.name)] : []);
const relativo = (f: string) => ruta(relative(process.cwd(), f));
/** Archivos de la 007, identificados por nombre y no por una lista fija. */
const es007 = (s: string) => /(?:-007\.ts$|asistencia-ia\.ts$|asistid[ao]s?[.-]|interpretar-busqueda\.ts$|privacidad-descripcion\.ts$|autorizacion-asistencia\.ts$)/.test(ruta(s));
const fuentes007 = () => archivosTs(resolve('src')).map(relativo).filter(es007).sort();
const modulos007 = () => grafo().modules.filter(m => ruta(m.source).startsWith('src/') && es007(m.source));
const internos = (m: { dependencies: Dependencia[] }) => m.dependencies.filter(d => !d.resolved.includes('node_modules') && !d.dependencyTypes.includes('core')).map(d => ruta(d.resolved));
const externos = (m: { dependencies: Dependencia[] }) => m.dependencies.filter(d => d.resolved.includes('node_modules')).map(d => ruta(d.resolved));

test('el código actual cumple todas las reglas compartidas, sin ciclos entre módulos', () => {
  expect(grafo().summary.violations.map(v => `${v.rule.name}: ${v.from} -> ${v.to}`)).toEqual([]);
}, 90000);

test('el análisis cubre todos los archivos de la 007 y estos viven en Catálogo o en la composición', () => {
  const enDisco = fuentes007();
  expect(modulos007().map(m => ruta(m.source)).sort()).toEqual(enDisco);
  expect(enDisco.length).toBeGreaterThanOrEqual(19);
  expect(enDisco.filter(f => !/^src\/(modulos\/catalogo\/(aplicacion|infraestructura|presentacion)|composicion)\//.test(f))).toEqual([]);
}, 90000);

test('Aplicación de la 007 solo depende de Aplicación y Dominio de Catálogo, de su API pública y del núcleo compartido, sin frameworks ni Infraestructura', () => {
  const aplicacion = modulos007().filter(m => ruta(m.source).startsWith('src/modulos/catalogo/aplicacion/'));
  expect(aplicacion.length).toBeGreaterThanOrEqual(6);
  for (const m of aplicacion) {
    for (const d of internos(m)) expect([m.source, d, /^src\/(modulos\/catalogo\/(aplicacion|dominio)\/|modulos\/catalogo\/api-publica\.|compartido\/(aplicacion|dominio)\/)/.test(d)]).toEqual([m.source, d, true]);
    expect([m.source, externos(m)]).toEqual([m.source, []]);
  }
}, 90000);

test('el puerto de asistencia solo conoce contratos de Aplicación (sin Infraestructura, presentación ni proveedor)', () => {
  const puerto = modulos007().find(m => ruta(m.source) === 'src/modulos/catalogo/aplicacion/puertos/asistencia-ia.ts')!;
  expect(internos(puerto).every(d => /^src\/(modulos\/catalogo\/aplicacion\/|compartido\/aplicacion\/)/.test(d))).toBe(true);
  expect(externos(puerto)).toEqual([]);
}, 90000);

test('Infraestructura de la 007 implementa los puertos sin depender de presentación, composición ni otros módulos', () => {
  const infra = modulos007().filter(m => ruta(m.source).startsWith('src/modulos/catalogo/infraestructura/'));
  expect(infra.length).toBeGreaterThanOrEqual(6);
  for (const m of infra) {
    for (const d of internos(m)) expect([m.source, d, /^src\/(modulos\/catalogo\/(aplicacion|infraestructura|dominio)\/|compartido\/(dominio|aplicacion|infraestructura)\/)/.test(d)]).toEqual([m.source, d, true]);
    for (const e of externos(m)) expect([m.source, /node_modules\/(typeorm|pg)\//.test(e)]).toEqual([m.source, true]);
  }
}, 90000);

test('la presentación usa los casos de uso y la identidad pública de la 001, nunca Infraestructura', () => {
  const presentacion = modulos007().filter(m => ruta(m.source).startsWith('src/modulos/catalogo/presentacion/'));
  expect(presentacion.length).toBeGreaterThanOrEqual(2);
  for (const m of presentacion) for (const d of internos(m)) {
    expect([m.source, d, /infraestructura|composicion/.test(d)]).toEqual([m.source, d, false]);
    if (/^src\/modulos\/(?!catalogo\/)/.test(d)) expect([m.source, d]).toEqual([m.source, 'src/modulos/usuarios-acceso/api-publica.ts']);
  }
}, 90000);

test('solo la composición conecta los adaptadores de Infraestructura de la 007', () => {
  const adaptadores = new Set(modulos007().map(m => ruta(m.source)).filter(s => s.startsWith('src/modulos/catalogo/infraestructura/')));
  const consumidores = grafo().modules.filter(m => ruta(m.source).startsWith('src/') && m.dependencies.some(d => adaptadores.has(ruta(d.resolved)))).map(m => ruta(m.source));
  expect(consumidores.filter(s => !/^src\/(composicion\/|modulos\/catalogo\/infraestructura\/)/.test(s))).toEqual([]);
}, 90000);

test('ningún otro módulo de negocio importa archivos de la 007', () => {
  for (const m of grafo().modules.filter(x => /^src\/modulos\/(?!catalogo\/)/.test(ruta(x.source))))
    for (const d of internos(m)) expect([m.source, es007(d)]).toEqual([m.source, false]);
}, 90000);

test('el código de producción no importa simuladores ni soporte de pruebas', () => {
  const ofensores = archivosTs(resolve('src')).filter(f => /from\s+'[^']*\/test\/|from\s+'[^']*soporte\//.test(readFileSync(f, 'utf8'))).map(relativo);
  expect(ofensores).toEqual([]);
});

test('ningún SDK de proveedor está instalado y solo Infraestructura podría referir al proveedor', () => {
  const paquete = JSON.parse(readFileSync('package.json', 'utf8')) as Record<string, Record<string, string> | undefined>;
  const dependencias = Object.keys({ ...paquete['dependencies'], ...paquete['devDependencies'] });
  expect(dependencias.filter(d => /genai|generative-ai|gemini|openai|anthropic|vertex/i.test(d))).toEqual([]);
  const mencionan = archivosTs(resolve('src')).filter(f => /generativelanguage\.googleapis|@google\/genai|aiplatform\.googleapis/i.test(readFileSync(f, 'utf8'))).map(relativo);
  expect(mencionan.filter(f => !f.startsWith('src/modulos/catalogo/infraestructura/'))).toEqual([]);
});

test('solo la Infraestructura de Catálogo contiene SQL sobre las tablas de la asistencia', () => {
  const tocan = archivosTs(resolve('src')).filter(f => /\bcatalogo_asistencia_/.test(readFileSync(f, 'utf8'))).map(relativo).sort();
  expect(tocan.length).toBeGreaterThan(0);
  expect(tocan.filter(f => !f.startsWith('src/modulos/catalogo/infraestructura/'))).toEqual([]);
});
