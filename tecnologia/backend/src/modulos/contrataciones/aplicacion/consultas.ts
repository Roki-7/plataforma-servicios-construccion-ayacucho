import type { ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import { recursoNoDisponible } from '../dominio/errores.js';
import type { EstadoContratacion, RolContratacion } from '../dominio/estados.js';
import { NucleoContrataciones, type ActorContrataciones } from './nucleo.js';
import { rolDe, vistaDeContratacion, vistaDeTerminos, vistaDeTransicion } from './vistas.js';

export interface FiltroDeContrataciones { readonly rol?: RolContratacion; readonly estado?: EstadoContratacion; readonly pagina?: number; readonly tamano?: number }

/**
 * Lecturas de HU12 y HU13 (FR-414 a FR-416): lista, detalle e historial, solo para los participantes. Un recurso ajeno o inexistente responde 404 sin distinguirlos.
 * Nunca incluyen cuentas, correos ni teléfonos. Cada lectura usa un número fijo de sentencias, sin consultas por elemento.
 */
export class Consultas extends NucleoContrataciones {
  async listar(actor: ActorContrataciones, filtro: FiltroDeContrataciones): Promise<ValorJson> {
    const pagina = filtro.pagina ?? 1; const tamano = filtro.tamano ?? 20;
    const cuentaId = await this.revalidar(actor);
    const { elementos, total } = await this.d.repositorio.listar({ cuentaId, rol: filtro.rol, estado: filtro.estado, pagina, tamano });
    // Nombres públicos en UNA consulta, solo para las contrataciones donde la cuenta es el cliente.
    const prestadores = [...new Set(elementos.filter(e => e.contratacion.clienteCuentaId === cuentaId).map(e => e.contratacion.prestadorId))];
    const nombres = prestadores.length ? await this.d.nombres.nombresPublicos(prestadores) : new Map<string, string>();
    const ahora = this.ahora();
    return {
      total, pagina, tamano,
      elementos: elementos.map(({ contratacion, precioCentimos }) => vistaDeContratacion(contratacion, rolDe(contratacion, cuentaId)!, precioCentimos, ahora, nombres.get(contratacion.prestadorId))),
    };
  }

  async obtener(actor: ActorContrataciones, idEntrada: string): Promise<ValorJson> {
    const cuentaId = await this.revalidar(actor);
    const c = await this.d.repositorio.referencia(uuidEnMinusculas(idEntrada));
    const rol = c ? rolDe(c, cuentaId) : null;
    if (!c || !rol) throw recursoNoDisponible();
    const terminos = await this.d.repositorio.terminos(c.id);
    if (!terminos) throw recursoNoDisponible();
    const nombres = rol === 'CLIENTE' ? await this.d.nombres.nombresPublicos([c.prestadorId]) : new Map<string, string>();
    return { ...vistaDeContratacion(c, rol, terminos.precioCentimos, this.ahora(), nombres.get(c.prestadorId)), terminos: vistaDeTerminos(terminos, c.cotizacionId) };
  }

  async historial(actor: ActorContrataciones, idEntrada: string, pagina = 1, tamano = 20): Promise<ValorJson> {
    const cuentaId = await this.revalidar(actor);
    const c = await this.d.repositorio.referencia(uuidEnMinusculas(idEntrada));
    if (!c || !rolDe(c, cuentaId)) throw recursoNoDisponible();
    const { elementos, total } = await this.d.repositorio.transiciones(c.id, pagina, tamano);
    return { total, pagina, tamano, elementos: elementos.map(vistaDeTransicion) };
  }
}
