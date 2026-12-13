import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { DataSource, QueryRunner } from 'typeorm';
import type { UnidadDeTrabajoPostgres } from '../../../../compartido/infraestructura/postgres/unidad-de-trabajo.js';
import type { AdmisionAsistencia007, DecisionAdmision007, ResultadoIntento007, SenalCircuito007 } from '../../aplicacion/puertos/asistencia-ia.js';
import { CircuitoAsistencia007, type DemostracionBloqueada007 } from './circuito-asistencia-007.js';

const limitesDemostracion = {
  minutoCuenta: 3, diaCuenta: 15, diaGlobal: 150, intentos: 3000, presupuestoNano: 2_000_000_000,
  // Tope global por minuto (decisión del PO del 2026-12-10, T044): 10, por debajo de las 15 RPM verificadas del proyecto para gemini-3.5-flash-lite.
  minutoGlobal: 10,
  // D-704a (2026-12-10, precios de gemini-3.5-flash-lite): 2 048 tokens de entrada × US$0,30/M + 256 de salida (pensamiento incluido) × US$2,50/M = 1 254 400 nanodólares de referencia por intento.
  reservaNano: 1_254_400, despachoMs: 5000, vigenciaResultadoMs: 300_000,
};
/** Margen de la concesión de recuperación sobre la ventana de despacho y la espera externa (cierre y reloj). */
const margenConcesionMs = 2000;

export type LimitesAsistencia007 = Partial<typeof limitesDemostracion>;
type Estado = 'reservado' | 'enviado' | 'cerrado' | 'sin_envio';
interface Intento {
  readonly id: string;
  readonly estado: Estado;
  /** NULL cuando la retención (T054, D4) la retiró a las 24 h. */
  readonly huella_peticion: Buffer | null;
  readonly generacion: string;
  readonly reserva: string;
  readonly resultado: ResultadoIntento007 | null;
  readonly vigente: boolean;
}

/**
 * Crea la fila de control de una demostración. `eliminarEn` es la fecha en que la retención (T054, D4) elimina sus contadores agregados; sin ella rige el
 * valor por omisión de la migración de retención. Con la migración de retención sin aplicar, `eliminarEn` no se admite.
 */
export async function crearDemostracion007(db: DataSource, id: string, eliminarEn?: Date): Promise<void> {
  if (eliminarEn === undefined) await db.query('INSERT INTO catalogo_asistencia_demostraciones(id) VALUES($1)', [id]);
  else await db.query('INSERT INTO catalogo_asistencia_demostraciones(id, eliminar_en) VALUES($1, $2)', [id, eliminarEn]);
}

/**
 * Crea la fila de control de una demostración solo si no existe (preparación aditiva de la demostración privada). Devuelve `true` si la creó; una fila
 * existente conserva sus contadores, su pausa y su fecha de retención.
 */
export async function asegurarDemostracion007(db: DataSource, id: string): Promise<boolean> {
  const filas = await db.query('INSERT INTO catalogo_asistencia_demostraciones(id) VALUES($1) ON CONFLICT (id) DO NOTHING RETURNING id', [id]) as unknown[];
  return filas.length === 1;
}

/**
 * Control duradero de consumo, idempotencia, despacho y circuito de la asistencia 007 en PostgreSQL (D-704). Cada operación es una transacción corta que
 * bloquea la fila de demostración: las cuotas, la pausa y el inicio del envío quedan serializados entre sesiones y réplicas. La respuesta del proveedor se
 * espera siempre fuera de la transacción.
 */
export class AdmisionAsistenciaPostgres implements AdmisionAsistencia007 {
  private readonly limites: typeof limitesDemostracion;
  private readonly circuito: CircuitoAsistencia007;
  constructor(
    private readonly uow: UnidadDeTrabajoPostgres,
    private readonly demostracion: string,
    private readonly llave: Buffer,
    limites: LimitesAsistencia007 = {},
    /** Espera externa máxima que debe cubrir la concesión de recuperación. */
    esperaExternaMs = 5000,
  ) {
    this.limites = { ...limitesDemostracion, ...limites };
    if (Object.values(this.limites).some(limite => !Number.isSafeInteger(limite) || limite < 1)) {
      throw new Error('Límite de demostración inválido.');
    }
    this.circuito = new CircuitoAsistencia007(demostracion, this.limites.despachoMs + esperaExternaMs + margenConcesionMs);
  }

  private huella(dominio: string, cuenta: string, valor: string): Buffer {
    return createHmac('sha256', this.llave).update(JSON.stringify(['asistencia-007', dominio, this.demostracion, cuenta, valor])).digest();
  }

