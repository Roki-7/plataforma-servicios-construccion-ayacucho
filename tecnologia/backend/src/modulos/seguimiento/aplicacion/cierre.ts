import type { ResultadoIdempotente } from '../../../compartido/aplicacion/idempotencia.js';
import type { ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import { avisoDeCierreSolicitado, avisoDeFinalizacion } from './avisos.js';
import { recursoNoDisponible, observacionesAbiertas, estadoIncompatible, versionDesactualizada } from '../dominio/errores.js';
import { NucleoSeguimiento, versionValida, type ActorSeguimiento } from './nucleo.js';
import { vistaDeEstado } from './vistas.js';

export interface VersionDeContratacion { readonly version: number }

/**
 * `POST /contrataciones/{id}/cierre` y `/conformidad` (HU18, FR-501 a FR-503, FR-509, FR-510).
 *  - Solicitar el cierre: solo el prestador autor de una contratación `CONFIRMADA`; pasa a `CIERRE_SOLICITADO` y el cliente recibe un aviso registrado.
 *  - Conformidad: solo el cliente, con la contratación `CIERRE_SOLICITADO` y sin observaciones `ABIERTA`. En UNA transacción: las observaciones `ATENDIDA` pasan a `RESUELTA` con
 *    resolución `CONFORMIDAD`, la contratación a `FINALIZADA`, la solicitud a `COMPLETADA` y el prestador recibe un aviso. Cualquier fallo revierte todo.
 * Orden global de bloqueos: solicitud → contratación → observaciones por número.
 */
export class Cierre extends NucleoSeguimiento {
  solicitar(actor: ActorSeguimiento, clave: string, idEntrada: string, cuerpo: VersionDeContratacion): Promise<ResultadoIdempotente> {
    return this.operar(actor, clave, idEntrada, cuerpo, 'cierre', async (tx, contratacionId, cuentaId, version) => {
      await this.exigirParticipante(contratacionId, cuentaId, 'PRESTADOR', tx);
      const despues = await this.d.contrataciones.solicitarCierre(contratacionId, cuentaId, version, tx);
      await this.d.avisos.registrar([avisoDeCierreSolicitado(despues)], tx);
      return { http: 200, cuerpo: vistaDeEstado(despues) };
    });
  }

  darConformidad(actor: ActorSeguimiento, clave: string, idEntrada: string, cuerpo: VersionDeContratacion): Promise<ResultadoIdempotente> {
    return this.operar(actor, clave, idEntrada, cuerpo, 'conformidad', async (tx, contratacionId, cuentaId, version) => {
      const referencia = await this.exigirParticipante(contratacionId, cuentaId, 'CLIENTE', tx);
      // 1. Solicitud, 2. contratación, 3. observaciones: el orden global. Con todo bloqueado, el estado leído es el definitivo.
      const solicitud = await this.d.solicitudes.bloquearExclusivo(referencia.solicitudId, tx);
      if (!solicitud) throw recursoNoDisponible();
      const actual = await this.d.contrataciones.bloquear(contratacionId, tx);
      if (!actual) throw recursoNoDisponible();
      if (actual.estado !== 'CIERRE_SOLICITADO') throw estadoIncompatible();
      if (actual.version !== version) throw versionDesactualizada();
      const pendientes = await this.d.repositorio.bloquearPendientes(contratacionId, tx);
      if (pendientes.some(o => o.estado === 'ABIERTA')) throw observacionesAbiertas();
      const ahora = this.ahora();
      await this.d.repositorio.resolverAtendidasPorConformidad(tx, contratacionId, cuentaId, ahora);
      const finalizada = await this.d.contrataciones.finalizar(contratacionId, cuentaId, version, tx);
      await this.d.solicitudes.registrarCompletada(finalizada.solicitudId, cuentaId, tx);
      await this.d.avisos.registrar([avisoDeFinalizacion(finalizada)], tx);
      return { http: 200, cuerpo: vistaDeEstado(finalizada) };
    });
  }

  private async operar(actor: ActorSeguimiento, clave: string, idEntrada: string, cuerpo: VersionDeContratacion, ruta: 'cierre' | 'conformidad',
    trabajo: (tx: import('../../../compartido/aplicacion/transaccion.js').ContextoTransaccion, contratacionId: string, cuentaId: string, version: number) => Promise<ResultadoIdempotente>): Promise<ResultadoIdempotente> {
    const contratacionId = uuidEnMinusculas(idEntrada);
    const cuentaId = await this.revalidar(actor);
    const version = versionValida(cuerpo.version);
    return this.escribir({ cuentaId, ruta: `/contrataciones/{contratacionId}/${ruta}`, clave, ids: { contratacionId }, version, cuerpo: cuerpo as unknown as ValorJson },
      tx => trabajo(tx, contratacionId, cuentaId, version));
  }
}
