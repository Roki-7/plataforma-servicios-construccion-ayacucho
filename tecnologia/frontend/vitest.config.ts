import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Aislamiento de evidencias (incidente 007 del 2026-12-08). Sin contexto 007 el JUnit sigue en `evidencia/001/frontend-junit.xml`, como en 001–006.
 * En contexto 007 (`WASIMAKI_ESPECIFICACION=007` o rutas `asistente-ia` en la orden) el destino por omisión es `evidencia/007` y se rechaza un
 * `--outputFile.junit` dentro de la evidencia de 001–006.
 */
const argumentos = process.argv.slice(2);
const contexto007 = process.env['WASIMAKI_ESPECIFICACION'] === '007' || argumentos.some(a => a.includes('asistente-ia'));
const raizEvidencias = fileURLToPath(new URL('../.local/evidencia/', import.meta.url));
function junit(): string {
  if (!contexto007) return '../.local/evidencia/001/frontend-junit.xml';
  const i = argumentos.findIndex(a => a.startsWith('--outputFile.junit'));
  const pedido = i < 0 ? undefined : argumentos[i]!.includes('=') ? argumentos[i]!.split('=').slice(1).join('=') : argumentos[i + 1];
  const destino = resolve(pedido ?? resolve(raizEvidencias, '007/frontend-unit-junit.xml'));
  for (const n of ['001', '002', '003', '004', '005', '006']) {
    const d = relative(resolve(raizEvidencias, n), destino);
    if (!(isAbsolute(d) || d === '..' || d.startsWith(`..${sep}`))) throw new Error(`Evidencia 007: el destino ${destino} pertenece a la evidencia histórica ${n}.`);
  }
  return destino;
}

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', testTimeout: 20000, hookTimeout: 20000, include: ['test/unit/**/*.test.{ts,tsx}'], setupFiles: ['test/soporte/vitest.ts'], reporters: ['default', 'junit'], outputFile: { junit: junit() } },
});
