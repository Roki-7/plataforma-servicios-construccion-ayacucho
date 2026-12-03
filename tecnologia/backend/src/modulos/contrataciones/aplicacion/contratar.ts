import { randomUUID } from 'node:crypto';
import type { ResultadoIdempotente } from '../../../compartido/aplicacion/idempotencia.js';
import type { ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import { calcularFechaLimite, motivosDeNoElegibilidad, type Contratacion } from '../dominio/contratacion.js';
import {
  contratacionActivaExistente, cotizacionNoAceptable, cotizacionPropia, datosInvalidos, recursoNoDisponible, solicitudNoAbierta, versionDesactualizada,
} from '../dominio/errores.js';
import { avisosDe } from './avisos.js';
import { NucleoContrataciones, type ActorContrataciones } from './nucleo.js';
import { vistaDeContratacion } from './vistas.js';

export interface EleccionDeCotizacion { readonly cotizacionId: string; readonly versionCotizacion: number }

/**
 * `POST /contrataciones/aceptaciones` (HU12, FR-401 a FR-406). El cliente dueño elige una cotización definitiva, vigente y elegible de su solicitud abierta. Toda
 * contratación requiere la confirmación del prestador (la aceptación directa queda diferida, D-01): queda `EN_CONFIRMACION` con fecha límite, la cotización sigue
 * `ACTIVA` pero bloqueada y la solicitud sigue `ABIERTA`. Orden de bloqueos: idempotencia → solicitud → cotización → contratación.
 */
export class Contratar extends NucleoContrataciones {
  async ejecutar(actor: ActorContrataciones, clave: string, cuerpo: EleccionDeCotizacion): Promise<ResultadoIdempotente> {
    const cuentaId = await this.revalidar(actor, 'cliente');
    const cotizacionId = uuidEnMinusculas(cuerpo.cotizacionId);
    if (!Number.isSafeInteger(cuerpo.versionCotizacion) || cuerpo.versionCotizacion < 1) throw datosInvalidos('versionCotizacion', 'Indique un entero mayor que cero.');
    return this.escribir({ cuentaId, ruta: '/contrataciones/aceptaciones', clave, ids: {}, version: cuerpo.versionCotizacion, cuerpo: cuerpo as unknown as ValorJson }, async tx => {
      // 1. Solicitud. La identidad de la cotización se lee sin bloqueo para conocer su solicitud; lo ajeno responde como inexistente.
      const referencia = await this.d.cotizaciones.referenciaDe(cotizacionId, tx);
      if (!referencia) throw recursoNoDisponible();
      const solicitud = await this.d.solicitudes.bloquearExclusivo(referencia.solicitudId, tx);
      if (!solicitud || !(await this.d.solicitudes.esClienteDe(referencia.solicitudId, cuentaId, tx))) throw recursoNoDisponible();
      // Con la solicitud bloqueada, cualquier otra elección o confirmación espera aquí: la comprobación de «activa» ya es definitiva.
      if (await this.d.repositorio.activaDeSolicitud(solicitud.solicitudId, tx)) throw contratacionActivaExistente();
      if (solicitud.estado !== 'ABIERTA') throw solicitudNoAbierta();
      // 2. Cotización.
      const cotizacion = await this.d.cotizaciones.bloquearParaSeleccion(cotizacionId, cuerpo.versionCotizacion, tx);
      if (!cotizacion || cotizacion.solicitudId !== solicitud.solicitudId) throw recursoNoDisponible();
      if (cotizacion.prestadorCuentaId === cuentaId) throw cotizacionPropia();
      // Primero la elegibilidad (una cotización retirada, vencida o ya resuelta no se elige con ninguna versión) y después la versión que el cliente revisó.
      const motivos = motivosDeNoElegibilidad(cotizacion);
      if (motivos.length) throw cotizacionNoAceptable(motivos);
      if (!cotizacion.versionEsperadaCoincide) throw versionDesactualizada();
      // 3. Contratación, con la instantánea inmutable de los términos que el cliente revisó.
      const ahora = this.ahora();
      const d = cotizacion.datos;
      const contratacion: Contratacion = {
        id: randomUUID(), solicitudId: solicitud.solicitudId, cotizacionId, clienteCuentaId: cuentaId, prestadorId: cotizacion.prestadorId, prestadorCuentaId: cotizacion.prestadorCuentaId,
        estado: 'EN_CONFIRMACION', causa: null, fechaLimite: calcularFechaLimite(ahora, d.vigenteHasta, this.d.plazoHoras), version: 1, creadaEn: ahora, actualizadaEn: ahora,
      };
      await this.d.repositorio.insertar(tx, contratacion, {
        cotizacionVersion: cotizacion.versionActual, versionTrabajoSolicitud: cotizacion.versionTrabajoSolicitud, alcance: d.alcance, exclusiones: d.exclusiones, materiales: d.materiales,
        manoDeObra: d.manoDeObra, precioCentimos: d.precioCentimos!, formaCalculo: d.formaCalculo, plazoDias: d.plazoDias!, vigenteHasta: d.vigenteHasta, condicionesPago: d.condicionesPago!,
        aceptadosEn: ahora,
      }, { contratacionId: contratacion.id, desde: null, hacia: 'EN_CONFIRMACION', causa: null, actorRol: 'CLIENTE', actorCuentaId: cuentaId });
      await this.d.cotizaciones.bloquearPorSeleccion(cotizacionId, tx);
      await this.d.avisos.registrar(avisosDe('RECIBIDA', contratacion), tx);
      return { http: 201, cuerpo: vistaDeContratacion(contratacion, 'CLIENTE', d.precioCentimos!, ahora, (await this.d.nombres.nombresPublicos([contratacion.prestadorId], tx)).get(contratacion.prestadorId)) };
    });
  }
}
