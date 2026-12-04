import type { ContextoTransaccion } from '../../../compartido/aplicacion/transaccion.js';
import type { UnidadDeTrabajoPostgres } from '../../../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import type { TipoAvisoNegocio } from '../api-publica.js';
import type { FilaDeAviso, PaginaDeFilas, RepositorioAvisos } from '../aplicacion/puertos/avisos.js';

interface Fila { id: string; tipo: TipoAvisoNegocio; solicitud_id: string; contratacion_id: string | null; creado_en: Date; creado_en_micros: string; leido_en: Date | null }
const columnas = `a.id, a.tipo, a.solicitud_id, a.contratacion_id, a.creado_en, a.leido_en,
  to_char(a.creado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS creado_en_micros`;
const aFila = (f: Fila): FilaDeAviso => ({ id: f.id, tipo: f.tipo, solicitudId: f.solicitud_id, contratacionId: f.contratacion_id, creadoEn: f.creado_en, creadoEnMicros: f.creado_en_micros, leidoEn: f.leido_en });

/**
 * Lecturas y marcado de la bandeja. Cada consulta es una sola sentencia parametrizada y filtra por `cuenta_destinatario_id`: no existe ninguna variante sin la cuenta.
 * El marcado usa la transacción de la idempotencia; las lecturas usan una conexión del pool que se libera al terminar cada sentencia.
 */
export class RepositorioAvisosPostgres implements RepositorioAvisos {
  constructor(private readonly uow: UnidadDeTrabajoPostgres) {}

  async listar(cuentaId: string, p: { filtro: 'TODOS' | 'NO_LEIDOS'; limite: number; despuesDe?: { creadoEnMicros: string; id: string } }): Promise<PaginaDeFilas> {
    const parametros: unknown[] = [cuentaId]; const condiciones = ['a.cuenta_destinatario_id = $1::uuid'];
    if (p.filtro === 'NO_LEIDOS') condiciones.push('a.leido_en IS NULL');
    if (p.despuesDe) { parametros.push(p.despuesDe.creadoEnMicros, p.despuesDe.id); condiciones.push('(a.creado_en, a.id) < ($2::timestamptz, $3::uuid)'); }
    parametros.push(p.limite + 1);
    const filas = await this.uow.db.query(`SELECT ${columnas} FROM avisos_negocio a WHERE ${condiciones.join(' AND ')} ORDER BY a.creado_en DESC, a.id DESC LIMIT $${parametros.length}`, parametros) as Fila[];
    return { filas: filas.slice(0, p.limite).map(aFila), hayMas: filas.length > p.limite };
  }

  async contarNoLeidos(cuentaId: string, tope: number): Promise<number> {
    const filas = await this.uow.db.query('SELECT count(*)::int AS n FROM (SELECT 1 FROM avisos_negocio WHERE cuenta_destinatario_id = $1::uuid AND leido_en IS NULL LIMIT $2) t', [cuentaId, tope]) as { n: number }[];
    return filas[0]?.n ?? 0;
  }

  async prioritarios(cuentaId: string, limite: number): Promise<readonly FilaDeAviso[]> {
    const filas = await this.uow.db.query(`SELECT ${columnas} FROM avisos_negocio a WHERE a.cuenta_destinatario_id = $1::uuid AND a.tipo = 'SELECCION_RECIBIDA'
      ORDER BY a.creado_en DESC, a.id DESC LIMIT $2`, [cuentaId, limite]) as Fila[];
    return filas.map(aFila);
  }

  async marcarLeido(cuentaId: string, avisoId: string, ahora: Date, tx: ContextoTransaccion): Promise<FilaDeAviso | null> {
    const r = await this.uow.runner(tx).query(`UPDATE avisos_negocio a SET leido_en = COALESCE(a.leido_en, $3::timestamptz) WHERE a.id = $2::uuid AND a.cuenta_destinatario_id = $1::uuid
      RETURNING ${columnas}`, [cuentaId, avisoId, ahora]) as unknown;
    // TypeORM devuelve `[filas, cuenta]` para UPDATE ... RETURNING con el controlador de PostgreSQL.
    const filas = (Array.isArray(r) && Array.isArray(r[0]) ? r[0] : r) as Fila[];
    return filas[0] ? aFila(filas[0]) : null;
  }
}
