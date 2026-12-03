import type { Provider, Type } from '@nestjs/common';
import type { Idempotencia002 } from '../compartido/aplicacion/idempotencia.js';
import type { UnidadDeTrabajoPostgres } from '../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { conTraduccionBd } from '../compartido/infraestructura/postgres/traduccion-errores.js';
import { ApiSeleccionDeCotizaciones } from '../modulos/cotizaciones/api-publica.js';
import { RepositorioCotizacionesPostgres } from '../modulos/cotizaciones/infraestructura/persistencia/cotizaciones.js';
import { ContratacionesServicio } from '../modulos/contrataciones/aplicacion/contrataciones.js';
import { traducirCondicionContrataciones } from '../modulos/contrataciones/dominio/errores.js';
import { RepositorioContratacionesPostgres } from '../modulos/contrataciones/infraestructura/persistencia/contrataciones.js';
import { CONTRATACIONES_004, ContratacionesController } from '../modulos/contrataciones/presentacion/contrataciones.controller.js';
import type { ContratacionesApi } from '../modulos/contrataciones/api-publica.js';
import { AvisosNegocioPostgres } from '../modulos/notificaciones/infraestructura/avisos-negocio.js';
import type { LecturasDePrestadores, PrestadoresApi } from '../modulos/prestadores/api-publica.js';
import { ApiSolicitudes } from '../modulos/solicitudes/aplicacion/api-solicitudes.js';
import type { SeleccionPendiente } from '../modulos/solicitudes/aplicacion/puertos/seleccion-pendiente.js';
import { RepositorioSolicitudesPostgres } from '../modulos/solicitudes/infraestructura/persistencia/solicitudes.js';
import type { UsuariosAcceso } from '../modulos/usuarios-acceso/api-publica.js';
import { IDEMPOTENCIA_002, UNIDAD_DE_TRABAJO_002, USUARIOS_ACCESO_002 } from './app.module.js';
import { SELECCION_PENDIENTE_004 } from './seleccion-004.js';
import { PRESTADORES_API_002 } from './servicios-002.js';

export { CONTRATACIONES_004 } from '../modulos/contrataciones/presentacion/contrataciones.controller.js';

/** Las siete operaciones de la 004. Con las 58 de 001, 002 y 003 forman las 65 de la aplicación compuesta. */
export const operacionesContrataciones004 = [
  'elegirCotizacion004', 'confirmarContratacion004', 'rechazarSeleccion004', 'retirarSeleccion004', 'listarContrataciones004', 'obtenerContratacion004', 'historialContratacion004',
] as const;

export interface OpcionesContrataciones004 {
  /** Reloj del sistema para plazos, vencimiento y acciones permitidas. Por omisión, la hora del servidor. */
  readonly ahora?: () => Date;
  /** Plazo de confirmación en horas, entre 1 y 24 (`CONTRATACION_PLAZO_CONFIRMACION_HORAS`). Por omisión, 24. */
  readonly plazoHoras?: number;
}

const REPOSITORIO_CONTRATACIONES_004 = Symbol('Repositorio de contrataciones de 004');
const SOLICITUDES_API_004 = Symbol('API pública de Solicitudes para Contrataciones');
const SELECCION_COTIZACIONES_004 = Symbol('API pública de selección de Cotizaciones');
const AVISOS_NEGOCIO_004 = Symbol('Avisos de negocio para Contrataciones');

/**
 * Registro explícito de las siete operaciones de la 004. Contrataciones consume Solicitudes y Cotizaciones solo por sus `api-publica` y los demás módulos por
 * puertos que se conectan aquí. También publica el adaptador del puerto `SeleccionPendiente` de Solicitudes sobre `ContratacionesApi`.
 */
export function registroContrataciones004(opciones: OpcionesContrataciones004 = {}): {
  readonly controladores: readonly Type[]; readonly proveedores: readonly Provider[]; readonly operaciones: readonly string[];
} {
  const ahora = opciones.ahora;
  const proveedores: Provider[] = [
    { provide: REPOSITORIO_CONTRATACIONES_004, inject: [UNIDAD_DE_TRABAJO_002], useFactory: (uow: UnidadDeTrabajoPostgres) => new RepositorioContratacionesPostgres(uow) },
    { provide: SOLICITUDES_API_004, inject: [UNIDAD_DE_TRABAJO_002], useFactory: (uow: UnidadDeTrabajoPostgres) => new ApiSolicitudes(new RepositorioSolicitudesPostgres(uow), ahora) },
    { provide: SELECCION_COTIZACIONES_004, inject: [UNIDAD_DE_TRABAJO_002, SOLICITUDES_API_004],
      useFactory: (uow: UnidadDeTrabajoPostgres, solicitudes: ApiSolicitudes) => new ApiSeleccionDeCotizaciones(new RepositorioCotizacionesPostgres(uow), solicitudes, ahora) },
    { provide: AVISOS_NEGOCIO_004, inject: [UNIDAD_DE_TRABAJO_002], useFactory: (uow: UnidadDeTrabajoPostgres) => new AvisosNegocioPostgres(uow) },
    { provide: CONTRATACIONES_004,
      inject: [REPOSITORIO_CONTRATACIONES_004, SOLICITUDES_API_004, SELECCION_COTIZACIONES_004, AVISOS_NEGOCIO_004, IDEMPOTENCIA_002, USUARIOS_ACCESO_002, PRESTADORES_API_002, UNIDAD_DE_TRABAJO_002],
      useFactory: (repositorio: RepositorioContratacionesPostgres, solicitudes: ApiSolicitudes, cotizaciones: ApiSeleccionDeCotizaciones, avisos: AvisosNegocioPostgres,
        idempotencia: Idempotencia002, usuarios: UsuariosAcceso, prestadores: PrestadoresApi & LecturasDePrestadores, uow: UnidadDeTrabajoPostgres) =>
        new ContratacionesServicio({
          repositorio, solicitudes, cotizaciones, avisos, idempotencia, identidades: usuarios, ejecutor: uow,
          // Lectura interna de nombres públicos: solo la piden los casos de uso que ya verificaron que quien pregunta es participante de la contratación.
          nombres: { nombresPublicos: (ids, tx) => prestadores.nombresPublicos(ids, tx) },
          traducirEscritura: trabajo => conTraduccionBd(traducirCondicionContrataciones, trabajo),
          ...(ahora ? { ahora } : {}), ...(opciones.plazoHoras === undefined ? {} : { plazoHoras: opciones.plazoHoras }),
        }) },
    // Adaptador del puerto de Solicitudes sobre la API pública de Contrataciones: Solicitudes no importa Contrataciones ni Cotizaciones.
    { provide: SELECCION_PENDIENTE_004, inject: [CONTRATACIONES_004],
      useFactory: (servicio: ContratacionesServicio): SeleccionPendiente => {
        const api: ContratacionesApi = { retirarSeleccionDeSolicitud: (solicitudId, causa, clienteCuentaId, tx) => servicio.retirarDeSolicitud(solicitudId, causa, clienteCuentaId, tx) };
        return { retirarDeSolicitud: (solicitudId, causa, clienteCuentaId, tx) => api.retirarSeleccionDeSolicitud(solicitudId, causa, clienteCuentaId, tx) };
      } },
  ];
  return { controladores: [ContratacionesController], proveedores, operaciones: operacionesContrataciones004 };
}
