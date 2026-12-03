import type { ContextoTransaccion } from '../../../compartido/aplicacion/transaccion.js';
import type { UnidadDeTrabajoPostgres } from '../../../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { entregaInicialDe, prioridadDe } from '../dominio/catalogo-avisos.js';
import { tiposAvisoContratacion, tiposAvisoNegocio, tiposAvisoObservacion, type AvisoNegocio, type AvisosNegocioApi } from '../api-publica.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valida un aviso. Es un error de programación, no de usuario: el llamador construye los avisos a partir de datos ya validados. */
function validar(aviso: AvisoNegocio): void {
  if (!tiposAvisoNegocio.includes(aviso.tipo)) throw new TypeError('Tipo de aviso de negocio no válido.');
  if (!uuid.test(aviso.cuentaDestinatarioId) || !uuid.test(aviso.solicitudId)) throw new TypeError('Los identificadores del aviso deben ser UUID.');
  if ((tiposAvisoObservacion as readonly string[]).includes(aviso.tipo)) {
    if (aviso.contratacionId === undefined || !uuid.test(aviso.contratacionId) || aviso.observacionId === undefined || !uuid.test(aviso.observacionId) || aviso.versionTrabajo !== null) {
      throw new TypeError('El aviso de observación exige su contratación y su observación y no lleva versión de trabajo.');
    }
    return;
  }
  if (aviso.observacionId !== undefined) throw new TypeError('Solo los avisos de observación llevan observación.');
  if ((tiposAvisoContratacion as readonly string[]).includes(aviso.tipo)) {
    if (aviso.contratacionId === undefined || !uuid.test(aviso.contratacionId) || aviso.versionTrabajo !== null) throw new TypeError('El aviso de contratación exige su contratación y no lleva versión de trabajo.');
    return;
  }
  if (aviso.contratacionId !== undefined) throw new TypeError('Solo los avisos de contratación llevan contratación.');
  const cierre = aviso.tipo === 'SOLICITUD_CERRADA';
  if (cierre ? aviso.versionTrabajo !== null : aviso.versionTrabajo === null || !Number.isSafeInteger(aviso.versionTrabajo) || aviso.versionTrabajo < 1) {
    throw new TypeError('La versión de trabajo del aviso no corresponde a su tipo.');
  }
}

/** Clave lógica `tipo:solicitudId:versión:cuentaId` (para el cierre, la versión es `cierre`) o, en la 004, `tipo:contratacionId:cuentaId`; en las observaciones de la 005, `tipo:observacionId:cuentaId`. */
export const claveLogicaDeAviso = (a: AvisoNegocio): string => a.observacionId !== undefined
  ? `${a.tipo}:${a.observacionId.toLowerCase()}:${a.cuentaDestinatarioId.toLowerCase()}`
  : a.contratacionId !== undefined
  ? `${a.tipo}:${a.contratacionId.toLowerCase()}:${a.cuentaDestinatarioId.toLowerCase()}`
  : `${a.tipo}:${a.solicitudId.toLowerCase()}:${a.versionTrabajo ?? 'cierre'}:${a.cuentaDestinatarioId.toLowerCase()}`;

export class AvisosNegocioPostgres implements AvisosNegocioApi {
  constructor(private readonly uow: UnidadDeTrabajoPostgres) {}

  /**
   * Una sola sentencia para todo el lote, en la transacción del llamador: si la operación falla, los avisos y su tarea de entrega se revierten con ella. La 006 fija aquí el estado
   * de entrega inicial (`PENDIENTE` o `NO_APLICA`) y la prioridad a partir del catálogo; los productores de 003 a 005 no cambian.
   * `ON CONFLICT (clave_logica) DO NOTHING` hace idempotente el registro, también con repetidos dentro del mismo lote.
   */
  async registrar(avisos: readonly AvisoNegocio[], tx: ContextoTransaccion): Promise<number> {
    for (const aviso of avisos) validar(aviso);
    if (avisos.length === 0) return 0;
    const filas = await this.uow.runner(tx).query(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, version_trabajo, clave_logica, contratacion_id, observacion_id, entrega_correo, prioridad, proximo_intento_en)
      SELECT u.c, u.t, u.s, u.v, u.k, u.ct, u.o, u.e, u.p, CASE WHEN u.e = 'PENDIENTE' THEN clock_timestamp() END
      FROM unnest($1::uuid[], $2::text[], $3::uuid[], $4::integer[], $5::text[], $6::uuid[], $7::uuid[], $8::text[], $9::smallint[]) AS u(c, t, s, v, k, ct, o, e, p)
      ON CONFLICT (clave_logica) DO NOTHING RETURNING id`,
      [avisos.map(a => a.cuentaDestinatarioId), avisos.map(a => a.tipo), avisos.map(a => a.solicitudId), avisos.map(a => a.versionTrabajo), avisos.map(claveLogicaDeAviso), avisos.map(a => a.contratacionId ?? null), avisos.map(a => a.observacionId ?? null), avisos.map(a => entregaInicialDe(a.tipo)), avisos.map(a => prioridadDe(a.tipo))]) as unknown[];
    return filas.length;
  }
}
