import type { ResultadoIdempotente } from '../../../compartido/aplicacion/idempotencia.js';
import type { ContextoTransaccion, ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import { exigirDentroDePlazo, transicionar, type Contratacion } from '../dominio/contratacion.js';
import { conflictoConcurrente, datosInvalidos, recursoNoDisponible, versionDesactualizada } from '../dominio/errores.js';
import type { CausaDeCancelacion } from '../dominio/estados.js';
import { avisosDe } from './avisos.js';
import { NucleoContrataciones, type ActorContrataciones } from './nucleo.js';
import type { TerminosGuardados } from './puertos/repositorio.js';
import { vistaDeContratacion } from './vistas.js';

/**
 * Retiro de una selección pendiente (HU12, FR-412 y FR-413). No es la cancelación de una contratación confirmada (011): la contratación queda `CANCELADA` con una de las
 * causas `SELECCION_RETIRADA`, `SOLICITUD_EDITADA` o `SOLICITUD_CERRADA`, libera la cotización y avisa al prestador, todo en la misma transacción.
 */
export class Retirar extends NucleoContrataciones {
  /** `POST /contrataciones/{id}/retiro`: solo el cliente dueño, sobre una selección pendiente y dentro de su plazo. */
  async ejecutar(actor: ActorContrataciones, clave: string, idEntrada: string, cuerpo: { readonly version: number }): Promise<ResultadoIdempotente> {
    const contratacionId = uuidEnMinusculas(idEntrada);
    const cuentaId = await this.revalidar(actor, 'cliente');
    if (!Number.isSafeInteger(cuerpo.version) || cuerpo.version < 1) throw datosInvalidos('version', 'Indique un entero mayor que cero.');
    return this.escribir({ cuentaId, ruta: '/contrataciones/{contratacionId}/retiro', clave, ids: { contratacionId }, version: cuerpo.version, cuerpo: cuerpo as unknown as ValorJson }, async tx => {
      const referencia = await this.d.repositorio.referencia(contratacionId, tx);
      if (!referencia || referencia.clienteCuentaId !== cuentaId) throw recursoNoDisponible();
      const { contratacion: actual } = await this.bloquearCadena(tx, referencia);
      exigirDentroDePlazo(actual, this.ahora());
      if (cuerpo.version !== actual.version) throw versionDesactualizada();
      const ahora = this.ahora();
      const retirada = await this.cancelar(tx, actual, 'SELECCION_RETIRADA', cuentaId, ahora);
      const terminos = await this.d.repositorio.terminos(retirada.id, tx) as TerminosGuardados;
      const nombre = (await this.d.nombres.nombresPublicos([retirada.prestadorId], tx)).get(retirada.prestadorId);
      return { http: 200, cuerpo: vistaDeContratacion(retirada, 'CLIENTE', terminos.precioCentimos, ahora, nombre) };
    });
  }

  /**
   * Retiro automático por una edición con cambio relevante o por el cierre de la solicitud. Lo invoca Solicitudes (mediante su puerto) DENTRO de su transacción,
   * con la solicitud ya bloqueada `FOR UPDATE`. El actor es el cliente. Devuelve `false` si no había selección pendiente.
   */
  async retirarDeSolicitud(solicitudId: string, causa: Exclude<CausaDeCancelacion, 'SELECCION_RETIRADA'>, clienteCuentaId: string, tx: ContextoTransaccion): Promise<boolean> {
    const pendiente = await this.d.repositorio.pendienteDeSolicitud(solicitudId, tx);
    if (!pendiente) return false;
    // La solicitud ya está bloqueada por quien llama: faltan la cotización y la contratación, en ese orden.
    const cotizacion = await this.d.cotizaciones.bloquearParaSeleccion(pendiente.cotizacionId, 0, tx);
    if (!cotizacion) throw recursoNoDisponible();
    const actual = await this.d.repositorio.bloquear(pendiente.id, tx);
    if (!actual || actual.estado !== 'EN_CONFIRMACION') return false;
    await this.cancelar(tx, actual, causa, clienteCuentaId, this.ahora());
    return true;
  }

  private async cancelar(tx: ContextoTransaccion, actual: Contratacion, causa: CausaDeCancelacion, clienteCuentaId: string, ahora: Date): Promise<Contratacion> {
    const cancelada = transicionar(actual, 'CANCELADA', ahora, causa);
    const ok = await this.d.repositorio.guardarTransicion(tx, cancelada, actual.version, {
      contratacionId: actual.id, desde: 'EN_CONFIRMACION', hacia: 'CANCELADA', causa, actorRol: 'CLIENTE', actorCuentaId: clienteCuentaId,
    });
    if (!ok) throw conflictoConcurrente();
    await this.d.cotizaciones.liberarSeleccion(actual.cotizacionId, tx);
    await this.d.avisos.registrar(avisosDe('RETIRADA', cancelada), tx);
    return cancelada;
  }
}