  async admitir(cuenta: string, clave: string, descripcion: string): Promise<DecisionAdmision007> {
    const hk = this.huella('clave', cuenta, clave);
    const hp = this.huella('peticion', cuenta, descripcion);
    return this.uow.ejecutar(async tx => {
      const q = this.uow.runner(tx);
      const demo = await this.circuito.bloquear(q);
      if (!demo) return { tipo: 'indisponible' };
      const { ahora } = demo;
      const [previo] = await q.query(`SELECT id,estado,huella_peticion,generacion,reserva,resultado,
        COALESCE(vence_resultado,vence_despacho) > $4::timestamptz AS vigente
        FROM catalogo_asistencia_intentos WHERE demostracion=$1 AND cuenta=$2 AND huella_clave=$3`,
      [this.demostracion, cuenta, hk, ahora]) as Intento[];
      if (previo) {
        // Huella retirada por la retención (T054, D4): la clave ya se consumió y su resultado no puede reproducirse.
        if (!previo.huella_peticion) return { tipo: 'vencida' };
        if (!timingSafeEqual(hp, previo.huella_peticion)) return { tipo: 'conflicto' };
        if (!previo.vigente || previo.estado === 'sin_envio') return { tipo: 'vencida' };
        return previo.resultado ? { tipo: 'replay', resultado: previo.resultado } : { tipo: 'en_curso' };
      }
      const circuito = await this.circuito.admision(q, demo);
      if (circuito === 'bloqueado') return { tipo: 'indisponible' };
      const max = this.limites;
      if (demo.intentos >= max.intentos || BigInt(demo.coste) + BigInt(max.reservaNano) > BigInt(max.presupuestoNano)) {
        return { tipo: 'presupuesto' };
      }
      const limite = await this.limiteAlcanzado(q, cuenta, ahora);
      if (limite) return limite;
      const id = randomUUID();
      await q.query(`INSERT INTO catalogo_asistencia_intentos
        (id,demostracion,cuenta,huella_clave,huella_peticion,admitido_en,vence_despacho,reserva,generacion,estado)
        VALUES($1,$2,$3,$4,$5,$6,$6::timestamptz + $7::integer * interval '1 millisecond',$8,$9,'reservado')`,
      [id, this.demostracion, cuenta, hk, hp, ahora, max.despachoMs, max.reservaNano, demo.generacion]);
      await q.query('UPDATE catalogo_asistencia_demostraciones SET intentos=intentos+1, coste=coste+$2::bigint WHERE id=$1',
        [this.demostracion, max.reservaNano]);
      if (circuito === 'concesion') await this.circuito.conceder(q, demo, id);
      return { tipo: 'reservada', id };
    });
  }

  /**
   * Cuotas por cuenta (minuto y día) y globales (minuto y día) contadas después del bloqueo, para leer las reservas confirmadas por transacciones concurrentes. Si alguna
   * se alcanzó, calcula cuándo sale de la ventana la reserva que libera un cupo en todas las ventanas alcanzadas.
   */
  private async limiteAlcanzado(q: QueryRunner, cuenta: string, ahora: string): Promise<DecisionAdmision007 | undefined> {
    const max = this.limites;
    const [uso] = await q.query(`SELECT count(*)::int AS global,
      count(*) FILTER (WHERE cuenta=$2)::int AS cuenta,
      count(*) FILTER (WHERE cuenta=$2 AND admitido_en > $3::timestamptz - interval '60 seconds')::int AS minuto,
      count(*) FILTER (WHERE admitido_en > $3::timestamptz - interval '60 seconds')::int AS minuto_global
      FROM catalogo_asistencia_intentos
      WHERE demostracion=$1 AND estado <> 'sin_envio' AND admitido_en > $3::timestamptz - interval '24 hours'`,
    [this.demostracion, cuenta, ahora]) as { global: number; cuenta: number; minuto: number; minuto_global: number }[];
    if (!uso) return { tipo: 'indisponible' };
    const ventanas: { filtroCuenta: boolean; segundos: number; usados: number; tope: number }[] = [
      { filtroCuenta: false, segundos: 86_400, usados: uso.global, tope: max.diaGlobal },
      { filtroCuenta: true, segundos: 86_400, usados: uso.cuenta, tope: max.diaCuenta },
      { filtroCuenta: true, segundos: 60, usados: uso.minuto, tope: max.minutoCuenta },
      { filtroCuenta: false, segundos: 60, usados: uso.minuto_global, tope: max.minutoGlobal },
    ].filter(v => v.usados >= v.tope);
    if (!ventanas.length) return undefined;
    let espera = 0;
    for (const v of ventanas) {
      const [fila] = await q.query(`SELECT ceil(extract(epoch FROM (admitido_en + $5::integer * interval '1 second' - $3::timestamptz)) * 1000)::bigint AS ms
        FROM catalogo_asistencia_intentos
        WHERE demostracion=$1 AND estado <> 'sin_envio' AND ($4::boolean IS FALSE OR cuenta=$2)
          AND admitido_en > $3::timestamptz - $5::integer * interval '1 second'
        ORDER BY admitido_en ASC OFFSET $6 LIMIT 1`,
      [this.demostracion, cuenta, ahora, v.filtroCuenta, v.segundos, v.usados - v.tope]) as { ms: string }[];
      if (!fila) return { tipo: 'limite' };
      espera = Math.max(espera, Number(fila.ms));
    }
    return espera > 0 ? { tipo: 'limite', reintentarEnMs: espera } : { tipo: 'limite' };
  }

