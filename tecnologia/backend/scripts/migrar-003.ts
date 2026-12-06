import { aplicarMigraciones003 } from '../src/composicion/migraciones-003.js';
import { baseDeValidacion003, exigirBase003, leerConfiguracion003 } from './entorno-003.js';

// Aplica las migraciones sobre la base dedicada al perfil de validación activo.
try {
  const configuracion = await leerConfiguracion003();
  const aplicadas = await aplicarMigraciones003(exigirBase003(configuracion['DATABASE_URL'], baseDeValidacion003).href);
  process.stdout.write(`Migraciones de la 003 aplicadas: ${aplicadas}.\n`);
} catch {
  process.stderr.write('No se pudieron aplicar las migraciones en la base dedicada de la 003.\n');
  process.exitCode = 1;
}
