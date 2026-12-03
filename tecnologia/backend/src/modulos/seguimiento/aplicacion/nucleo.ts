import type { Idempotencia002, ResultadoIdempotente } from '../../../compartido/aplicacion/idempotencia.js';
import { conReintentoDeConcurrencia } from '../../../compartido/aplicacion/reintento-concurrencia.js';
import type { ContextoTransaccion, ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import type { ContratacionesParaSeguimiento, ResumenDeContratacion } from '../../contrataciones/api-publica.js';
import type { AvisosNegocioApi } from '../../notificaciones/api-publica.js';
import type { SolicitudesParaContratar } from '../../solicitudes/api-publica.js';
import type { RolSeguimiento } from '../dominio/acciones.js';
import { datosInvalidos, recursoNoDisponible, sinPermiso } from '../dominio/errores.js';
import type { IdentidadDeSeguimiento, IdentidadesDeSeguimiento, TraducirEscrituraDeSeguimiento } from './puertos/entorno.js';
import type { RepositorioObservaciones } from './puertos/repositorio.js';

export interface ActorSeguimiento { readonly token: string; readonly identidad: IdentidadDeSeguimiento }

export interface DependenciasSeguimiento {
  readonly repositorio: RepositorioObservaciones;
  readonly contrataciones: ContratacionesParaSeguimiento;
  readonly solicitudes: SolicitudesParaContratar;
  readonly avisos: AvisosNegocioApi;
  readonly idempotencia: Idempotencia002;
  readonly identidades: IdentidadesDeSeguimiento;
  readonly traducirEscritura: TraducirEscrituraDeSeguimiento;
  /** Máximo de observaciones `ABIERTA` simultáneas por contratación. Por omisión, 10. */
  readonly limiteDeAbiertas?: number;
  readonly ahora?: () => Date;
}

/** Papel de la cuenta en la contratación. Una cuenta no puede ser las dos partes: la base de datos lo impide. */
export const rolDe = (c: Pick<ResumenDeContratacion, 'clienteCuentaId' | 'prestadorCuentaId'>, cuentaId: string): RolSeguimiento | null =>
  c.clienteCuentaId === cuentaId ? 'CLIENTE' : c.prestadorCuentaId === cuentaId ? 'PRESTADOR' : null;

export const versionValida = (valor: unknown): number => {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor < 1 || valor > 2147483647) throw datosInvalidos('version', 'Indique un entero mayor que cero.');
  return valor;
};

/** Servicios comunes de los casos de uso: reloj, sesión, idempotencia con reintento acotado y la comprobación de participación. */
export abstract class NucleoSeguimiento {
  constructor(protected readonly d: DependenciasSeguimiento) {}
  protected ahora(): Date { return this.d.ahora?.() ?? new Date(); }
  protected get limiteDeAbiertas(): number { return this.d.limiteDeAbiertas ?? 10; }

  /** Revalida la sesión con una conexión libre del pool, ANTES de abrir la transacción de escritura. */
  protected async revalidar(actor: ActorSeguimiento): Promise<string> {
    return (await this.d.identidades.exigir(actor.token)).cuentaId;
  }

  protected escribir(p: { cuentaId: string; ruta: string; clave: string; ids: Record<string, string>; version?: number; cuerpo: ValorJson },
    trabajo: (tx: ContextoTransaccion) => Promise<ResultadoIdempotente>): Promise<ResultadoIdempotente> {
    return conReintentoDeConcurrencia(() => this.d.idempotencia.ejecutar002({
      actor: p.cuentaId, metodo: 'POST', rutaLogica: p.ruta, clave: p.clave, ids: p.ids, ...(p.version === undefined ? {} : { version: p.version }), cuerpo: p.cuerpo,
      autorizar: async () => p.cuentaId,
    }, tx => this.d.traducirEscritura(() => trabajo(tx))));
  }

  /**
   * Un ajeno o una contratación inexistente responden 404 sin distinguirse; un participante con el papel equivocado, 403. Se lee sin bloqueo: las cuentas de la
   * contratación no cambian nunca, y el estado definitivo se lee después, bajo el bloqueo del orden global.
   */
  protected async exigirParticipante(contratacionId: string, cuentaId: string, rolRequerido: RolSeguimiento | null, tx?: ContextoTransaccion): Promise<ResumenDeContratacion> {
    const c = await this.d.contrataciones.referencia(uuidEnMinusculas(contratacionId), tx);
    const rol = c ? rolDe(c, cuentaId) : null;
    if (!c || !rol) throw recursoNoDisponible();
    if (rolRequerido && rol !== rolRequerido) throw sinPermiso();
    return c;
  }
}
