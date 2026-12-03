import type { ResultadoIdempotente } from '../../../compartido/aplicacion/idempotencia.js';
import type { ContextoTransaccion, ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import { exigirDentroDePlazo, transicionar, type Contratacion } from '../dominio/contratacion.js';
import { conflictoConcurrente, datosInvalidos, recursoNoDisponible, versionDesactualizada } from '../dominio/errores.js';
import { avisosDe } from './avisos.js';
import { NucleoContrataciones, type ActorContrataciones, type CadenaBloqueada } from './nucleo.js';
import type { TerminosGuardados } from './puertos/repositorio.js';
import { vistaDeContratacion } from './vistas.js';

export interface RespuestaDeContratacion { readonly version: number }

/**
 * `POST /contrataciones/{id}/confirmacion` y `/rechazo` (HU13, FR-407 a FR-410). Solo el prestador autor responde, hasta la fecha límite. Confirmar produce, en una sola
 * transacción: contratación `CONFIRMADA`, su cotización `SELECCIONADA`, las demás cotizaciones no retiradas `NO_SELECCIONADA` y la solicitud `CONTRATADA`.
 * Rechazar deja la contratación `RECHAZADA` y libera la cotización, que vuelve a estar disponible solo si sigue vigente y elegible (S-1).
 */
export class Responder extends NucleoContrataciones {
  confirmar(actor: ActorContrataciones, clave: string, contratacionId: string, cuerpo: RespuestaDeContratacion): Promise<ResultadoIdempotente> {
    return this.responder(actor, clave, contratacionId, cuerpo, 'confirmacion', async (tx, cadena, ahora) => {
      const confirmada = transicionar(cadena.contratacion, 'CONFIRMADA', ahora);
      await this.guardar(tx, confirmada, cadena.contratacion.version, 'PRESTADOR');
      await this.d.cotizaciones.marcarSeleccionada(confirmada.cotizacionId, tx);
      const demas = await this.d.cotizaciones.marcarNoSeleccionadas(confirmada.solicitudId, confirmada.cotizacionId, tx);
      await this.d.solicitudes.registrarContratacion(confirmada.solicitudId, confirmada.prestadorCuentaId, tx);
      await this.d.avisos.registrar(avisosDe('CONFIRMADA', confirmada, demas), tx);
      return confirmada;
    });
  }

  rechazar(actor: ActorContrataciones, clave: string, contratacionId: string, cuerpo: RespuestaDeContratacion): Promise<ResultadoIdempotente> {
    return this.responder(actor, clave, contratacionId, cuerpo, 'rechazo', async (tx, cadena, ahora) => {
      const rechazada = transicionar(cadena.contratacion, 'RECHAZADA', ahora);
      await this.guardar(tx, rechazada, cadena.contratacion.version, 'PRESTADOR');
      await this.d.cotizaciones.liberarSeleccion(rechazada.cotizacionId, tx);
      await this.d.avisos.registrar(avisosDe('RECHAZADA', rechazada), tx);
      return rechazada;
    });
  }

  private async guardar(tx: ContextoTransaccion, despues: Contratacion, versionAnterior: number, actorRol: 'PRESTADOR'): Promise<void> {
    const ok = await this.d.repositorio.guardarTransicion(tx, despues, versionAnterior, {
      contratacionId: despues.id, desde: 'EN_CONFIRMACION', hacia: despues.estado, causa: despues.causa, actorRol, actorCuentaId: despues.prestadorCuentaId,
    });
    if (!ok) throw conflictoConcurrente();
  }

  private async responder(actor: ActorContrataciones, clave: string, idEntrada: string, cuerpo: RespuestaDeContratacion, ruta: 'confirmacion' | 'rechazo',
    aplicar: (tx: ContextoTransaccion, cadena: CadenaBloqueada, ahora: Date) => Promise<Contratacion>): Promise<ResultadoIdempotente> {
    const contratacionId = uuidEnMinusculas(idEntrada);
    const cuentaId = await this.revalidar(actor, 'prestador');
    if (!Number.isSafeInteger(cuerpo.version) || cuerpo.version < 1) throw datosInvalidos('version', 'Indique un entero mayor que cero.');
    return this.escribir({ cuentaId, ruta: `/contrataciones/{contratacionId}/${ruta}`, clave, ids: { contratacionId }, version: cuerpo.version, cuerpo: cuerpo as unknown as ValorJson }, async tx => {
      // Solo el prestador autor: cualquier otra cuenta, o una contratación inexistente, responde como recurso inexistente.
      const referencia = await this.d.repositorio.referencia(contratacionId, tx);
      if (!referencia || referencia.prestadorCuentaId !== cuentaId) throw recursoNoDisponible();
      const cadena = await this.bloquearCadena(tx, referencia);
      const actual = cadena.contratacion;
      // Con todo bloqueado, el estado leído es el definitivo: resuelta → SELECCION_NO_PENDIENTE; pasada la fecha límite → SELECCION_VENCIDA, sin cambios.
      exigirDentroDePlazo(actual, this.ahora());
      if (cuerpo.version !== actual.version) throw versionDesactualizada();
      const ahora = this.ahora();
      const despues = await aplicar(tx, cadena, ahora);
      const terminos = await this.d.repositorio.terminos(despues.id, tx) as TerminosGuardados;
      const nombre = (await this.d.nombres.nombresPublicos([despues.prestadorId], tx)).get(despues.prestadorId);
      return { http: 200, cuerpo: vistaDeContratacion(despues, 'PRESTADOR', terminos.precioCentimos, ahora, nombre) };
    });
  }
}
