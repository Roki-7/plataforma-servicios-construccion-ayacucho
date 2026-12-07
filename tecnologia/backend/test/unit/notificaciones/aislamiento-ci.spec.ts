import { describe, expect, test } from '@jest/globals';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// T071 · La CI de la 006 es propia y las suites de cada funcionalidad se seleccionan por nombre de ruta: ninguna ejecuta pruebas de otra por accidente.
const raiz = resolve('../..');
const leer = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const archivos = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? archivos(resolve(dir, e.name)) : [resolve(dir, e.name)]);
const notificaciones = leer('.github/workflows/notificaciones.yml');
const sinComentarios = notificaciones.split('\n').filter(l => !l.trimStart().startsWith('#')).join('\n');

describe('workflow de la 006', () => {
  test('se activa solo por la 006 y por tecnologia, con evidencia y artefactos propios', () => {
    expect(notificaciones).toMatch(/^name: 006 Notificaciones$/m);
    expect(notificaciones).toContain('branches: [main, 006-notificaciones]');
    expect(notificaciones).toContain("'specs/006-notificaciones/**'");
    expect(notificaciones).toContain('tecnologia/.local/evidencia/006/ci');
    expect(sinComentarios).not.toMatch(/evidencia\/005|EVIDENCIA_005|finalizacion-005-/);
  });
  test('tiene los trabajos calidad y validar-006 y espera 29 migraciones', () => {
    expect(notificaciones).toMatch(/^ {2}calidad:$/m); expect(notificaciones).toMatch(/^ {2}validar-006:$/m);
    expect(notificaciones).toContain('[ "$total" -eq 29 ]');
  });
  test('ejecuta las suites de la 006 con su propio script y la regresión de la 005, la 004 y la 003', () => {
    for (const s of ['test:integration:006', 'test:integration:005', 'test:integration:004', 'test:integration:003']) expect(notificaciones).toContain(`run ${s}`);
    expect(notificaciones).toContain('--testPathPatterns "notificaciones|seguimiento|contratacion|solicitudes-cotizaciones"');
    expect(notificaciones).toContain('npm --prefix tecnologia/backend run test:unit -- --testPathPatterns "notificaciones|seguimiento|contratacion"');
  });
  test('mantiene la integración en su runner y ejecuta una sola suite de navegador en otro', () => {
    const [integracion = '', t053 = ''] = sinComentarios.split(/^ {2}t053:$/m);
    expect(integracion).toContain('up -d --wait postgres redis correo objetos');
    expect([...integracion.matchAll(/down -v/g)]).toHaveLength(1);
    expect(integracion).not.toMatch(/\bk6\b|playwright test|playwright\.003\.config\.ts/);
    expect(t053).toContain('runs-on: ubuntu-24.04');
    expect(t053).toContain('WASIMAKI_T053_CI');
    expect(t053).toContain('ayacucho_003_test_t053_ci');
    expect(t053).toContain('-p ayacucho-t053-ci');
    expect(t053).toContain('compose.t053-ci.yaml');
    expect(t053).toContain('playwright.003.config.ts');
    expect(t053).toContain('--list --reporter=json test/e2e/notificaciones/notificaciones.spec.ts');
    expect(t053.match(/npm run test:e2e/g)).toHaveLength(1);
    expect(t053).toContain('verificar-t053-ci.mjs');
    expect(t053).toContain('trace.zip');
    expect(t053).not.toMatch(/down -v|smtp-caido\.spec\.ts/);
    expect(t053).toMatch(/Retirar el proyecto efímero de T053\n\s+if: always\(\)/);
  });
  test('ejecuta Swagger por ruta exacta en calidad y exige 11 pruebas sin fallos', () => {
    expect(notificaciones).toContain('--runTestsByPath test/unit/documentacion-api.spec.ts');
    expect(notificaciones).toContain('r.numTotalTests !== 11 || r.numPassedTests !== 11');
    expect(notificaciones).toContain("SCARF_ANALYTICS: 'false'");
  });
  test('las otras CI esperan el mismo número de migraciones que aplica el árbol', () => {
    expect(leer('.github/workflows/contratacion.yml')).toContain('[ "$total" -eq 29 ]');
    expect(leer('.github/workflows/finalizacion.yml')).toContain('[ "$total" -eq 29 ]');
  });
});

describe('selección de suites por nombre de ruta', () => {
  const rutas = (carpeta: string) => archivos(resolve('test', carpeta)).map(f => f.replaceAll('\\', '/'));
  test('el script de la 006 selecciona solo la carpeta notificaciones', () => {
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts['test:integration:006']).toMatch(/--testPathPatterns notificaciones$/);
    for (const f of rutas('integration/notificaciones')) expect(f).toMatch(/\/notificaciones\//);
  });
  test('ninguna suite de la 006 contiene el nombre de otro flujo en su ruta, así ningún otro flujo la ejecuta', () => {
    const propias = ['unit', 'contract', 'integration', 'architecture'].flatMap(g => rutas(g)).filter(f => /notificaciones/.test(f));
    expect(propias.length).toBeGreaterThanOrEqual(10);
    for (const f of propias) expect([f, /prestadores-catalogo|solicitudes-cotizaciones|contratacion|seguimiento/.test(f.slice(f.indexOf('/test/')))]).toEqual([f, false]);
  });
  test('ninguna suite de otro flujo contiene notificaciones en su ruta, así la 006 no arrastra pruebas ajenas', () => {
    const ajenas = ['unit', 'contract', 'integration', 'architecture'].flatMap(g => rutas(g)).filter(f => !/notificaciones/.test(f.slice(f.indexOf('/test/')))).length;
    expect(ajenas).toBeGreaterThan(50);
  });
  test('la validación de la 001 excluye las suites de la 006 en el backend y en el frontend', () => {
    const script = leer('tecnologia/scripts/validar-001-ci.sh');
    expect(script).toContain('prestadores-catalogo|solicitudes-cotizaciones|contratacion|seguimiento|notificaciones');
    expect(script).toContain('--exclude "test/unit/notificaciones/**"');
  });
  test('el script de reencolado manual existe, no imprime datos personales y es solo de respaldo', () => {
    const paquete = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
    expect(paquete['avisos:reencolar']).toContain('reencolar-avisos.ts'); expect(paquete['avisos:estado']).toContain('estado-avisos.ts');
    const texto = readFileSync('scripts/reencolar-avisos.ts', 'utf8') + readFileSync('scripts/estado-avisos.ts', 'utf8');
    expect(texto).not.toMatch(/[$][{][^}]*(correo|email|cuenta|[.]id([^a-z_]|$))/i); expect(texto).not.toMatch(/SELECT[^`]*[^_a-z](correo|email)/i);
  });
});