  async despachar<T>(id: string, iniciar: () => Promise<T>): Promise<{ enviado: false } | { enviado: true; resultado: Promise<T> }> {
    return this.uow.ejecutar(async tx => {
      const q = this.uow.runner(tx);
      const demo = await this.circuito.bloquear(q);
      if (!demo) return { enviado: false };
      const [previo] = await q.query(`SELECT estado,reserva,generacion, vence_despacho > $3::timestamptz AS vigente
        FROM catalogo_asistencia_intentos WHERE id=$1 AND demostracion=$2`,
      [id, this.demostracion, demo.ahora]) as Intento[];
      if (!previo || previo.estado !== 'reservado') return { enviado: false };
      if (!previo.vigente || previo.generacion !== demo.generacion || !this.circuito.permiteDespacho(demo, id)) {
        await this.cerrarSinEnvio(q, demo, id, previo.reserva);
        return { enviado: false };
      }
      await q.query("UPDATE catalogo_asistencia_intentos SET estado='enviado' WHERE id=$1", [id]);
      // Se entrega al transporte sin ceder el bloqueo entre la comprobación y el inicio. La respuesta se espera tras liberar la conexión.
      const resultado = iniciar();
      void resultado.catch(() => undefined);
      return { enviado: true, resultado };
    });
  }

  async finalizar(id: string, resultado: ResultadoIntento007, senal: SenalCircuito007): Promise<void> {
    await this.uow.ejecutar(async tx => {
      const q = this.uow.runner(tx);
      const demo = await this.circuito.bloquear(q);
      if (!demo) return;
      const [cerrado] = await q.query(`UPDATE catalogo_asistencia_intentos SET estado='cerrado', resultado=$3,
        vence_resultado=$5::timestamptz + $4::integer * interval '1 millisecond'
        WHERE id=$1 AND demostracion=$2 AND estado='enviado' RETURNING id, generacion`,
      [id, this.demostracion, JSON.stringify(resultado), this.limites.vigenciaResultadoMs, demo.ahora]) as [{ id: string; generacion: string }[], number];
      const fila = cerrado?.[0];
      if (fila) await this.circuito.aplicar(q, demo, fila, senal);
    });
  }

  async abandonar(id: string): Promise<void> {
    await this.uow.ejecutar(async tx => {
      const q = this.uow.runner(tx);
      const demo = await this.circuito.bloquear(q);
      if (!demo) return;
      const [previo] = await q.query('SELECT estado,reserva FROM catalogo_asistencia_intentos WHERE id=$1 AND demostracion=$2',
        [id, this.demostracion]) as Pick<Intento, 'estado' | 'reserva'>[];
      if (previo?.estado === 'reservado') await this.cerrarSinEnvio(q, demo, id, previo.reserva);
    });
  }

  /** Cierra sin envío una reserva pendiente: reembolsa su coste e intento, conserva la clave consumida y libera la concesión si era su titular. */
  private async cerrarSinEnvio(q: QueryRunner, demo: DemostracionBloqueada007, id: string, reserva: string): Promise<void> {
    await q.query("UPDATE catalogo_asistencia_intentos SET estado='sin_envio' WHERE id=$1", [id]);
    await q.query('UPDATE catalogo_asistencia_demostraciones SET intentos=intentos-1, coste=coste-$2::bigint WHERE id=$1',
      [this.demostracion, reserva]);
    await this.circuito.liberarConcesion(q, demo, id);
  }
}
