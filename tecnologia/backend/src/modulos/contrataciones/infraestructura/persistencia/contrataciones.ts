import type { ContextoTransaccion } from '../../../../compartido/aplicacion/transaccion.js';
import type { UnidadDeTrabajoPostgres } from '../../../../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import type {
  ConsultaDeContrataciones, ContratacionConPrecio, NuevaTransicion, PaginaDeContrataciones, PaginaDeTransiciones, RepositorioContrataciones, TerminosGuardados,
} from '../../aplicacion/puertos/repositorio.js';
import type { Contratacion } from '../../dominio/contratacion.js';
import type { ActorDeTransicion, CausaDeCancelacion, EstadoContratacion } from '../../dominio/estados.js';

const esUuid = (valor: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);

interface FilaContratacion {
  id: string; solicitud_id: string; cotizacion_id: string; cliente_cuenta_id: string; prestador_id: string; prestador_cuenta_id: string;
  estado: EstadoContratacion; causa: CausaDeCancelacion | null; fecha_limite: Date; version: number; creada_en: Date; actualizada_en: Date;
}
const columnas = 'c.id, c.solicitud_id, c.cotizacion_id, c.cliente_cuenta_id, c.prestador_id, c.prestador_cuenta_id, c.estado, c.causa, c.fecha_limite, c.version, c.creada_en, c.actualizada_en';
const aContratacion = (f: FilaContratacion): Contratacion => ({
  id: f.id, solicitudId: f.solicitud_id, cotizacionId: f.cotizacion_id, clienteCuentaId: f.cliente_cuenta_id, prestadorId: f.prestador_id, prestadorCuentaId: f.prestador_cuenta_id,
  estado: f.estado, causa: f.causa, fechaLimite: f.fecha_limite, version: f.version, creadaEn: f.creada_en, actualizadaEn: f.actualizada_en,
});

/**
 * Persistencia de contrataciones sobre las tablas propias. Cada lectura es una sola sentencia y todas están parametrizadas. El orden de bloqueos lo fija el caso de
 * uso: solicitud → cotización → contratación. La unicidad de la contratación activa por solicitud la garantiza el índice parcial `ux_contratacion_activa`.
 */
export class RepositorioContratacionesPostgres implements RepositorioContrataciones {
  constructor(private readonly uow: UnidadDeTrabajoPostgres) {}
  private ejecutor(tx?: ContextoTransaccion) { return tx ? this.uow.runner(tx) : this.uow.db; }

  async referencia(id: string, tx?: ContextoTransaccion): Promise<Contratacion | null> {
    if (!esUuid(id)) return null;
    const filas = await this.ejecutor(tx).query(`SELECT ${columnas} FROM contrataciones c WHERE c.id = $1::uuid`, [id]) as FilaContratacion[];
    return filas[0] ? aContratacion(filas[0]) : null;
  }

  async bloquear(id: string, tx: ContextoTransaccion): Promise<Contratacion | null> {
    if (!esUuid(id)) return null;
    const filas = await this.uow.runner(tx).query(`SELECT ${columnas} FROM contrataciones c WHERE c.id = $1::uuid FOR UPDATE`, [id]) as FilaContratacion[];
    return filas[0] ? aContratacion(filas[0]) : null;
  }

  async activaDeSolicitud(solicitudId: string, tx: ContextoTransaccion): Promise<Contratacion | null> {
    const filas = await this.uow.runner(tx).query(`SELECT ${columnas} FROM contrataciones c WHERE c.solicitud_id = $1::uuid AND c.estado IN ('EN_CONFIRMACION','CONFIRMADA','CIERRE_SOLICITADO') LIMIT 1`, [solicitudId]) as FilaContratacion[];
    return filas[0] ? aContratacion(filas[0]) : null;
  }

  async pendienteDeSolicitud(solicitudId: string, tx: ContextoTransaccion): Promise<Contratacion | null> {
    const filas = await this.uow.runner(tx).query(`SELECT ${columnas} FROM contrataciones c WHERE c.solicitud_id = $1::uuid AND c.estado = 'EN_CONFIRMACION' LIMIT 1`, [solicitudId]) as FilaContratacion[];
    return filas[0] ? aContratacion(filas[0]) : null;
  }

