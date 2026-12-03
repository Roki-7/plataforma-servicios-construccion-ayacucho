import { Cierre } from './cierre.js';
import { Consultas } from './consultas.js';
import type { DependenciasSeguimiento } from './nucleo.js';
import { Observaciones } from './observaciones.js';

export type { ActorSeguimiento, DependenciasSeguimiento } from './nucleo.js';
export type { VersionDeContratacion } from './cierre.js';
export type { NuevaObservacionEntrada, RespuestaAObservacion, VersionDeObservacion } from './observaciones.js';

/** Fachada de los casos de uso de la 005 sobre un mismo conjunto de dependencias. */
export class SeguimientoServicio {
  readonly solicitarCierre: Cierre['solicitar'];
  readonly darConformidad: Cierre['darConformidad'];
  readonly registrarObservacion: Observaciones['registrar'];
  readonly atenderObservacion: Observaciones['atender'];
  readonly resolverObservacion: Observaciones['resolver'];
  readonly consultar: Consultas['seguimiento'];
  constructor(d: DependenciasSeguimiento) {
    const cierre = new Cierre(d); const observaciones = new Observaciones(d); const consultas = new Consultas(d);
    this.solicitarCierre = cierre.solicitar.bind(cierre); this.darConformidad = cierre.darConformidad.bind(cierre);
    this.registrarObservacion = observaciones.registrar.bind(observaciones); this.atenderObservacion = observaciones.atender.bind(observaciones); this.resolverObservacion = observaciones.resolver.bind(observaciones);
    this.consultar = consultas.seguimiento.bind(consultas);
  }
}
