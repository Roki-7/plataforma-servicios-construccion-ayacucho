import { fileURLToPath } from 'node:url';
import { crearDataSource } from '../compartido/infraestructura/postgres/data-source.js';
import { asegurarDemostracion007 } from '../modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { cargarConfiguracion003 } from './configuracion-003.js';
import { aplicarMigracion007 } from './persistencia-007.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * Preparación **aditiva** de la base para la demostración privada de la 007. No borra ni modifica datos existentes:
 * 1. aplica las migraciones de la 007 que falten (`aplicarMigracion007`: crea tablas y columnas nuevas, idempotente);
 * 2. crea la fila de control de la demostración `ASISTENCIA_IA_DEMOSTRACION` si no existe (`ON CONFLICT DO NOTHING`), con contadores a cero.
 * Solo escribe conteos: nunca URL, credenciales ni identificadores de cuentas. No llama a ningún proveedor.
 */
export async function prepararDemoPrivada007(env: NodeJS.ProcessEnv): Promise<{ readonly migraciones: number; readonly demostracionCreada: boolean }> {
  const demostracion = (env['ASISTENCIA_IA_DEMOSTRACION'] ?? '').trim().toLowerCase();
  if (!uuid.test(demostracion)) throw new Error('ASISTENCIA_IA_DEMOSTRACION debe ser un UUID.');
  const url = cargarConfiguracion003(env).databaseUrl;
  const migraciones = await aplicarMigracion007(url);
  const db = crearDataSource(url, { migrations: [] });
  await db.initialize();
  try { return { migraciones, demostracionCreada: await asegurarDemostracion007(db, demostracion) }; } finally { await db.destroy(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const r = await prepararDemoPrivada007(process.env);
    process.stdout.write(`Preparación 007: migraciones aplicadas ${r.migraciones}; demostración ${r.demostracionCreada ? 'creada' : 'ya existente'}.\n`);
  } catch (error) {
    // Mensaje fijo, salvo los propios de esta herramienta (sin valores del entorno).
    const propio = error instanceof Error && error.message.startsWith('ASISTENCIA_IA_DEMOSTRACION');
    process.stderr.write(`No se pudo preparar la demostración 007${propio ? `: ${error.message}` : '.'}\n`);
    process.exitCode = 1;
  }
}
