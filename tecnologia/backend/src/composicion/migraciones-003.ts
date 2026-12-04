import type { RegistroPersistencia002 } from './persistencia.js';
import { persistencia003 } from './persistencia.js';
import { Solicitudes1796000000001 } from '../modulos/solicitudes/infraestructura/migraciones/solicitudes.js';
import { Cotizaciones1796000000002 } from '../modulos/cotizaciones/infraestructura/migraciones/cotizaciones.js';
import { AvisosNegocio1796000000003 } from '../modulos/notificaciones/infraestructura/migraciones/avisos-negocio.js';
import { Contrataciones1796000000004 } from '../modulos/contrataciones/infraestructura/migraciones/contrataciones.js';
import { SolicitudesContratada1796000000005 } from '../modulos/solicitudes/infraestructura/migraciones/solicitudes-contratada.js';
import { CotizacionesSeleccion1796000000006 } from '../modulos/cotizaciones/infraestructura/migraciones/cotizaciones-seleccion.js';
import { AvisosContratacion1796000000007 } from '../modulos/notificaciones/infraestructura/migraciones/avisos-contratacion.js';
import { ContratacionesCierre1796000000008 } from '../modulos/contrataciones/infraestructura/migraciones/contrataciones-cierre.js';
import { SolicitudesCompletada1796000000009 } from '../modulos/solicitudes/infraestructura/migraciones/solicitudes-completada.js';
import { AvisosSeguimiento1796000000010 } from '../modulos/notificaciones/infraestructura/migraciones/avisos-seguimiento.js';
import { AvisosEntrega1796000000012 } from '../modulos/notificaciones/infraestructura/migraciones/avisos-entrega.js';
import { Seguimiento1796000000011 } from '../modulos/seguimiento/infraestructura/migraciones/seguimiento.js';
import { persistenciaOferta002 } from './oferta-002.js';

/**
 * Migraciones aditivas de la 003 en orden cronológico, todas posteriores a `1795000000009` (la última de la 002). Cada módulo registra la suya con la tarea
 * que la crea: `1796000000001` (Solicitudes), `1796000000002` (Cotizaciones) y `1796000000003` (Notificaciones). La 004 añade `1796000000004` (Contrataciones), `…005` (Solicitudes), `…006` (Cotizaciones) y `…007` (Notificaciones). La 005 añade `…008` (Contrataciones), `…009` (Solicitudes), `…010` (Notificaciones) y `…011` (Seguimiento).
 */
export const persistenciaOferta003: readonly RegistroPersistencia002[] = [{ migraciones: [Solicitudes1796000000001, Cotizaciones1796000000002, AvisosNegocio1796000000003,
  Contrataciones1796000000004, SolicitudesContratada1796000000005, CotizacionesSeleccion1796000000006, AvisosContratacion1796000000007,
  ContratacionesCierre1796000000008, SolicitudesCompletada1796000000009, AvisosSeguimiento1796000000010, Seguimiento1796000000011, AvisosEntrega1796000000012] }];

/** Aplica las migraciones de la 001, las de la 002 y las de la 003 sobre la base indicada. Devuelve cuántas se aplicaron. */
export async function aplicarMigraciones003(url: string): Promise<number> {
  const db = persistencia003(url, persistenciaOferta002, persistenciaOferta003);
  await db.initialize();
  try { return (await db.runMigrations({ transaction: 'each' })).length; }
  finally { await db.destroy(); }
}