  async insertar(tx: ContextoTransaccion, c: Contratacion, t: Omit<TerminosGuardados, 'contratacionId'>, transicion: NuevaTransicion): Promise<void> {
    const q = this.uow.runner(tx);
    await q.query(`INSERT INTO contrataciones (id, solicitud_id, cotizacion_id, cliente_cuenta_id, prestador_id, prestador_cuenta_id, estado, causa, fecha_limite, version, creada_en, actualizada_en)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [c.id, c.solicitudId, c.cotizacionId, c.clienteCuentaId, c.prestadorId, c.prestadorCuentaId, c.estado, c.causa, c.fechaLimite, c.version, c.creadaEn, c.actualizadaEn]);
    await q.query(`INSERT INTO contrataciones_terminos (contratacion_id, cotizacion_version, version_trabajo_solicitud, alcance, exclusiones, materiales, mano_de_obra, precio_centimos,
      forma_calculo, plazo_dias, vigente_hasta, condiciones_pago, aceptados_en) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [c.id, t.cotizacionVersion, t.versionTrabajoSolicitud, t.alcance, t.exclusiones ?? null, t.materiales ?? null, t.manoDeObra ?? null, String(t.precioCentimos), t.formaCalculo ?? null,
        t.plazoDias, t.vigenteHasta, t.condicionesPago, t.aceptadosEn]);
    await this.insertarTransicion(tx, transicion);
  }

  async guardarTransicion(tx: ContextoTransaccion, d: Contratacion, versionAnterior: number, transicion: NuevaTransicion): Promise<boolean> {
    const q = this.uow.runner(tx);
    const filas = await q.query(`UPDATE contrataciones SET estado = $3, causa = $4, version = $5, actualizada_en = $6 WHERE id = $1::uuid AND version = $2 RETURNING id`,
      [d.id, versionAnterior, d.estado, d.causa, d.version, d.actualizadaEn]) as unknown;
    // TypeORM devuelve `[filas, cuenta]` para UPDATE ... RETURNING con el controlador de PostgreSQL.
    const devueltas = Array.isArray(filas) && Array.isArray(filas[0]) ? filas[0] as unknown[] : filas as unknown[];
    if (devueltas.length === 0) return false;
    await this.insertarTransicion(tx, transicion);
    return true;
  }

  private async insertarTransicion(tx: ContextoTransaccion, t: NuevaTransicion): Promise<void> {
    await this.uow.runner(tx).query(`INSERT INTO contrataciones_transiciones (contratacion_id, desde, hacia, causa, actor_rol, actor_cuenta_id) VALUES ($1, $2, $3, $4, $5, $6)`,
      [t.contratacionId, t.desde, t.hacia, t.causa, t.actorRol, t.actorCuentaId]);
  }

  async terminos(contratacionId: string, tx?: ContextoTransaccion): Promise<TerminosGuardados | null> {
    if (!esUuid(contratacionId)) return null;
    const filas = await this.ejecutor(tx).query(`SELECT * FROM contrataciones_terminos WHERE contratacion_id = $1::uuid`, [contratacionId]) as {
      contratacion_id: string; cotizacion_version: number; version_trabajo_solicitud: number; alcance: string; exclusiones: string | null; materiales: string | null;
      mano_de_obra: string | null; precio_centimos: string; forma_calculo: string | null; plazo_dias: number; vigente_hasta: Date; condiciones_pago: string; aceptados_en: Date;
    }[];
    const f = filas[0];
    if (!f) return null;
    return {
      contratacionId: f.contratacion_id, cotizacionVersion: f.cotizacion_version, versionTrabajoSolicitud: f.version_trabajo_solicitud, alcance: f.alcance,
      ...(f.exclusiones === null ? {} : { exclusiones: f.exclusiones }), ...(f.materiales === null ? {} : { materiales: f.materiales }),
      ...(f.mano_de_obra === null ? {} : { manoDeObra: f.mano_de_obra }), precioCentimos: Number(f.precio_centimos),
      ...(f.forma_calculo === null ? {} : { formaCalculo: f.forma_calculo }), plazoDias: f.plazo_dias, vigenteHasta: f.vigente_hasta, condicionesPago: f.condiciones_pago, aceptadosEn: f.aceptados_en,
    };
  }

