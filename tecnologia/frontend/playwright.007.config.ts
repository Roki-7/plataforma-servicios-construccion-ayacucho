import { existsSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { evidencia007, origen007 } from './test/soporte/asistente-ia/entorno.js';
import { prepararRegistro007 } from './test/soporte/asistente-ia/reportes-seguros.js';

process.env['PLAYWRIGHT_NO_COPY_PROMPT'] = '1';
// T036: registro de textos sensibles compartido con los trabajadores; el reporte seguro lo usa para redactar y lo elimina al terminar.
prepararRegistro007();
// Aislamiento de evidencias (INC-007-01 a 03): el descubrimiento (`--list`) solo informa por consola y no escribe archivos. Una ejecución exige un JUnit
// explícito, dentro de `evidencia/007` y todavía inexistente, para que ninguna evidencia anterior (incluida la de la 007) quede sobrescrita.
const listar = process.argv.includes('--list');
const junitPedido = process.env['PLAYWRIGHT_JUNIT_OUTPUT_FILE'];
if (!listar && !junitPedido) throw new Error('Playwright 007 requiere PLAYWRIGHT_JUNIT_OUTPUT_FILE con un archivo nuevo dentro de la evidencia 007.');
const junit007 = resolve(junitPedido ?? resolve(evidencia007, 'listado-sin-escritura.xml'));
const relativoJunit = relative(evidencia007, junit007);
if (relativoJunit === '' || isAbsolute(relativoJunit) || relativoJunit === '..' || relativoJunit.startsWith(`..${sep}`)) {
  throw new Error('Playwright 007 requiere que PLAYWRIGHT_JUNIT_OUTPUT_FILE quede dentro de la evidencia 007.');
}
if (!listar && existsSync(junit007)) throw new Error('Playwright 007 no sobrescribe evidencias: PLAYWRIGHT_JUNIT_OUTPUT_FILE ya existe; use un nombre nuevo.');
const seguro = './test/soporte/asistente-ia/reportes-seguros.ts';
const navegadores = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' } as const;

export default defineConfig({
  testDir: './test/e2e/asistente-ia',
  // Entorno local de la 007 (API con intérprete simulado sobre base desechable + origen HTTPS 8457); se detiene al terminar.
  globalSetup: './test/soporte/asistente-ia/global-setup.ts',
  expect: { timeout: 15_000 },
  workers: 1,
  retries: 0,
  timeout: 60_000,
  outputDir: resolve(evidencia007, 'navegadores'),
  // El reporte seguro va primero (redacta errores antes de imprimirlos y de guardarlos) y último (limpia y escanea las evidencias en disco).
  reporter: listar ? [['list']] : [
    [seguro, { fase: 'inicio' }], ['list'], ['junit', { outputFile: junit007 }],
    [seguro, { fase: 'fin', rutas: [junit007], conservarBinarios: process.env['CONSERVAR_TRAZAS_007'] === '1' }],
  ],
  use: { baseURL: origen007, ignoreHTTPSErrors: false, trace: 'off', screenshot: 'off', video: 'off' },
  projects: (['chromium', 'firefox', 'webkit'] as const).flatMap(navegador => [360, 768, 1366].map(ancho => ({
    name: `${navegador}-${ancho}`,
    use: {
      ...devices[navegadores[navegador]],
      viewport: { width: ancho, height: 900 },
      ...(navegador === 'firefox' ? { launchOptions: { firefoxUserPrefs: { 'security.enterprise_roots.enabled': true } } } : {}),
    },
  }))),
});
