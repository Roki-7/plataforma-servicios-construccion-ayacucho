import type { ContextoTransaccion } from '../../../compartido/aplicacion/transaccion.js';
import type { CierreSolicitado, ContratacionesParaSeguimiento, ResumenDeContratacion } from '../api-publica.js';
import { finalizar, solicitarCierre, type Contratacion } from '../dominio/contratacion.js';
import { conflictoConcurrente, recursoNoDisponible, sinPermiso, versionDesactualizada } from '../dominio/errores.js';
import type { RepositorioContrataciones } from './puertos/repositorio.js';

const resumen = (c: Contratacion): ResumenDeContratacion => ({
  id: c.id, solicitudId: c.solicitudId, clienteCuentaId: c.clienteCuentaId, prestadorCuentaId: c.prestadorCuentaId, estado: c.estado, version: c.version, actualizadaEn: c.actualizadaEn,
});

/**
 * Implementación de `ContratacionesParaSeguimiento` (005). Es el único código que cambia el estado de una contratación a `CIERRE_SOLICITADO` y a `FINALIZADA`: Seguimiento
 * coordina el flujo, pero no escribe el estado (FR-516). El estado se comprueba antes que la versión, como en la 004, y el `UPDATE` exige la versión anterior.
 */
export class ApiContrataciones implements ContratacionesParaSeguimiento {
  constructor(private readonly repositorio: RepositorioContrataciones, private readonly ahora: () => Date = () => new Date()) {}

  async referencia(contratacionId: string, tx?: ContextoTransaccion): Promise<ResumenDeContratacion | null> {
    const c = await this.repositorio.referencia(contratacionId, tx);
    return c ? resumen(c) : null;
  }

  async bloquear(contratacionId: string, tx: ContextoTransaccion): Promise<ResumenDeContratacion | null> {
    const c = await this.repositorio.bloquear(contratacionId, tx);
    return c ? resumen(c) : null;
  }

  async solicitarCierre(contratacionId: string, actorCuentaId: string, versionEsperada: number, tx: ContextoTransaccion): Promise<ResumenDeContratacion> {
    const actual = await this.repositorio.bloquear(contratacionId, tx);
    if (!actual) throw recursoNoDisponible();
    if (actual.prestadorCuentaId !== actorCuentaId) throw sinPermiso();
    const despues = solicitarCierre(actual, this.ahora());
    if (versionEsperada !== actual.version) throw versionDesactualizada();
    return resumen(await this.guardar(tx, actual, despues, 'PRESTADOR', actorCuentaId));
  }

  async finalizar(contratacionId: string, actorCuentaId: string, versionEsperada: number, tx: ContextoTransaccion): Promise<ResumenDeContratacion> {
    // El llamador ya la bloqueó en el orden global; la lectura repetida no cuesta una conexión y confirma el estado definitivo.
    const actual = await this.repositorio.bloquear(contratacionId, tx);
    if (!actual) throw recursoNoDisponible();
    if (actual.clienteCuentaId !== actorCuentaId) throw sinPermiso();
    const despues = finalizar(actual, this.ahora());
    if (versionEsperada !== actual.version) throw versionDesactualizada();
    return resumen(await this.guardar(tx, actual, despues, 'CLIENTE', actorCuentaId));
  }

  fechaDeTransicion(contratacionId: string, hacia: 'CIERRE_SOLICITADO' | 'FINALIZADA', tx?: ContextoTransaccion): Promise<Date | null> {
    return this.repositorio.fechaDeTransicion(contratacionId, hacia, tx);
  }

  cierresSolicitados(limite: number, tx?: ContextoTransaccion): Promise<readonly CierreSolicitado[]> {
    return this.repositorio.cierresSolicitados(limite, tx);
  }

  private async guardar(tx: ContextoTransaccion, antes: Contratacion, despues: Contratacion, actorRol: 'PRESTADOR' | 'CLIENTE', actorCuentaId: string): Promise<Contratacion> {
    const ok = await this.repositorio.guardarTransicion(tx, despues, antes.version, { contratacionId: despues.id, desde: antes.estado, hacia: despues.estado, causa: null, actorRol, actorCuentaId });
    if (!ok) throw conflictoConcurrente();
    return despues;
  }
}
