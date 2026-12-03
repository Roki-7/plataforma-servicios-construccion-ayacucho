import type { Provider, Type } from '@nestjs/common';
import type { Idempotencia002 } from '../compartido/aplicacion/idempotencia.js';
import type { UnidadDeTrabajoPostgres } from '../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { conTraduccionBd } from '../compartido/infraestructura/postgres/traduccion-errores.js';
import { ApiContrataciones } from '../modulos/contrataciones/aplicacion/api-contrataciones.js';
import { RepositorioContratacionesPostgres } from '../modulos/contrataciones/infraestructura/persistencia/contrataciones.js';
import { AvisosNegocioPostgres } from '../modulos/notificaciones/infraestructura/avisos-negocio.js';
import { ApiSeguimiento } from '../modulos/seguimiento/aplicacion/api-seguimiento.js';
import { SeguimientoServicio } from '../modulos/seguimiento/aplicacion/seguimiento.js';
import { traducirCondicionSeguimiento } from '../modulos/seguimiento/dominio/errores.js';
import { RepositorioObservacionesPostgres } from '../modulos/seguimiento/infraestructura/persistencia/observaciones.js';
import { SEGUIMIENTO_005, SeguimientoController } from '../modulos/seguimiento/presentacion/seguimiento.controller.js';
import type { SeguimientoApi } from '../modulos/seguimiento/api-publica.js';
import { ApiSolicitudes } from '../modulos/solicitudes/aplicacion/api-solicitudes.js';
import { RepositorioSolicitudesPostgres } from '../modulos/solicitudes/infraestructura/persistencia/solicitudes.js';
import type { UsuariosAcceso } from '../modulos/usuarios-acceso/api-publica.js';
import { IDEMPOTENCIA_002, UNIDAD_DE_TRABAJO_002, USUARIOS_ACCESO_002 } from './app.module.js';

export { SEGUIMIENTO_005 } from '../modulos/seguimiento/presentacion/seguimiento.controller.js';
/** Proveedor de la API pública de solo lectura de Seguimiento, para 011 y 012. */
export const SEGUIMIENTO_API_005 = Symbol('API pública de Seguimiento');

/** Las seis operaciones de la 005. Con las 65 de 001 a 004 forman las 71 de la aplicación compuesta. */
export const operacionesSeguimiento005 = [
  'solicitarCierre005', 'registrarObservacion005', 'consultarSeguimiento005', 'atenderObservacion005', 'resolverObservacion005', 'darConformidad005',
] as const;

export interface OpcionesSeguimiento005 {
  /** Reloj del sistema. Por omisión, la hora del servidor. */
  readonly ahora?: () => Date;
  /** Máximo de observaciones `ABIERTA` simultáneas por contratación (`SEGUIMIENTO_LIMITE_ABIERTAS`). Por omisión, 10. */
  readonly limiteDeAbiertas?: number;
}

/** Lee `SEGUIMIENTO_LIMITE_ABIERTAS` (entero entre 1 y 100). Por omisión, 10. Un valor no válido es un error de configuración, no se ignora. */
export function leerLimiteDeAbiertas005(entorno: NodeJS.ProcessEnv = process.env): number {
  const bruto = entorno['SEGUIMIENTO_LIMITE_ABIERTAS'];
  if (bruto === undefined || bruto === '') return 10;
  const valor = Number(bruto);
  if (!/^d+$/.test(bruto) || valor < 1 || valor > 100) throw new Error('SEGUIMIENTO_LIMITE_ABIERTAS debe ser un entero entre 1 y 100.');
  return valor;
}

const REPOSITORIO_OBSERVACIONES_005 = Symbol('Repositorio de observaciones de 005');
const CONTRATACIONES_API_005 = Symbol('API pública de Contrataciones para Seguimiento');
const SOLICITUDES_API_005 = Symbol('API pública de Solicitudes para Seguimiento');
const AVISOS_NEGOCIO_005 = Symbol('Avisos de negocio para Seguimiento');

/**
 * Registro explícito de las seis operaciones de la 005. Seguimiento consume Contrataciones, Solicitudes y Notificaciones solo por sus API públicas (FR-516): nunca
 * lee ni escribe sus tablas. No hay procesos periódicos ni infraestructura nueva (FR-521).
 */
export function registroSeguimiento005(opciones: OpcionesSeguimiento005 = {}): {
  readonly controladores: readonly Type[]; readonly proveedores: readonly Provider[]; readonly operaciones: readonly string[];
} {
  const ahora = opciones.ahora;
  const proveedores: Provider[] = [
    { provide: REPOSITORIO_OBSERVACIONES_005, inject: [UNIDAD_DE_TRABAJO_002], useFactory: (uow: UnidadDeTrabajoPostgres) => new RepositorioObservacionesPostgres(uow) },
    { provide: CONTRATACIONES_API_005, inject: [UNIDAD_DE_TRABAJO_002], useFactory: (uow: UnidadDeTrabajoPostgres) => new ApiContrataciones(new RepositorioContratacionesPostgres(uow), ahora) },
    { provide: SOLICITUDES_API_005, inject: [UNIDAD_DE_TRABAJO_002], useFactory: (uow: UnidadDeTrabajoPostgres) => new ApiSolicitudes(new RepositorioSolicitudesPostgres(uow), ahora) },
    { provide: AVISOS_NEGOCIO_005, inject: [UNIDAD_DE_TRABAJO_002], useFactory: (uow: UnidadDeTrabajoPostgres) => new AvisosNegocioPostgres(uow) },
    { provide: SEGUIMIENTO_005,
      inject: [REPOSITORIO_OBSERVACIONES_005, CONTRATACIONES_API_005, SOLICITUDES_API_005, AVISOS_NEGOCIO_005, IDEMPOTENCIA_002, USUARIOS_ACCESO_002],
      useFactory: (repositorio: RepositorioObservacionesPostgres, contrataciones: ApiContrataciones, solicitudes: ApiSolicitudes, avisos: AvisosNegocioPostgres, idempotencia: Idempotencia002, usuarios: UsuariosAcceso) =>
        new SeguimientoServicio({
          repositorio, contrataciones, solicitudes, avisos, idempotencia, identidades: usuarios, traducirEscritura: trabajo => conTraduccionBd(traducirCondicionSeguimiento, trabajo),
          ...(ahora ? { ahora } : {}), ...(opciones.limiteDeAbiertas === undefined ? {} : { limiteDeAbiertas: opciones.limiteDeAbiertas }),
        }) },
    { provide: SEGUIMIENTO_API_005, inject: [REPOSITORIO_OBSERVACIONES_005, CONTRATACIONES_API_005],
      useFactory: (repositorio: RepositorioObservacionesPostgres, contrataciones: ApiContrataciones): SeguimientoApi => new ApiSeguimiento(repositorio, contrataciones) },
  ];
  return { controladores: [SeguimientoController], proveedores, operaciones: operacionesSeguimiento005 };
}
