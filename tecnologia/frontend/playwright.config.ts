import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

// El contexto automático de fallos puede copiar valores de campos privados.
process.env['PLAYWRIGHT_NO_COPY_PROMPT'] = '1';

// Aislamiento de evidencias (INC-007-03): en el contexto 007 este ejecutor no se carga, ni siquiera para --list, porque sus reporteros escriben la evidencia de la 001.
if (process.env['WASIMAKI_ESPECIFICACION'] === '007' || process.argv.some(a => a.includes('asistente-ia'))) {
  throw new Error('Contexto 007: use playwright.007.config.ts. Esta configuración escribe la evidencia de la 001.');
}

const evidencia = resolve(process.env['E2E_EVIDENCIA'] ?? '../.local/evidencia/001');
export default defineConfig({
  timeout: 60000,
  // Las pruebas 007 tienen su propia configuración, entorno y evidencia (`playwright.007.config.ts`); este ejecutor de la 001 no las recoge.
  testIgnore: '**/asistente-ia/**',
  testDir: './test/e2e', fullyParallel: true, forbidOnly: Boolean(process.env['CI']), retries: 0,
  outputDir: resolve(evidencia, 'playwright-results'),
  reporter: [['./test/soporte/reportes-seguros.ts', { evidencia }], ['list'], ['html', { outputFolder: resolve(evidencia, 'playwright'), open: 'never' }], ['json', { outputFile: resolve(evidencia, 'playwright.json') }], ['junit', { outputFile: resolve(evidencia, 'playwright-junit.xml') }]],
  use: { baseURL: 'https://localhost:8443', ignoreHTTPSErrors: false, trace: 'off', screenshot: 'off', video: 'off' },
  projects: ['chromium', 'firefox', 'webkit'].flatMap((browserName) => [360, 768, 1366].map((width) => ({
    name: `${browserName}-${width}`, use: { ...devices[browserName === 'chromium' ? 'Desktop Chrome' : browserName === 'firefox' ? 'Desktop Firefox' : 'Desktop Safari'], viewport: { width, height: 900 }, ...(browserName === 'firefox' ? { launchOptions: { firefoxUserPrefs: { 'security.enterprise_roots.enabled': true } } } : {}) },
  }))),
  ...(process.env['E2E_EXTERNAL_WEB'] === 'true' ? {} : { webServer: { command: 'npm run dev -- --host 127.0.0.1 --mode validation', url: 'http://127.0.0.1:5173', reuseExistingServer: !process.env['CI'] } }),
  metadata: { funcionalidad: '001', alcance: 'Fundación, US1–US7 y controles transversales. El comando registrado define la selección ejecutada.', plataforma: process.platform, node: process.version, caCert: process.env['NODE_EXTRA_CA_CERTS'] ?? resolve('../.local/tls/ca.crt') },
});
