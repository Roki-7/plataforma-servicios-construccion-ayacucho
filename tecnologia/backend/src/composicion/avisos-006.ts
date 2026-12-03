import type { Provider, Type } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { Idempotencia002 } from '../compartido/aplicacion/idempotencia.js';
import type { UnidadDeTrabajoPostgres } from '../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { conTraduccionBd } from '../compartido/infraestructura/postgres/traduccion-errores.js';
import { ErrorAplicacion } from '../compartido/dominio/errores.js';
import { PlazosContratacionesPostgres } from '../modulos/contrataciones/infraestructura/persistencia/plazos.js';
import type { DirectorioDeCorreos, PlazosDeRespuesta } from '../modulos/notificaciones/api-publica.js';
import { AvisosServicio } from '../modulos/notificaciones/aplicacion/avisos-servicio.js';
import type { TransporteCorreo } from '../modulos/notificaciones/aplicacion/puertos/correo-seguridad.js';
import { RepositorioAvisosPostgres } from '../modulos/notificaciones/infraestructura/repositorio-avisos.js';
import { WorkerAvisosNegocio } from '../modulos/notificaciones/infraestructura/worker-avisos-negocio.js';
import { AVISOS_006, AvisosController } from '../modulos/notificaciones/presentacion/avisos.controller.js';
import { ApiDirectorioDeCuentas, type UsuariosAcceso } from '../modulos/usuarios-acceso/api-publica.js';
import { CorreosPostgres } from '../modulos/usuarios-acceso/infraestructura/persistencia/correos.js';
import { IDEMPOTENCIA_002, UNIDAD_DE_TRABAJO_002, USUARIOS_ACCESO_002 } from './app.module.js';

export { AVISOS_006 } from '../modulos/notificaciones/presentacion/avisos.controller.js';

/** Las tres operaciones de la 006. Con las 71 de 001 a 005 forman las 74 de la aplicación compuesta. */
export const operacionesAvisos006 = ['listarAvisos006', 'resumirAvisos006', 'marcarAvisoLeido006'] as const;

export interface OpcionesAvisos006 {
  /** Reloj del sistema (el mismo de 004 y 005). Por omisión, la hora del servidor. */
  readonly ahora?: () => Date;
  /** Reloj en milisegundos del proceso de envío. Solo pruebas. */
  readonly ahoraMs?: () => number;
  /** Intervalo del proceso de envío. Por omisión, 1 s. */
  readonly intervaloMs?: number;
}

/** Adaptadores de los dos puertos de Notificaciones. Se arman en la composición para no crear ciclos entre módulos. */
export function puertosDeAvisos006(db: DataSource, ahora?: () => Date): { readonly directorio: DirectorioDeCorreos; readonly plazos: PlazosDeRespuesta } {
  const cuentas = new ApiDirectorioDeCuentas(new CorreosPostgres(db)); const contrataciones = new PlazosContratacionesPostgres(db, ahora);
  return { directorio: { correoDe: id => cuentas.correoDeCuenta(id) }, plazos: { abiertosPara: (c, ids, limite) => contrataciones.plazosAbiertosParaPrestador(c, ids, limite) } };
}

const traducirAvisos = (condicion: { sqlstate?: string }) => condicion.sqlstate === '55P03' ? new ErrorAplicacion(409, 'CONFLICTO_CONCURRENTE', 'Hubo un conflicto con otra operación simultánea. Intente de nuevo.') : undefined;

export function registroAvisos006(opciones: OpcionesAvisos006 = {}, urlPublica = ''): {
  readonly controladores: readonly Type[]; readonly proveedores: readonly Provider[]; readonly operaciones: readonly string[];
  /** Crea el proceso de envío; lo arranca y detiene la aplicación junto con el de la 001 (y no lo arranca con `worker: false`). */
  readonly crearProceso: (c: { db: DataSource; transporte: TransporteCorreo }) => { iniciar(): void; detener(): Promise<void>; readonly worker: WorkerAvisosNegocio };
} {
  const ahora = opciones.ahora;
  const proveedores: Provider[] = [
    { provide: AVISOS_006, inject: [UNIDAD_DE_TRABAJO_002, IDEMPOTENCIA_002, USUARIOS_ACCESO_002],
      useFactory: (uow: UnidadDeTrabajoPostgres, idempotencia: Idempotencia002, usuarios: UsuariosAcceso) =>
        new AvisosServicio({ repositorio: new RepositorioAvisosPostgres(uow), plazos: puertosDeAvisos006(uow.db, ahora).plazos, idempotencia, identidades: usuarios,
          traducirEscritura: trabajo => conTraduccionBd(c => traducirAvisos(c), trabajo), ...(ahora ? { ahora } : {}) }) },
  ];
  return { controladores: [AvisosController], proveedores, operaciones: operacionesAvisos006,
    crearProceso: ({ db, transporte }) => {
      const { directorio, plazos } = puertosDeAvisos006(db, ahora);
      const worker = new WorkerAvisosNegocio(db, transporte, directorio, plazos, { urlPublica, ...(opciones.ahoraMs ? { ahora: opciones.ahoraMs } : {}), ...(opciones.intervaloMs ? { intervaloMs: opciones.intervaloMs } : {}) });
      return { iniciar: () => worker.iniciar(), detener: () => worker.detener(), worker };
    } };
}
