import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

// PR12 para la 006 (Notificaciones). Las reglas viven en tecnologia/dependency-cruiser.cjs, compartido con 001–005; aquí se verifican los acuerdos propios de la 006.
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
const capaDe = (s: string) => /modulos\/notificaciones\/(dominio|aplicacion|infraestructura|presentacion)\//.exec(ruta(s))?.[1] ?? (/modulos\/notificaciones\/api-publica\./.test(ruta(s)) ? 'api-publica' : 'raiz');

test('el código actual cumple todas las reglas, sin ciclos entre módulos', () => {
  expect(grafo().summary.violations.map(v => `${v.rule.name}: ${v.from} -> ${v.to}`)).toEqual([]);
}, 90000);

test('el análisis cubre todos los archivos del módulo (sin listas fijas)', () => {
  const enDisco = archivosTs(resolve('src/modulos/notificaciones')).map(f => ruta(relative(process.cwd(), f))).sort();
  expect(grafo().modules.map(m => ruta(m.source)).filter(s => s.startsWith('src/modulos/notificaciones/')).sort()).toEqual(enDisco);
  expect(enDisco.length).toBeGreaterThan(20);
}, 90000);

test('el dominio no depende de infraestructura; la aplicación no toca infraestructura ni frameworks; ninguna capa usa internos de otro módulo', () => {
  for (const m of grafo().modules.filter(x => ruta(x.source).startsWith('src/modulos/notificaciones/'))) {
    const capa = capaDe(m.source);
    for (const d of m.dependencies) {
      const destino = ruta(d.resolved); const externo = destino.includes('node_modules') || d.dependencyTypes.includes('core');
      if (capa === 'dominio' && !externo) expect([m.source, /^src\/(modulos\/notificaciones\/dominio|compartido\/dominio)\//.test(destino)]).toEqual([m.source, true]);
      if (capa === 'aplicacion') expect([m.source, /infraestructura|presentacion|composicion|node_modules\/(?:@nestjs|typeorm|pg|express|react)/.test(destino)]).toEqual([m.source, false]);
      const ajeno = /^src\/modulos\/(?!notificaciones\/)([^/]+)\//.exec(destino);
      if (ajeno) expect([m.source, /^src\/modulos\/[^/]+\/api-publica\./.test(destino)]).toEqual([m.source, true]);
    }
  }
}, 90000);

test('Notificaciones no importa a Contrataciones ni a Usuarios: los puertos DirectorioDeCorreos y PlazosDeRespuesta los implementa la composición', () => {
  for (const m of grafo().modules.filter(x => ruta(x.source).startsWith('src/modulos/notificaciones/')))
    for (const d of m.dependencies) expect([m.source, /^src\/modulos\/(contrataciones|usuarios-acceso)\//.test(ruta(d.resolved))]).toEqual([m.source, false]);
  const avisos = ruta(readFileSync(resolve('src/composicion/avisos-006.ts'), 'utf8'));
  expect(avisos).toContain('PlazosContratacionesPostgres'); expect(avisos).toContain('ApiDirectorioDeCuentas');
});

test('solo Notificaciones escribe en avisos_negocio; ningún otro módulo contiene SQL sobre la tabla', () => {
  const ajenos = archivosTs(resolve('src/modulos')).filter(f => !ruta(f).includes('/modulos/notificaciones/'));
  const ofensores = ajenos.filter(f => /\bavisos_negocio\b/.test(readFileSync(f, 'utf8'))).map(f => ruta(relative(process.cwd(), f)));
  expect(ofensores).toEqual([]);
});

test('la única puerta de escritura de avisos nuevos es AvisosNegocioPostgres.registrar; el resto del módulo solo actualiza lectura y entrega', () => {
  const insertan = archivosTs(resolve('src')).filter(f => /INSERT\s+INTO\s+avisos_negocio\b/i.test(readFileSync(f, 'utf8'))).map(f => ruta(relative(process.cwd(), f)));
  expect(insertan).toEqual(['src/modulos/notificaciones/infraestructura/avisos-negocio.ts']);
});

test('ninguna consulta de la bandeja carece del filtro por cuenta destinataria', () => {
  const repo = readFileSync(resolve('src/modulos/notificaciones/infraestructura/repositorio-avisos.ts'), 'utf8');
  const consultas = repo.match(/FROM avisos_negocio[^`]*|UPDATE avisos_negocio[^`]*/g) ?? [];
  expect(consultas.length).toBeGreaterThanOrEqual(4);
  for (const c of consultas) expect(c.includes('cuenta_destinatario_id = $1::uuid') || c.includes('${condiciones.join')).toBe(true);
  expect(repo).toContain("const condiciones = ['a.cuenta_destinatario_id = $1::uuid']");
});

test('el proceso de envío no mantiene transacciones: no usa transaction ni QueryRunner', () => {
  const worker = readFileSync(resolve('src/modulos/notificaciones/infraestructura/worker-avisos-negocio.ts'), 'utf8');
  expect(worker).not.toMatch(/\.transaction\(|createQueryRunner|startTransaction|BEGIN/);
});
