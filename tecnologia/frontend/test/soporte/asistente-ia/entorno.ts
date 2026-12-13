import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, realpathSync } from 'node:fs';

export const origen007 = process.env['ORIGEN_007_PRUEBAS'] ?? 'https://localhost:8457';
const url = new URL(origen007);
if (url.protocol !== 'https:' || !['localhost', '127.0.0.1'].includes(url.hostname) || !url.port || url.origin !== origen007) {
  throw new Error('La validación 007 requiere un origen HTTPS local y dedicado.');
}
const local = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../.local');
export const evidencia007 = resolve(local, 'evidencia/007');
for (const ruta of [resolve(local, 'evidencia'), evidencia007]) {
  if (existsSync(ruta) && realpathSync(ruta) !== ruta) throw new Error('La evidencia 007 requiere una ruta local sin redirecciones.');
}
