import type { QueryRunner } from 'typeorm';
import type { SenalCircuito007 } from '../../aplicacion/puertos/asistencia-ia.js';

/** Pausa mínima tras tres fallos técnicos consecutivos o un HTTP 429 del proveedor (D-704). */
export const pausaMinimaMs007 = 60_000;
/** Fallos técnicos consecutivos de la generación vigente que activan la pausa. */
export const fallosParaPausa007 = 3;
/** Cota de una espera indicada por el proveedor. Una espera mayor, negativa o no numérica se trata como ausente (se aplica la mínima). */
export const esperaProveedorMaximaMs007 = 24 * 60 * 60 * 1000;

/**
 * Fase del circuito calculada con el reloj de la base de datos bajo el bloqueo de la fila de demostración.
 *   - `abierto`: sin protección.
 *   - `pausado`: pausa vigente; no se admite ni se despacha.
 *   - `recuperable`: la pausa venció y la concesión de recuperación está libre.
 *   - `concedido`: un intento tiene la única concesión de recuperación y aún no venció.
 *   - `concesion_vencida`: el titular no informó resultado a tiempo; se conserva la protección y se vuelve a pausar.
 */
export type FaseCircuito007 = 'abierto' | 'pausado' | 'recuperable' | 'concedido' | 'concesion_vencida';

export interface DemostracionBloqueada007 {
  readonly generacion: string;
  readonly intentos: number;
  readonly coste: string;
  readonly fallos_consecutivos: number;
  readonly concesion_intento: string | null;
  /** Instante de la base de datos tomado con el bloqueo, en texto para conservar los microsegundos. */
  readonly ahora: string;
  readonly fase: FaseCircuito007;
}

/** Espera de pausa en milisegundos: el máximo entre 60 s y la espera válida indicada por el proveedor. */
export function esperaDePausa007(senal: SenalCircuito007): number {
  if (typeof senal === 'string') return pausaMinimaMs007;
  const e = senal.saturacion;
  const valida = typeof e === 'number' && Number.isFinite(e) && e >= 0 && e <= esperaProveedorMaximaMs007;
  return valida ? Math.max(pausaMinimaMs007, Math.ceil(e)) : pausaMinimaMs007;
}

/**
 * Circuito compartido de la asistencia 007 (D-704, data-model «Pausa» y «Despacho»). Todas las operaciones se ejecutan dentro de la transacción del llamador
 * después de `bloquear`, de modo que activar la pausa, admitir en recuperación e iniciar un despacho quedan serializados por la fila de demostración en todas
 * las réplicas. Ninguna operación espera al proveedor: el bloqueo se libera al confirmar la transacción del llamador.
 */
export class CircuitoAsistencia007 {
  /**
   * @param concesionMs vigencia de la concesión de recuperación desde la admisión: cubre la ventana de despacho, la espera externa y el cierre.
   */
  constructor(private readonly demostracion: string, private readonly concesionMs: number) {}

  /** Bloquea la fila de demostración y devuelve su estado con la fase calculada en el mismo instante de base de datos. */
  async bloquear(q: QueryRunner): Promise<DemostracionBloqueada007 | undefined> {
    const [demo] = await q.query(`SELECT d.generacion, d.intentos, d.coste, d.fallos_consecutivos, d.concesion_intento, r.t::text AS ahora,
        CASE WHEN d.pausa_hasta IS NULL THEN 'abierto'
             WHEN d.pausa_hasta > r.t THEN 'pausado'
             WHEN d.concesion_intento IS NULL THEN 'recuperable'
             WHEN d.concesion_hasta > r.t THEN 'concedido'
             ELSE 'concesion_vencida' END AS fase
      FROM catalogo_asistencia_demostraciones d CROSS JOIN (SELECT clock_timestamp() AS t) r
      WHERE d.id=$1 FOR UPDATE OF d`, [this.demostracion]) as DemostracionBloqueada007[];
    return demo;
  }

  /**
   * Decide si una solicitud nueva puede reservarse. `concesion` indica que, si supera las cuotas, recibirá la concesión de recuperación.
   * Una concesión vencida sin resultado conserva la protección: se vuelve a pausar con una generación nueva.
   */
  async admision(q: QueryRunner, demo: DemostracionBloqueada007): Promise<'abierto' | 'concesion' | 'bloqueado'> {
    switch (demo.fase) {
      case 'abierto': return 'abierto';
      case 'recuperable': return 'concesion';
      case 'concesion_vencida': await this.pausar(q, demo, pausaMinimaMs007); return 'bloqueado';
      case 'pausado': case 'concedido': return 'bloqueado';
    }
  }

