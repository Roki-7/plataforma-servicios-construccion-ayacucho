import type { DataSource } from 'typeorm';
import type { PlazosDeContrataciones } from '../../api-publica.js';

const esUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Consulta de solo lectura sobre `contrataciones` (006), con el mismo reloj que usan los plazos de la 004. Una sentencia, apoyada en `contrataciones_por_prestador`. */
export class PlazosContratacionesPostgres implements PlazosDeContrataciones {
  constructor(private readonly db: DataSource, private readonly ahora: () => Date = () => new Date()) {}
  async plazosAbiertosParaPrestador(cuentaId: string, contratacionIds?: readonly string[], limite = 100): Promise<ReadonlyMap<string, Date>> {
    if (!esUuid(cuentaId)) return new Map();
    const ids = contratacionIds?.filter(esUuid);
    if (contratacionIds && ids?.length === 0) return new Map();
    const filas = await this.db.query(`SELECT id, fecha_limite FROM contrataciones WHERE prestador_cuenta_id = $1::uuid AND estado = 'EN_CONFIRMACION' AND fecha_limite > $2::timestamptz
      ${ids ? 'AND id = ANY($4::uuid[])' : ''} ORDER BY fecha_limite, id LIMIT $3`, ids ? [cuentaId, this.ahora(), limite, ids] : [cuentaId, this.ahora(), limite]) as { id: string; fecha_limite: Date }[];
    return new Map(filas.map(f => [f.id.toLowerCase(), f.fecha_limite]));
  }
}
