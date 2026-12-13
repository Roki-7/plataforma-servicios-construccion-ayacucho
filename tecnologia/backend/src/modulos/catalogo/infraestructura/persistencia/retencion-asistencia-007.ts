import type { DataSource } from 'typeorm';
import { filasDe } from '../../../../compartido/infraestructura/postgres/filas.js';

/**
 * Plazos de retención aprobados por el PO el 2026-12-11 (T054, decisión D4).
 *   - `huellaYResultadoHoras`: la huella de la descripción y el resultado repetible se retiran a las 24 h del intento.
 *   - `vinculoCuentaHoras`: el intento, único registro que enlaza la asistencia con una cuenta, se elimina a las 48 h.
 *   - `metricasDias`: las métricas técnicas no se guardan en la base de datos; el plazo rige para el colector de registros de la operación.
 * Los contadores agregados de cada demostración se eliminan en su `eliminar_en`.
 */
export const plazosRetencion007 = { huellaYResultadoHoras: 24, vinculoCuentaHoras: 48, metricasDias: 90 } as const;

/** Identificador que sustituye a la cuenta en la supresión anticipada. No corresponde a ninguna cuenta: el UUID nulo no se emite nunca. */
export const cuentaSuprimida007 = '00000000-0000-0000-0000-000000000000';

export interface OpcionesRetencion007 {
  /** Filas por sentencia. */
  readonly lote: number;
  /** Sentencias máximas por paso en una pasada: acota la duración de cada pasada. */
  readonly lotesPorPasada: number;
}
export const retencionPorOmision007: OpcionesRetencion007 = { lote: 500, lotesPorPasada: 20 };

/** Solo conteos: la limpieza nunca devuelve ni registra identificadores, cuentas, huellas, descripciones ni resultados. */
export interface ResultadoRetencion007 {
  readonly huellasRetiradas: number;
  readonly intentosEliminados: number;
  readonly demostracionesEliminadas: number;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Limpieza de los datos de la asistencia 007 en PostgreSQL. Solo toca `catalogo_asistencia_intentos` y `catalogo_asistencia_demostraciones`.
 *
 * Seguridad ante ejecuciones simultáneas y reintentos: cada lote reclama sus filas con `FOR UPDATE SKIP LOCKED`, así dos instancias no procesan la misma fila
 * ni se bloquean entre sí, y todas las sentencias son idempotentes (una fila ya tratada deja de cumplir la condición). Una pasada interrumpida se completa en
 * la siguiente. La eliminación de una demostración bloquea su fila igual que la admisión: una admisión concurrente espera y, tras la eliminación, la encuentra
 * ausente y responde «no disponible» sin reponer cuotas.
 *
 * El reloj es el de la base de datos, el mismo que usa la admisión. `ahora` solo existe para las pruebas.
 */
export class RetencionAsistencia007 {
  constructor(
    private readonly db: DataSource,
    private readonly opciones: OpcionesRetencion007 = retencionPorOmision007,
    private readonly ahora?: () => Date,
  ) {
    if (![opciones.lote, opciones.lotesPorPasada].every(n => Number.isSafeInteger(n) && n >= 1)) throw new Error('Opciones de retención inválidas.');
  }

  private instante(): Date | null { return this.ahora?.() ?? null; }

  /** La migración de retención es optativa, como el resto de la 007: sin ella no hay nada que limpiar con estos plazos. */
  async disponible(): Promise<boolean> {
    const [fila] = await this.db.query(`SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'catalogo_asistencia_demostraciones' AND column_name = 'eliminar_en'`) as { n: number }[];
    return fila?.n === 1;
  }

  private async porLotes(sentencia: string): Promise<number> {
    let total = 0;
    for (let i = 0; i < this.opciones.lotesPorPasada; i += 1) {
      const n = filasDe(await this.db.query(sentencia, [this.instante(), this.opciones.lote])).length;
      total += n;
      if (n < this.opciones.lote) break;
    }
    return total;
  }

