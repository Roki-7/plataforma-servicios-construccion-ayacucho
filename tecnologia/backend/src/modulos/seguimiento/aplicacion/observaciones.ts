import { randomUUID } from 'node:crypto';
import type { ResultadoIdempotente } from '../../../compartido/aplicacion/idempotencia.js';
import type { ContextoTransaccion, ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import { atender, normalizarTexto, resolver, type Observacion } from '../dominio/observacion.js';
import { conflictoConcurrente, estadoIncompatible, limiteDeObservaciones, recursoNoDisponible } from '../dominio/errores.js';
import { avisoDeObservacionAtendida, avisoDeObservacionRegistrada } from './avisos.js';
import { NucleoSeguimiento, versionValida, type ActorSeguimiento } from './nucleo.js';
import { vistaDeObservacion } from './vistas.js';

export interface NuevaObservacionEntrada { readonly texto: string }
export interface RespuestaAObservacion { readonly version: number; readonly texto: string }
export interface VersionDeObservacion { readonly version: number }

/**
 * Observaciones de la revisión (HU19, FR-504 a FR-508). Todas operan con la contratación en `CIERRE_SOLICITADO` y bloquean la contratación, lo que las serializa con la
 * conformidad: o gana la conformidad (la observación recibe 409 `ESTADO_INCOMPATIBLE`) o gana la observación (la conformidad recibe 409 `OBSERVACIONES_ABIERTAS`).
 *  - Registrar: el cliente; hasta `limiteDeAbiertas` abiertas a la vez y sin límite del total.
 *  - Atender: el prestador, una sola vez (`ABIERTA → ATENDIDA`).
 *  - Resolver: el cliente (`ATENDIDA → RESUELTA`, resolución `CLIENTE`). Si no queda satisfecho, registra una observación nueva: ninguna se reabre ni se edita.
 */
export class Observaciones extends NucleoSeguimiento {
  registrar(actor: ActorSeguimiento, clave: string, idEntrada: string, cuerpo: NuevaObservacionEntrada): Promise<ResultadoIdempotente> {
    const contratacionId = uuidEnMinusculas(idEntrada);
    const texto = normalizarTexto('texto', cuerpo.texto);
    return this.operar(actor, clave, 'observaciones', { contratacionId }, { texto }, undefined, async (tx, cuentaId) => {
      await this.exigirParticipante(contratacionId, cuentaId, 'CLIENTE', tx);
      const contratacion = await this.exigirEstado(contratacionId, tx);
      const { abiertas } = await this.d.repositorio.conteo(contratacionId, tx);
      if (abiertas >= this.limiteDeAbiertas) throw limiteDeObservaciones();
      const creada = await this.d.repositorio.insertar(tx, { id: randomUUID(), contratacionId, autorCuentaId: cuentaId, texto, creadaEn: this.ahora() });
      await this.d.avisos.registrar([avisoDeObservacionRegistrada(contratacion, creada.id)], tx);
      return { http: 201, cuerpo: vistaDeObservacion(creada) };
    });
  }

  atender(actor: ActorSeguimiento, clave: string, idEntrada: string, observacionIdEntrada: string, cuerpo: RespuestaAObservacion): Promise<ResultadoIdempotente> {
    const contratacionId = uuidEnMinusculas(idEntrada); const observacionId = uuidEnMinusculas(observacionIdEntrada);
    const version = versionValida(cuerpo.version);
    const respuesta = normalizarTexto('texto', cuerpo.texto);
    return this.operar(actor, clave, `observaciones/{observacionId}/respuesta`, { contratacionId, observacionId }, { version, texto: respuesta }, version, async (tx, cuentaId) => {
      await this.exigirParticipante(contratacionId, cuentaId, 'PRESTADOR', tx);
      const contratacion = await this.exigirEstado(contratacionId, tx);
      const actual = await this.observacionDe(contratacionId, observacionId, tx);
      const despues = atender(actual, respuesta, version, cuentaId, this.ahora());
      await this.guardar(tx, despues, actual.version);
      await this.d.avisos.registrar([avisoDeObservacionAtendida(contratacion, despues.id)], tx);
      return { http: 200, cuerpo: vistaDeObservacion(despues) };
    });
  }

  resolver(actor: ActorSeguimiento, clave: string, idEntrada: string, observacionIdEntrada: string, cuerpo: VersionDeObservacion): Promise<ResultadoIdempotente> {
    const contratacionId = uuidEnMinusculas(idEntrada); const observacionId = uuidEnMinusculas(observacionIdEntrada);
    const version = versionValida(cuerpo.version);
    return this.operar(actor, clave, `observaciones/{observacionId}/resolucion`, { contratacionId, observacionId }, { version }, version, async (tx, cuentaId) => {
      await this.exigirParticipante(contratacionId, cuentaId, 'CLIENTE', tx);
      await this.exigirEstado(contratacionId, tx);
      const actual = await this.observacionDe(contratacionId, observacionId, tx);
      const despues = resolver(actual, version, cuentaId, this.ahora());
      await this.guardar(tx, despues, actual.version);
      return { http: 200, cuerpo: vistaDeObservacion(despues) };
    });
  }

  /** Bloquea la contratación (orden global) y exige `CIERRE_SOLICITADO`. Con el bloqueo, el estado leído es el definitivo. */
  private async exigirEstado(contratacionId: string, tx: ContextoTransaccion) {
    const c = await this.d.contrataciones.bloquear(contratacionId, tx);
    if (!c) throw recursoNoDisponible();
    if (c.estado !== 'CIERRE_SOLICITADO') throw estadoIncompatible();
    return c;
  }

  private async observacionDe(contratacionId: string, observacionId: string, tx: ContextoTransaccion): Promise<Observacion> {
    const o = await this.d.repositorio.bloquear(observacionId, tx);
    if (!o || o.contratacionId !== contratacionId) throw recursoNoDisponible();
    return o;
  }

  private async guardar(tx: ContextoTransaccion, despues: Observacion, versionAnterior: number): Promise<void> {
    if (!(await this.d.repositorio.guardar(tx, despues, versionAnterior))) throw conflictoConcurrente();
  }

  private async operar(actor: ActorSeguimiento, clave: string, subruta: string, ids: Record<string, string>, cuerpo: Record<string, ValorJson>, version: number | undefined,
    trabajo: (tx: ContextoTransaccion, cuentaId: string) => Promise<ResultadoIdempotente>): Promise<ResultadoIdempotente> {
    const cuentaId = await this.revalidar(actor);
    return this.escribir({ cuentaId, ruta: `/contrataciones/{contratacionId}/${subruta}`, clave, ids, ...(version === undefined ? {} : { version }), cuerpo }, tx => trabajo(tx, cuentaId));
  }
}