  async listar(consulta: ConsultaDeContrataciones): Promise<PaginaDeContrataciones> {
    if (!esUuid(consulta.cuentaId)) return { elementos: [], total: 0 };
    // Ventana materializada: el total sale de la misma lectura que la página y el número de sentencias no depende del tamaño. Orden estable por última transición e id.
    const filas = await this.uow.db.query(`WITH f AS MATERIALIZED (
        SELECT c.id, c.actualizada_en, count(*) OVER ()::int AS cantidad FROM contrataciones c
        WHERE (($2::text IS NULL OR $2::text = 'CLIENTE') AND c.cliente_cuenta_id = $1::uuid OR ($2::text IS NULL OR $2::text = 'PRESTADOR') AND c.prestador_cuenta_id = $1::uuid)
          AND ($3::text IS NULL OR c.estado = $3::text)
      ), pagina AS (SELECT * FROM f ORDER BY actualizada_en DESC, id LIMIT $4 OFFSET $5)
      SELECT COALESCE(p.cantidad, (SELECT cantidad FROM f LIMIT 1), 0) AS total, ${columnas}, t.precio_centimos
      FROM (SELECT 1) x LEFT JOIN pagina p ON true
      LEFT JOIN contrataciones c ON c.id = p.id LEFT JOIN contrataciones_terminos t ON t.contratacion_id = c.id
      ORDER BY p.actualizada_en DESC, p.id`, [consulta.cuentaId, consulta.rol ?? null, consulta.estado ?? null, consulta.tamano, (consulta.pagina - 1) * consulta.tamano]) as (FilaContratacion & { total: number; precio_centimos: string | null })[];
    const elementos: ContratacionConPrecio[] = filas.filter(f => f.id !== null).map(f => ({ contratacion: aContratacion(f), precioCentimos: Number(f.precio_centimos) }));
    return { total: filas[0]?.total ?? 0, elementos };
  }

  async transiciones(contratacionId: string, pagina: number, tamano: number): Promise<PaginaDeTransiciones> {
    if (!esUuid(contratacionId)) return { elementos: [], total: 0 };
    const filas = await this.uow.db.query(`WITH f AS MATERIALIZED (
        SELECT t.id, count(*) OVER ()::int AS cantidad FROM contrataciones_transiciones t WHERE t.contratacion_id = $1::uuid
      ), pagina AS (SELECT * FROM f ORDER BY id LIMIT $2 OFFSET $3)
      SELECT COALESCE(p.cantidad, (SELECT cantidad FROM f LIMIT 1), 0) AS total, t.desde, t.hacia, t.causa, t.actor_rol, t.creada_en
      FROM (SELECT 1) x LEFT JOIN pagina p ON true LEFT JOIN contrataciones_transiciones t ON t.id = p.id
      ORDER BY p.id`, [contratacionId, tamano, (pagina - 1) * tamano]) as { total: number; desde: EstadoContratacion | null; hacia: EstadoContratacion | null; causa: string | null; actor_rol: ActorDeTransicion; creada_en: Date }[];
    return {
      total: filas[0]?.total ?? 0,
      elementos: filas.filter(f => f.hacia !== null).map(f => ({ desde: f.desde, hacia: f.hacia!, causa: f.causa, actor: f.actor_rol, creadaEn: f.creada_en })),
    };
  }

  async fechaDeTransicion(contratacionId: string, hacia: 'CIERRE_SOLICITADO' | 'FINALIZADA', tx?: ContextoTransaccion): Promise<Date | null> {
    if (!esUuid(contratacionId)) return null;
    const filas = await this.ejecutor(tx).query(`SELECT creada_en FROM contrataciones_transiciones WHERE contratacion_id = $1::uuid AND hacia = $2 ORDER BY id DESC LIMIT 1`,
      [contratacionId, hacia]) as { creada_en: Date }[];
    return filas[0]?.creada_en ?? null;
  }

  async cierresSolicitados(limite: number, tx?: ContextoTransaccion): Promise<readonly { readonly contratacionId: string; readonly solicitudId: string; readonly cierreSolicitadoEn: Date }[]> {
    const filas = await this.ejecutor(tx).query(`SELECT c.id, c.solicitud_id, t.creada_en FROM contrataciones c
      JOIN contrataciones_transiciones t ON t.contratacion_id = c.id AND t.hacia = 'CIERRE_SOLICITADO'
      WHERE c.estado = 'CIERRE_SOLICITADO' ORDER BY t.creada_en, c.id LIMIT $1`, [limite]) as { id: string; solicitud_id: string; creada_en: Date }[];
    return filas.map(f => ({ contratacionId: f.id, solicitudId: f.solicitud_id, cierreSolicitadoEn: f.creada_en }));
  }

  async vencidas(ahora: Date, limite: number): Promise<readonly string[]> {
    const filas = await this.uow.db.query(`SELECT id FROM contrataciones WHERE estado = 'EN_CONFIRMACION' AND fecha_limite < $1 ORDER BY fecha_limite, id LIMIT $2`, [ahora, limite]) as { id: string }[];
    return filas.map(f => f.id);
  }
}