  /** Asigna la concesión de recuperación al intento recién reservado. */
  async conceder(q: QueryRunner, demo: DemostracionBloqueada007, intento: string): Promise<void> {
    await q.query(`UPDATE catalogo_asistencia_demostraciones SET concesion_intento=$2,
        concesion_hasta=$3::timestamptz + $4::integer * interval '1 millisecond' WHERE id=$1`,
    [this.demostracion, intento, demo.ahora, this.concesionMs]);
  }

  /** Un intento puede despacharse con el circuito abierto, o en recuperación solo si es el titular de la concesión vigente. */
  permiteDespacho(demo: DemostracionBloqueada007, intento: string): boolean {
    return demo.fase === 'abierto' || (demo.fase === 'concedido' && demo.concesion_intento === intento);
  }

  /** Libera la concesión si el titular se cierra sin envío, para que la siguiente solicitud elegible compruebe la recuperación. */
  async liberarConcesion(q: QueryRunner, demo: DemostracionBloqueada007, intento: string): Promise<void> {
    if (demo.concesion_intento !== intento) return;
    await q.query('UPDATE catalogo_asistencia_demostraciones SET concesion_intento=NULL, concesion_hasta=NULL WHERE id=$1 AND concesion_intento=$2',
      [this.demostracion, intento]);
  }

  /**
   * Aplica la señal técnica de un intento enviado y cerrado. Una respuesta de una generación anterior no cambia el estado vigente; solo una saturación puede
   * prolongar una pausa activa, nunca acortarla. En la generación vigente: el éxito reinicia los fallos y, si es el titular de la concesión, reabre la admisión;
   * un fallo suma y pausa al tercero (o de inmediato si es el titular); una saturación pausa desde la primera respuesta.
   */
  async aplicar(q: QueryRunner, demo: DemostracionBloqueada007, intento: { readonly id: string; readonly generacion: string }, senal: SenalCircuito007): Promise<void> {
    if (intento.generacion !== demo.generacion) {
      if (typeof senal !== 'string' && demo.fase === 'pausado') {
        await q.query(`UPDATE catalogo_asistencia_demostraciones
            SET pausa_hasta=GREATEST(pausa_hasta, $2::timestamptz + $3::integer * interval '1 millisecond') WHERE id=$1`,
        [this.demostracion, demo.ahora, esperaDePausa007(senal)]);
      }
      return;
    }
    const titular = demo.concesion_intento === intento.id;
    if (senal === 'exito') {
      await q.query(titular
        ? 'UPDATE catalogo_asistencia_demostraciones SET fallos_consecutivos=0, pausa_hasta=NULL, concesion_intento=NULL, concesion_hasta=NULL WHERE id=$1'
        : 'UPDATE catalogo_asistencia_demostraciones SET fallos_consecutivos=0 WHERE id=$1', [this.demostracion]);
      return;
    }
    if (senal === 'fallo' && !titular && demo.fallos_consecutivos + 1 < fallosParaPausa007) {
      await q.query('UPDATE catalogo_asistencia_demostraciones SET fallos_consecutivos=fallos_consecutivos+1 WHERE id=$1', [this.demostracion]);
      return;
    }
    await this.pausar(q, demo, esperaDePausa007(senal));
  }

  /** Activa la pausa: nueva generación (invalida reservas sin despachar), fallos a cero, sin concesión y vencimiento que nunca se acorta. */
  private async pausar(q: QueryRunner, demo: DemostracionBloqueada007, ms: number): Promise<void> {
    await q.query(`UPDATE catalogo_asistencia_demostraciones SET generacion=generacion+1, fallos_consecutivos=0,
        concesion_intento=NULL, concesion_hasta=NULL,
        pausa_hasta=GREATEST(COALESCE(pausa_hasta, $2::timestamptz), $2::timestamptz + $3::integer * interval '1 millisecond')
      WHERE id=$1`, [this.demostracion, demo.ahora, ms]);
  }
}
