import type { ContextoTransaccion } from '../../../../compartido/aplicacion/transaccion.js';
import type { UnidadDeTrabajoPostgres } from '../../../../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import type { ConteoDeObservaciones } from '../../dominio/acciones.js';
import type { EstadoObservacion, Observacion, ResolucionObservacion } from '../../dominio/observacion.js';
import type { NuevaObservacion, PaginaDeObservaciones, RepositorioObservaciones } from '../../aplicacion/puertos/repositorio.js';

const esUuid = (valor: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);

interface FilaObservacion {
  id: string; contratacion_id: string; numero: number; autor_cuenta_id: string; texto: string; estado: EstadoObservacion; respuesta: string | null; respondida_en: Date | null;
  respondida_por_cuenta_id: string | null; resolucion: ResolucionObservacion | null; resuelta_en: Date | null; resuelta_por_cuenta_id: string | null; version: number; creada_en: Date; actualizada_en: Date;
}
const columnas = `o.id, o.contratacion_id, o.numero, o.autor_cuenta_id, o.texto, o.estado, o.respuesta, o.respondida_en, o.respondida_por_cuenta_id, o.resolucion, o.resuelta_en,
  o.resuelta_por_cuenta_id, o.version, o.creada_en, o.actualizada_en`;
const aObservacion = (f: FilaObservacion): Observacion => ({
  id: f.id, contratacionId: f.contratacion_id, numero: f.numero, autorCuentaId: f.autor_cuenta_id, texto: f.texto, estado: f.estado, respuesta: f.respuesta, respondidaEn: f.respondida_en,
  respondidaPorCuentaId: f.respondida_por_cuenta_id, resolucion: f.resolucion, resueltaEn: f.resuelta_en, resueltaPorCuentaId: f.resuelta_por_cuenta_id, version: f.version, creadaEn: f.creada_en,
  actualizadaEn: f.actualizada_en,
});
const vacio: ConteoDeObservaciones = { abiertas: 0, atendidas: 0, resueltas: 0, total: 0 };
const aConteo = (f: { abiertas: number; atendidas: number; resueltas: number }): ConteoDeObservaciones =>
  ({ abiertas: Number(f.abiertas), atendidas: Number(f.atendidas), resueltas: Number(f.resueltas), total: Number(f.abiertas) + Number(f.atendidas) + Number(f.resueltas) });

/**
 * Persistencia de observaciones sobre la tabla propia. Cada lectura es una sola sentencia y todas están parametrizadas. El orden de bloqueos lo fija el caso de uso:
 * solicitud → contratación → observaciones por número. La unicidad del número la garantiza `seguimiento_observaciones_numero_unico`.
 */
export class RepositorioObservacionesPostgres implements RepositorioObservaciones {
  constructor(private readonly uow: UnidadDeTrabajoPostgres) {}
  private ejecutor(tx?: ContextoTransaccion) { return tx ? this.uow.runner(tx) : this.uow.db; }

  async insertar(tx: ContextoTransaccion, n: NuevaObservacion): Promise<Observacion> {
    const filas = await this.uow.runner(tx).query(`INSERT INTO seguimiento_observaciones AS o (id, contratacion_id, numero, autor_cuenta_id, texto, creada_en, actualizada_en)
      VALUES ($1, $2, (SELECT COALESCE(max(numero), 0) + 1 FROM seguimiento_observaciones WHERE contratacion_id = $2), $3, $4, $5, $5) RETURNING ${columnas}`,
      [n.id, n.contratacionId, n.autorCuentaId, n.texto, n.creadaEn]) as FilaObservacion[];
    return aObservacion(filas[0]!);
  }

  async bloquear(id: string, tx: ContextoTransaccion): Promise<Observacion | null> {
    if (!esUuid(id)) return null;
    const filas = await this.uow.runner(tx).query(`SELECT ${columnas} FROM seguimiento_observaciones o WHERE o.id = $1::uuid FOR UPDATE`, [id]) as FilaObservacion[];
    return filas[0] ? aObservacion(filas[0]) : null;
  }

  async bloquearPendientes(contratacionId: string, tx: ContextoTransaccion): Promise<readonly Observacion[]> {
    if (!esUuid(contratacionId)) return [];
    const filas = await this.uow.runner(tx).query(`SELECT ${columnas} FROM seguimiento_observaciones o WHERE o.contratacion_id = $1::uuid AND o.estado <> 'RESUELTA' ORDER BY o.numero FOR UPDATE`,
      [contratacionId]) as FilaObservacion[];
    return filas.map(aObservacion);
  }

