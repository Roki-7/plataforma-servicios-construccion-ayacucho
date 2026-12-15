import type { ContextoTransaccion } from '../../../../compartido/aplicacion/transaccion.js';
import { dependenciaNoDisponible } from '../../../../compartido/dominio/errores.js';
import type { UnidadDeTrabajoPostgres } from '../../../../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import type { CatalogoVigente007, ClasificacionConfirmada007, ClasificacionVigente007 } from '../../aplicacion/puertos/asistencia-ia.js';

interface Fila { id: string; nombre: string; categoria_padre_id: string | null; nombre_padre: string | null }

/** Clasificaciones efectivamente activas con el mismo predicado de la búsqueda pública y de `ClasificacionesEfectivasPostgres`. */
const vigencia = `FROM catalogo_clasificaciones c LEFT JOIN catalogo_clasificaciones p ON p.id = c.categoria_padre_id
  WHERE c.activa AND (c.nivel = 1 OR (p.nivel = 1 AND p.activa))`;
const sql = `SELECT c.id, c.nombre, c.categoria_padre_id, p.nombre AS nombre_padre ${vigencia} ORDER BY c.id`;

/** Lectura del catálogo vigente para la resolución asistida (007). Lee siempre PostgreSQL: la caché pública de la 002 queda fuera de este recorrido. */
export class CatalogoVigentePostgres implements CatalogoVigente007, ClasificacionConfirmada007 {
  constructor(private readonly uow: UnidadDeTrabajoPostgres) {}

  async nivelActivo(tx: ContextoTransaccion, id: string): Promise<1 | 2 | null> {
    const filas: { nivel: 1 | 2 }[] = await this.uow.runner(tx).query(`SELECT c.nivel ${vigencia} AND c.id = $1::uuid`, [id]);
    return filas[0]?.nivel ?? null;
  }

  async vigentes(): Promise<readonly ClasificacionVigente007[]> {
    let filas: Fila[];
    try { filas = await this.uow.db.query(sql) as Fila[]; }
    catch { throw dependenciaNoDisponible(); }
    return filas.map(f => ({ id: f.id, nombre: f.nombre, categoriaPadreId: f.categoria_padre_id, nombrePadre: f.categoria_padre_id ? f.nombre_padre : null }));
  }
}
