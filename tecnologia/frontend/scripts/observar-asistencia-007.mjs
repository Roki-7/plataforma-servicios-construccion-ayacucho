/**
 * T037 · Entorno para la observación manual con lector de pantalla de la 007.
 * Levanta el mismo entorno que las pruebas e2e: compilación web con `VITE_ASISTENCIA_007=true`, API 007 con intérprete simulado sobre una base
 * desechable del PostgreSQL aislado de la 007 y origen `https://localhost:8457`. Muestra las cuentas ficticias y una contraseña ficticia generada en
 * esta ejecución, que no se guarda en ningún archivo. Se detiene con Enter o Ctrl+C, y entonces se elimina la base desechable.
 * Sin Gemini, sin claves reales y sin red externa. No escribe en la evidencia de ninguna especificación.
 * Uso (PowerShell, desde tecnologia/frontend):
 *   $env:PATH = "..\.local\toolchain\node_modules\node\bin;" + $env:PATH; node scripts/observar-asistencia-007.mjs
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backend = resolve(frontend, '../backend');
const local = resolve(frontend, '../.local');
const web = resolve(local, 'e2e-007/web');

const ca = new X509Certificate(readFileSync(resolve(local, 'tls/ca.crt')));
const vence = new Date(ca.validTo);
if (vence.getTime() <= Date.now()) throw new Error(`La CA local de validación venció el ${vence.toISOString()}. Hay que regenerarla antes de observar.`);
const dias = Math.floor((vence.getTime() - Date.now()) / 86_400_000);

if (!process.env['DATABASE_URL_007_PRUEBAS']) {
  // Solo el contenedor PostgreSQL aislado de la 007 (etiqueta wasimaki.validacion=007); nunca el de otra especificación.
  const nombre = execFileSync('docker', ['ps', '--filter', 'label=wasimaki.validacion=007', '--format', '{{.Names}}'], { encoding: 'utf8' }).trim().split('\n')[0];
  if (!nombre) throw new Error('No está en ejecución el PostgreSQL aislado de la 007 (etiqueta wasimaki.validacion=007). No se inicia ningún contenedor desde aquí.');
  const entorno = execFileSync('docker', ['inspect', nombre, '--format', '{{range .Config.Env}}{{println .}}{{end}}'], { encoding: 'utf8' }).split('\n');
  const valor = clave => entorno.find(l => l.startsWith(`${clave}=`))?.slice(clave.length + 1) ?? '';
  const puerto = execFileSync('docker', ['port', nombre, '5432/tcp'], { encoding: 'utf8' }).trim().split('\n')[0].replace(/^.*:/, '');
  process.env['DATABASE_URL_007_PRUEBAS'] = `postgresql://${encodeURIComponent(valor('POSTGRES_USER'))}:${encodeURIComponent(valor('POSTGRES_PASSWORD'))}@127.0.0.1:${puerto}/${valor('POSTGRES_DB')}`;
}
const contrasena = randomBytes(12).toString('base64url');
process.env['E2E_007_CONTRASENA'] = contrasena;
process.env['E2E_007_CONTROL'] = randomBytes(32).toString('base64url');
process.env['E2E_007_WEB'] = web;
process.env['WASIMAKI_ESPECIFICACION'] = '007';

console.log('Compilando la web con la asistencia ofrecida…');
execFileSync(process.execPath, [resolve(frontend, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'warn'], {
  cwd: frontend, stdio: 'inherit', env: { ...process.env, VITE_ASISTENCIA_007: 'true' },
});
const servidor = spawn(process.execPath, [resolve(backend, 'node_modules/tsx/dist/cli.mjs'), 'test/soporte/asistente-ia/servidor-e2e.ts'], {
  cwd: backend, env: { ...process.env, NODE_OPTIONS: '' }, stdio: ['pipe', 'pipe', 'inherit'],
});
const listo = await new Promise((ok, no) => {
  const plazo = setTimeout(() => no(new Error('El entorno 007 no estuvo listo en 120 s.')), 120_000);
  servidor.once('exit', codigo => { clearTimeout(plazo); no(new Error(`El entorno 007 terminó antes de estar listo (código ${codigo}).`)); });
  createInterface({ input: servidor.stdout }).on('line', linea => { if (linea.startsWith('LISTO ')) { clearTimeout(plazo); ok(JSON.parse(linea.slice(6))); } });
});

console.log(`
Entorno de observación 007 listo: https://localhost:8457
  Cuenta cliente (ficticia):        ${listo.cuentas.cliente}
  Cuenta doble perfil (ficticia):   ${listo.cuentas.doble}
  Contraseña ficticia (solo hoy):   ${contrasena}
  CA local válida hasta:            ${vence.toISOString().slice(0, 10)} (quedan ${dias} días)
Intérprete simulado: use las descripciones de la guía T037. Pulse Enter aquí para detener y borrar la base desechable.
`);

let cerrando = false;
async function detener() {
  if (cerrando) return; cerrando = true;
  const fin = new Promise(ok => servidor.once('exit', () => ok()));
  servidor.stdin.end();
  const plazo = setTimeout(() => servidor.kill(), 20_000);
  await fin; clearTimeout(plazo);
  console.log('Entorno detenido.');
  process.exit(0);
}
process.on('SIGINT', () => { void detener(); });
const entrada = createInterface({ input: process.stdin });
entrada.once('line', () => { void detener(); });
entrada.once('close', () => { void detener(); });
