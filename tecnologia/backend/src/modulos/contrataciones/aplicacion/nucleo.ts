import type { Idempotencia002, ResultadoIdempotente } from '../../../compartido/aplicacion/idempotencia.js';
import { conReintentoDeConcurrencia } from '../../../compartido/aplicacion/reintento-concurrencia.js';
import type { ContextoTransaccion, ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import type { CotizacionParaSeleccion, SeleccionDeCotizaciones } from '../../cotizaciones/api-publica.js';
import type { AvisosNegocioApi } from '../../notificaciones/api-publica.js';
import type { ResumenDeSolicitud, SolicitudesApi, SolicitudesParaContratar } from '../../solicitudes/api-publica.js';
import type { Contratacion } from '../dominio/contratacion.js';
import { recursoNoDisponible } from '../dominio/errores.js';
import type { EjecutorTransaccional, IdentidadDeContratante, IdentidadesDeContratacion, NombresPublicosDePrestadores, TraducirEscrituraDeContratacion } from './puertos/entorno.js';
import type { RepositorioContrataciones } from './puertos/repositorio.js';

export interface ActorContrataciones { readonly token: string; readonly identidad: IdentidadDeContratante }

export interface DependenciasContrataciones {
  readonly repositorio: RepositorioContrataciones;
  readonly solicitudes: SolicitudesApi & SolicitudesParaContratar;
  readonly cotizaciones: SeleccionDeCotizaciones;
  readonly avisos: AvisosNegocioApi;
  readonly idempotencia: Idempotencia002;
  readonly identidades: IdentidadesDeContratacion;
  readonly nombres: NombresPublicosDePrestadores;
  readonly traducirEscritura: TraducirEscrituraDeContratacion;
  readonly ejecutor: EjecutorTransaccional;
  /** Plazo de confirmación en horas (1 a 24). Por omisión, 24. */
  readonly plazoHoras?: number;
  readonly ahora?: () => Date;
}

/** Las tres filas bloqueadas de una contratación, en el orden global: solicitud → cotización → contratación. */
export interface CadenaBloqueada { readonly solicitud: ResumenDeSolicitud; readonly cotizacion: CotizacionParaSeleccion; readonly contratacion: Contratacion }

const exigirPerfil = (identidad: IdentidadDeContratante, perfil: 'cliente' | 'prestador'): void => {
  if (!identidad.perfiles.includes(perfil)) throw new ErrorAplicacion(403, 'SIN_PERMISO', `Se requiere un perfil de ${perfil} habilitado.`);
};

/** Servicios comunes de los casos de uso: reloj, sesión, idempotencia con reintento acotado y la cadena de bloqueos. */
export abstract class NucleoContrataciones {
  constructor(protected readonly d: DependenciasContrataciones) {}
  protected ahora(): Date { return this.d.ahora?.() ?? new Date(); }

  /** Revalida la sesión con una conexión libre del pool, ANTES de abrir la transacción de escritura. */
  protected async revalidar(actor: ActorContrataciones, perfil?: 'cliente' | 'prestador'): Promise<string> {
    const vigente = await this.d.identidades.exigir(actor.token);
    if (perfil) exigirPerfil(vigente, perfil);
    return vigente.cuentaId;
  }

  protected escribir(p: { cuentaId: string; ruta: string; clave: string; ids: Record<string, string>; version?: number; cuerpo: ValorJson },
    trabajo: (tx: ContextoTransaccion) => Promise<ResultadoIdempotente>): Promise<ResultadoIdempotente> {
    return conReintentoDeConcurrencia(() => this.d.idempotencia.ejecutar002({
      actor: p.cuentaId, metodo: 'POST', rutaLogica: p.ruta, clave: p.clave, ids: p.ids, ...(p.version === undefined ? {} : { version: p.version }), cuerpo: p.cuerpo,
      autorizar: async () => p.cuentaId,
    }, tx => this.d.traducirEscritura(() => trabajo(tx))));
  }

  /**
   * Bloquea en el orden único (data-model.md §7): solicitud `FOR UPDATE` → cotización `FOR UPDATE` → contratación `FOR UPDATE`. Parte de la identidad inmutable de la
   * contratación, leída sin bloqueo. Con la cadena bloqueada, el estado leído es el definitivo.
   */
  protected async bloquearCadena(tx: ContextoTransaccion, referencia: Contratacion): Promise<CadenaBloqueada> {
    const solicitud = await this.d.solicitudes.bloquearExclusivo(referencia.solicitudId, tx);
    if (!solicitud) throw recursoNoDisponible();
    const cotizacion = await this.d.cotizaciones.bloquearParaSeleccion(referencia.cotizacionId, 0, tx);
    if (!cotizacion) throw recursoNoDisponible();
    const contratacion = await this.d.repositorio.bloquear(referencia.id, tx);
    if (!contratacion) throw recursoNoDisponible();
    return { solicitud, cotizacion, contratacion };
  }
}
