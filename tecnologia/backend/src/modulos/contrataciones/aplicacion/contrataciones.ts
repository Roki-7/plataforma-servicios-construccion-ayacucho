import { Consultas } from './consultas.js';
import { Contratar } from './contratar.js';
import type { DependenciasContrataciones } from './nucleo.js';
import { Responder } from './responder.js';
import { Retirar } from './retirar.js';
import { Vencer } from './vencer.js';

export type { ActorContrataciones, DependenciasContrataciones } from './nucleo.js';
export type { EleccionDeCotizacion } from './contratar.js';
export type { RespuestaDeContratacion } from './responder.js';
export type { FiltroDeContrataciones } from './consultas.js';

/** Fachada de los casos de uso de la 004 sobre un mismo conjunto de dependencias. */
export class ContratacionesServicio {
  readonly elegir: Contratar['ejecutar'];
  readonly confirmar: Responder['confirmar'];
  readonly rechazar: Responder['rechazar'];
  readonly retirar: Retirar['ejecutar'];
  readonly retirarDeSolicitud: Retirar['retirarDeSolicitud'];
  readonly vencer: Vencer['vencer'];
  readonly vencerPendientes: Vencer['vencerPendientes'];
  readonly listar: Consultas['listar'];
  readonly obtener: Consultas['obtener'];
  readonly historial: Consultas['historial'];
  constructor(d: DependenciasContrataciones) {
    const contratar = new Contratar(d); const responder = new Responder(d); const retirar = new Retirar(d); const vencer = new Vencer(d); const consultas = new Consultas(d);
    this.elegir = contratar.ejecutar.bind(contratar);
    this.confirmar = responder.confirmar.bind(responder); this.rechazar = responder.rechazar.bind(responder);
    this.retirar = retirar.ejecutar.bind(retirar); this.retirarDeSolicitud = retirar.retirarDeSolicitud.bind(retirar);
    this.vencer = vencer.vencer.bind(vencer); this.vencerPendientes = vencer.vencerPendientes.bind(vencer);
    this.listar = consultas.listar.bind(consultas); this.obtener = consultas.obtener.bind(consultas); this.historial = consultas.historial.bind(consultas);
  }
}