  async ejecutar(): Promise<ResultadoRetencion007> {
    if (!(await this.disponible())) return { huellasRetiradas: 0, intentosEliminados: 0, demostracionesEliminadas: 0 };
    const p = plazosRetencion007;
    const huellasRetiradas = await this.porLotes(`WITH v AS (
        SELECT id FROM catalogo_asistencia_intentos
        WHERE admitido_en <= COALESCE($1::timestamptz, clock_timestamp()) - interval '${p.huellaYResultadoHoras} hours'
          AND (huella_peticion IS NOT NULL OR resultado IS NOT NULL)
        ORDER BY admitido_en LIMIT $2 FOR UPDATE SKIP LOCKED)
      UPDATE catalogo_asistencia_intentos i SET huella_peticion = NULL, resultado = NULL FROM v WHERE i.id = v.id RETURNING 1`);
    const intentosEliminados = await this.porLotes(`WITH v AS (
        SELECT id FROM catalogo_asistencia_intentos
        WHERE admitido_en <= COALESCE($1::timestamptz, clock_timestamp()) - interval '${p.vinculoCuentaHoras} hours'
        ORDER BY admitido_en LIMIT $2 FOR UPDATE SKIP LOCKED)
      DELETE FROM catalogo_asistencia_intentos i USING v WHERE i.id = v.id RETURNING 1`);
    let demostracionesEliminadas = 0;
    for (let i = 0; i < this.opciones.lotesPorPasada; i += 1) {
      const eliminada = await this.db.transaction(async m => {
        const [demo] = await m.query(`SELECT id FROM catalogo_asistencia_demostraciones
          WHERE eliminar_en <= COALESCE($1::timestamptz, clock_timestamp()) ORDER BY eliminar_en, id LIMIT 1 FOR UPDATE SKIP LOCKED`, [this.instante()]) as { id: string }[];
        if (!demo) return false;
        await m.query('DELETE FROM catalogo_asistencia_intentos WHERE demostracion = $1', [demo.id]);
        await m.query('DELETE FROM catalogo_asistencia_demostraciones WHERE id = $1', [demo.id]);
        return true;
      });
      if (!eliminada) break;
      demostracionesEliminadas += 1;
    }
    return { huellasRetiradas, intentosEliminados, demostracionesEliminadas };
  }

  /**
   * Supresión anticipada de los datos de asistencia de una cuenta (para la eliminación de cuentas). Desvincula sus intentos de inmediato y retira huellas y
   * resultados. Los intentos anónimos siguen contando en las cuotas globales hasta su plazo, y los acumulados de presupuesto no cambian: suprimir una cuenta no
   * repone cupo. Devuelve solo el número de intentos tratados.
   */
  async suprimirCuenta(cuenta: string): Promise<number> {
    if (!uuid.test(cuenta) || cuenta === cuentaSuprimida007) throw new Error('Cuenta inválida para la supresión de la asistencia.');
    if (!(await this.disponible())) return 0;
    return filasDe(await this.db.query(`UPDATE catalogo_asistencia_intentos SET cuenta = $2, huella_peticion = NULL, resultado = NULL
      WHERE cuenta = $1 RETURNING 1`, [cuenta, cuentaSuprimida007])).length;
  }
}

/**
 * Proceso periódico de retención de la 007. Igual que la limpieza de la 003: una pasada no se solapa con la siguiente, un fallo no detiene el proceso (la
 * pasada siguiente lo reintenta) y el temporizador no mantiene vivo el proceso. Solo informa conteos y solo cuando hubo cambios. Devuelve la función que lo
 * detiene.
 */
export const intervaloRetencionPorOmision007 = 900;
export function iniciarRetencionPeriodica007(
  retencion: Pick<RetencionAsistencia007, 'ejecutar'>,
  intervaloSegundos = intervaloRetencionPorOmision007,
  registrar: (conteos: ResultadoRetencion007) => void = () => undefined,
  activa: () => boolean = () => true,
): () => Promise<void> {
  if (!Number.isSafeInteger(intervaloSegundos) || intervaloSegundos < 60) throw new Error('El intervalo de retención debe ser de al menos 60 segundos.');
  let pasada: Promise<void> | undefined;
  const temporizador = setInterval(() => {
    if (pasada || !activa()) return;
    pasada = retencion.ejecutar()
      .then(c => {
        const conteos = { huellasRetiradas: c.huellasRetiradas, intentosEliminados: c.intentosEliminados, demostracionesEliminadas: c.demostracionesEliminadas };
        if (conteos.huellasRetiradas || conteos.intentosEliminados || conteos.demostracionesEliminadas) registrar(conteos);
      })
      .catch(() => undefined)
      .finally(() => { pasada = undefined; });
  }, intervaloSegundos * 1000);
  temporizador.unref();
  return async () => { clearInterval(temporizador); await pasada; };
}
