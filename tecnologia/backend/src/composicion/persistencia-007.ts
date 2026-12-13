import { crearDataSource } from '../compartido/infraestructura/postgres/data-source.js';
import { CircuitoAsistencia1797000000002 } from '../modulos/catalogo/infraestructura/migraciones/circuito-asistencia-007.js';
import { ControlAsistencia1797000000001 } from '../modulos/catalogo/infraestructura/migraciones/control-asistencia-007.js';
import { RetencionAsistencia1797000000003 } from '../modulos/catalogo/infraestructura/migraciones/retencion-asistencia-007.js';

export async function aplicarMigracion007(url: string): Promise<number> {
  const db = crearDataSource(url, { migrations: [ControlAsistencia1797000000001, CircuitoAsistencia1797000000002, RetencionAsistencia1797000000003] });
  await db.initialize();
  try { return (await db.runMigrations({ transaction: 'each' })).length; }
  finally { await db.destroy(); }
}
