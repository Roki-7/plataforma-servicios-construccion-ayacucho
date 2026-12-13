import type { UnidadDeTrabajo } from '../../../compartido/aplicacion/transaccion.js';
import { datosInvalidos, ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import type { ClasificacionesEfectivas, RevisionDeOferta } from '../api-publica.js';
import { normalizarFiltros } from './busqueda-publica.js';
import type { ConsultasConfirmadas007, Resultados007 } from './puertos/asistencia-ia.js';

/** Cuerpo ya validado por el contrato `C007Confirmacion` en el adaptador HTTP. */
export interface EntradaConfirmacion007 {
  readonly tipo?: unknown;
  readonly criterio?: { readonly filtro?: unknown; readonly clasificacionId?: unknown };
  readonly distrito?: unknown;
  readonly disponibilidad?: unknown;
  readonly pagina?: unknown;
  readonly tamano?: unknown;
}

export const noVigente007 = () => new ErrorAplicacion(409, 'CLASIFICACION_NO_VIGENTE', 'La clasificación seleccionada dejó de estar disponible. Revise la propuesta.');

/**
 * Confirmación de una búsqueda asistida (FR-704, FR-706). Consulta de solo lectura que no invoca al intérprete ni consume cuota. En una sola unidad de
 * trabajo toma el bloqueo compartido de la revisión de oferta, comprueba la actividad efectiva de la clasificación elegida y ejecuta la búsqueda oficial de
 * la 002 con sus mismos predicados, orden y paginación. Si la clasificación dejó de ser válida responde 409 sin buscar ni ampliar el criterio.
 */
export class ConfirmarBusquedaAsistida {
  constructor(private readonly d: {
    readonly uow: UnidadDeTrabajo;
    readonly revision: Pick<RevisionDeOferta, 'bloquear'>;
    readonly clasificaciones: ClasificacionesEfectivas;
    readonly consultas: ConsultasConfirmadas007;
  }) {}

  async ejecutar(entrada: EntradaConfirmacion007): Promise<Resultados007> {
    const { tipo, criterio } = entrada;
    if ((tipo !== 'servicios' && tipo !== 'prestadores') || !criterio || (criterio.filtro !== 'categoria' && criterio.filtro !== 'especialidad')
        || typeof criterio.clasificacionId !== 'string') throw datosInvalidos();
    const filtros = normalizarFiltros({
      [criterio.filtro]: criterio.clasificacionId, distrito: entrada.distrito, disponibilidad: entrada.disponibilidad, pagina: entrada.pagina, tamano: entrada.tamano,
    });
    const id = filtros.categoria ?? filtros.especialidad;
    if (!id) throw datosInvalidos();
    return this.d.uow.ejecutar(async tx => {
      await this.d.revision.bloquear(tx, 'compartido');
      if (!(await this.d.clasificaciones.efectivamenteActivas(tx, [id])).has(id)) throw noVigente007();
      const pagina = { pagina: filtros.pagina, tamano: filtros.tamano };
      if (tipo === 'servicios') {
        const r = await this.d.consultas.buscarServicios(filtros, tx);
        return { tipo, resultados: { elementos: r.elementos, total: r.total, ...pagina } };
      }
      const r = await this.d.consultas.buscarPrestadores(filtros, tx);
      return { tipo, resultados: { elementos: r.elementos, total: r.total, ...pagina } };
    });
  }
}