  async guardar(tx: ContextoTransaccion, d: Observacion, versionAnterior: number): Promise<boolean> {
    const filas = await this.uow.runner(tx).query(`UPDATE seguimiento_observaciones SET estado = $3, respuesta = $4, respondida_en = $5, respondida_por_cuenta_id = $6, resolucion = $7, resuelta_en = $8,
      resuelta_por_cuenta_id = $9, version = $10, actualizada_en = $11 WHERE id = $1::uuid AND version = $2 RETURNING id`,
      [d.id, versionAnterior, d.estado, d.respuesta, d.respondidaEn, d.respondidaPorCuentaId, d.resolucion, d.resueltaEn, d.resueltaPorCuentaId, d.version, d.actualizadaEn]) as unknown;
    // TypeORM devuelve `[filas, cuenta]` para UPDATE ... RETURNING con el controlador de PostgreSQL.
    const devueltas = Array.isArray(filas) && Array.isArray(filas[0]) ? filas[0] as unknown[] : filas as unknown[];
    return devueltas.length > 0;
  }

  async resolverAtendidasPorConformidad(tx: ContextoTransaccion, contratacionId: string, clienteCuentaId: string, ahora: Date): Promise<number> {
    const filas = await this.uow.runner(tx).query(`UPDATE seguimiento_observaciones SET estado = 'RESUELTA', resolucion = 'CONFORMIDAD', resuelta_en = $2, resuelta_por_cuenta_id = $3,
      version = version + 1, actualizada_en = $2 WHERE contratacion_id = $1::uuid AND estado = 'ATENDIDA' RETURNING id`, [contratacionId, ahora, clienteCuentaId]) as unknown;
    const devueltas = Array.isArray(filas) && Array.isArray(filas[0]) ? filas[0] as unknown[] : filas as unknown[];
    return devueltas.length;
  }

  async conteo(contratacionId: string, tx?: ContextoTransaccion): Promise<ConteoDeObservaciones> {
    if (!esUuid(contratacionId)) return vacio;
    const filas = await this.ejecutor(tx).query(`SELECT count(*) FILTER (WHERE estado = 'ABIERTA')::int AS abiertas, count(*) FILTER (WHERE estado = 'ATENDIDA')::int AS atendidas,
      count(*) FILTER (WHERE estado = 'RESUELTA')::int AS resueltas FROM seguimiento_observaciones WHERE contratacion_id = $1::uuid`, [contratacionId]) as { abiertas: number; atendidas: number; resueltas: number }[];
    return filas[0] ? aConteo(filas[0]) : vacio;
  }

  async conteos(contratacionIds: readonly string[], tx?: ContextoTransaccion): Promise<ReadonlyMap<string, ConteoDeObservaciones>> {
    const ids = contratacionIds.filter(esUuid);
    if (ids.length === 0) return new Map();
    const filas = await this.ejecutor(tx).query(`SELECT contratacion_id, count(*) FILTER (WHERE estado = 'ABIERTA')::int AS abiertas, count(*) FILTER (WHERE estado = 'ATENDIDA')::int AS atendidas,
      count(*) FILTER (WHERE estado = 'RESUELTA')::int AS resueltas FROM seguimiento_observaciones WHERE contratacion_id = ANY($1::uuid[]) GROUP BY contratacion_id`, [ids]) as
      { contratacion_id: string; abiertas: number; atendidas: number; resueltas: number }[];
    return new Map(filas.map(f => [f.contratacion_id, aConteo(f)]));
  }

  async listar(contratacionId: string, pagina: number, tamano: number, tx?: ContextoTransaccion): Promise<PaginaDeObservaciones> {
    if (!esUuid(contratacionId)) return { elementos: [], total: 0 };
    // Ventana materializada: el total sale de la misma lectura que la página y el número de sentencias no depende del tamaño.
    const filas = await this.ejecutor(tx).query(`WITH f AS MATERIALIZED (
        SELECT o.id, o.numero, count(*) OVER ()::int AS cantidad FROM seguimiento_observaciones o WHERE o.contratacion_id = $1::uuid
      ), pagina AS (SELECT * FROM f ORDER BY numero LIMIT $2 OFFSET $3)
      SELECT COALESCE(p.cantidad, (SELECT cantidad FROM f LIMIT 1), 0) AS total, ${columnas}
      FROM (SELECT 1) x LEFT JOIN pagina p ON true LEFT JOIN seguimiento_observaciones o ON o.id = p.id
      ORDER BY p.numero`, [contratacionId, tamano, (pagina - 1) * tamano]) as (FilaObservacion & { total: number })[];
    return { total: filas[0]?.total ?? 0, elementos: filas.filter(f => f.id !== null).map(aObservacion) };
  }
}
