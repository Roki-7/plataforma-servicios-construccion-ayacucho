import { describe, expect, test } from '@jest/globals';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// T049 · La CI de la 005 es propia y las suites de cada funcionalidad se seleccionan por nombre de ruta: ninguna ejecuta pruebas de otra por accidente.
const raiz = resolve('../..');
const leer = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const archivos = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? archivos(resolve(dir, e.name)) : [resolve(dir, e.name)]);
const finalizacion = leer('.github/workflows/finalizacion.yml');

describe('workflow de la 005', () => {
  test('se activa solo por la 005 y por tecnologia, con evidencia y artefactos propios', () => {
    expect(finalizacion).toMatch(/^name: 005 Finalización y conformidad$/m);
    expect(finalizacion).toContain("branches: [main, 005-finalizacion-conformidad]");
    expect(finalizacion).toContain("'specs/005-finalizacion-conformidad/**'");
    expect(finalizacion).toContain('tecnologia/.local/evidencia/005/ci');
    expect(finalizacion).not.toMatch(/evidencia\/004|EVIDENCIA_004|contratacion-004-/);
  });
  test('espera 28 migraciones y ejecuta las suites de la 005 con su propio script, más la regresión de la 004 y la 003', () => {
    expect(finalizacion).toContain('[ "$total" -eq 28 ]');
    expect(finalizacion).toContain('run test:integration:005');
    expect(finalizacion).toContain('run test:integration:004');
    expect(finalizacion).toContain('run test:integration:003');
    expect(finalizacion).toContain('--testPathPatterns "seguimiento|contratacion|solicitudes-cotizaciones"');
  });
  test('no usa k6, Playwright ni destruye nada ajeno: solo baja el proyecto Compose efímero del ejecutor', () => {
    expect(finalizacion.split('\n').filter(l => !l.trimStart().startsWith('#')).join('\n')).not.toMatch(/\bk6\b|playwright test/);
    expect([...finalizacion.matchAll(/down -v/g)]).toHaveLength(1);
  });
  test('la 004 y la 005 esperan el mismo número de migraciones (el árbol las aplica todas)', () => {
    expect(leer('.github/workflows/contratacion.yml')).toContain('[ "$total" -eq 28 ]');
  });
});

describe('selección de suites por nombre de ruta', () => {
  const rutas = (carpeta: string) => archivos(resolve('test', carpeta)).map(f => f.replaceAll('\\', '/'));
  test('el script de la 005 selecciona solo la carpeta seguimiento', () => {
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts['test:integration:005']).toMatch(/--testPathPatterns seguimiento$/);
    for (const f of rutas('integration/seguimiento')) expect(f).toMatch(/\/seguimiento\//);
  });
  test('ninguna suite de la 005 contiene el nombre de la 002, la 003 o la 004 en su ruta, así ningún otro flujo la ejecuta', () => {
    const propias = ['unit', 'contract', 'integration', 'architecture'].flatMap(g => rutas(g)).filter(f => /seguimiento/.test(f));
    expect(propias.length).toBeGreaterThanOrEqual(15);
    for (const f of propias) expect([f, /prestadores-catalogo|solicitudes-cotizaciones|contratacion/.test(f.slice(f.indexOf('/test/')))]).toEqual([f, false]);
  });
  test('la validación de la 001 y el resto de scripts excluyen las suites de la 005', () => {
    const script = leer('tecnologia/scripts/validar-001-ci.sh');
    expect(script).toContain('prestadores-catalogo|solicitudes-cotizaciones|contratacion|seguimiento');
    expect(script).toContain('--exclude "test/unit/seguimiento/**"');
  });
});
