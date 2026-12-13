/**
 * Preparación del recorrido de navegador 007 (T016): compila la web, levanta el entorno local de `servidor-e2e.ts` (API 007 con intérprete simulado sobre una
 * base desechable, origen HTTPS 8457) y lo detiene al terminar. Sin Gemini, sin claves reales y sin servicios externos.
 * La contraseña ficticia y el token de control se generan por ejecución y solo viajan por el entorno de este proceso y sus hijos.
 */
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const backend = resolve(frontend, '../backend');
const web = resolve(frontend, '../.local/e2e-007/web');

export default async function prepararEntorno007() {
  if (!process.env['DATABASE_URL_007_PRUEBAS']) throw new Error('Falta DATABASE_URL_007_PRUEBAS (PostgreSQL desechable de la 007).');
  process.env['E2E_007_CONTRASENA'] ??= randomBytes(18).toString('base64url');
  process.env['E2E_007_CONTROL'] ??= randomBytes(32).toString('base64url');
  process.env['E2E_007_WEB'] = web;

  execFileSync(process.execPath, [resolve(frontend, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'warn'], { cwd: frontend, stdio: 'inherit',
    // D-706B: el build de validación es el del despliegue que ofrece la 007.
    env: { ...process.env, VITE_ASISTENCIA_007: 'true' } });

  const servidor = spawn(process.execPath, [resolve(backend, 'node_modules/tsx/dist/cli.mjs'), 'test/soporte/asistente-ia/servidor-e2e.ts'], {
    cwd: backend, env: { ...process.env, NODE_OPTIONS: '' }, stdio: ['pipe', 'pipe', 'inherit'],
  });
  const listo = await new Promise<string>((ok, no) => {
    const plazo = setTimeout(() => no(new Error('El entorno 007 no estuvo listo en 120 s.')), 120_000);
    servidor.once('exit', codigo => { clearTimeout(plazo); no(new Error(`El entorno 007 terminó antes de estar listo (código ${codigo}).`)); });
    createInterface({ input: servidor.stdout! }).on('line', linea => { if (linea.startsWith('LISTO ')) { clearTimeout(plazo); ok(linea.slice(6)); } });
  });
  const datos = JSON.parse(listo) as { cuentas: unknown; clasificaciones: unknown };
  process.env['E2E_007_CUENTAS'] = JSON.stringify(datos.cuentas);
  process.env['E2E_007_CLASIFICACIONES'] = JSON.stringify(datos.clasificaciones);

  return async () => {
    const fin = new Promise<void>(ok => servidor.once('exit', () => ok()));
    servidor.stdin!.end();
    const plazo = setTimeout(() => servidor.kill(), 20_000);
    await fin; clearTimeout(plazo);
  };
}
