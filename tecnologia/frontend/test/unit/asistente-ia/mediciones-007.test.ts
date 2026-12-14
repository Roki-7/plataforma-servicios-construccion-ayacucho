// INC-007-04: protección de las mediciones de US2. Usa solo un directorio temporal propio; nunca la evidencia real.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { carpetaMediciones007, guardarMediciones007 } from '../../soporte/asistente-ia/mediciones.js';

describe('mediciones de US2 por ejecución (INC-007-04)', () => {
  let raiz = '';
  beforeEach(() => { raiz = mkdtempSync(join(tmpdir(), 'wasimaki-inc-007-04-')); });
  afterEach(() => { rmSync(raiz, { recursive: true, force: true }); });
  test('la carpeta se deriva del JUnit de la ejecución y nunca es la compartida us2-mediciones', () => {
    const carpeta = carpetaMediciones007(join(raiz, 'corrida-a', 'e2e.xml'), raiz);
    expect(carpeta).toBe(resolve(raiz, 'corrida-a', 'e2e-us2-mediciones'));
    expect(carpeta).not.toBe(resolve(raiz, 'us2-mediciones'));
    expect(carpetaMediciones007(join(raiz, 'us2.xml'), raiz)).toBe(resolve(raiz, 'us2-us2-mediciones'));
  });
  test('dos ejecuciones con JUnit distintos escriben en carpetas distintas y no se pisan', () => {
    const a = carpetaMediciones007(join(raiz, 'ejecucion-1.xml'), raiz);
    const b = carpetaMediciones007(join(raiz, 'ejecucion-2.xml'), raiz);
    guardarMediciones007(a, 'chromium-360', [{ caso: 'a', ms: 1 }]);
    guardarMediciones007(b, 'chromium-360', [{ caso: 'b', ms: 2 }]);
    expect(JSON.parse(readFileSync(join(a, 'chromium-360.json'), 'utf8'))).toEqual([{ caso: 'a', ms: 1 }]);
    expect(JSON.parse(readFileSync(join(b, 'chromium-360.json'), 'utf8'))).toEqual([{ caso: 'b', ms: 2 }]);
  });
  test('no sobrescribe un archivo existente (escritura exclusiva)', () => {
    const carpeta = carpetaMediciones007(join(raiz, 'e.xml'), raiz);
    mkdirSync(carpeta, { recursive: true });
    writeFileSync(join(carpeta, 'webkit-1366.json'), 'historico');
    expect(() => guardarMediciones007(carpeta, 'webkit-1366', [])).toThrow(/EEXIST/);
    expect(readFileSync(join(carpeta, 'webkit-1366.json'), 'utf8')).toBe('historico');
  });
  test('la carpeta compartida anterior queda intacta', () => {
    const compartida = join(raiz, 'us2-mediciones');
    mkdirSync(compartida); writeFileSync(join(compartida, 'firefox-768.json'), 'previo');
    guardarMediciones007(carpetaMediciones007(join(raiz, 'nueva.xml'), raiz), 'firefox-768', [{ ms: 3 }]);
    expect(readdirSync(compartida)).toEqual(['firefox-768.json']);
    expect(readFileSync(join(compartida, 'firefox-768.json'), 'utf8')).toBe('previo');
  });
  test('exige JUnit explícito y una ruta dentro de la evidencia', () => {
    expect(() => carpetaMediciones007(undefined, raiz)).toThrow(/PLAYWRIGHT_JUNIT_OUTPUT_FILE/);
    expect(() => carpetaMediciones007('', raiz)).toThrow(/PLAYWRIGHT_JUNIT_OUTPUT_FILE/);
    expect(() => carpetaMediciones007(join(raiz, '..', 'fuera.xml'), raiz)).toThrow(/dentro de la evidencia/);
  });
  test('rechaza nombres de proyecto que podrían escapar de la carpeta', () => {
    const carpeta = carpetaMediciones007(join(raiz, 'e.xml'), raiz);
    for (const nombre of ['../chromium-360', 'chromium-360/../../x', 'otro-360', '']) expect(() => guardarMediciones007(carpeta, nombre, [])).toThrow(/Proyecto/);
  });
});
