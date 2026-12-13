import { setTimeout as esperar } from 'node:timers/promises';
import type { DataSource } from 'typeorm';
import {
  type AdmisionAsistencia007, type InterpreteNecesidad007, type ResultadoIntento007, SaturacionProveedor007, type SenalCircuito007,
} from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { responderPorCatalogo007 } from './respuestas-simuladas.js';

/**
 * Inyección reproducible de fallos para US2 y PR08 (T029). Sin red ni proveedor real: el transporte es local y cada llamada queda registrada.
 *   - `responder`: salida del catálogo simulado (o la indicada).
 *   - `demora`: responde tras `ms`, respetando la cancelación.
 *   - `fallo`: error técnico inmediato.
 *   - `saturacion`: HTTP 429 del proveedor con la espera indicada (o sin ella).
 *   - `invalida`: salida fuera del contrato estricto.
 *   - `colgar`: no responde; termina solo al cancelar.
 *   - `ignorar`: no responde y no atiende la cancelación (comprueba el corte duro del backend).
 */
export type ModoProveedor007 =
  | { readonly tipo: 'responder'; readonly salida?: unknown }
  | { readonly tipo: 'demora'; readonly ms: number }
  | { readonly tipo: 'fallo' }
  | { readonly tipo: 'saturacion'; readonly esperaMs: number | null }
  | { readonly tipo: 'invalida' }
  | { readonly tipo: 'colgar' }
  | { readonly tipo: 'ignorar' };

export interface LlamadaRegistrada007 {
  readonly texto: string;
  readonly plazoMs: number;
  readonly inicio: number;
  fin?: number;
  desenlace?: 'respuesta' | 'error' | 'cancelada';
}

/** Intérprete programable. `modo` fija el comportamiento por defecto; `siguientes` encola comportamientos de un solo uso. */
export function proveedorControlable007(opciones: { readonly responder?: (texto: string) => unknown; readonly ahora?: () => number } = {}) {
  const responder = opciones.responder ?? responderPorCatalogo007;
  const ahora = opciones.ahora ?? (() => performance.now());
  let modo: ModoProveedor007 = { tipo: 'responder' };
  const cola: ModoProveedor007[] = [];
  const registro: LlamadaRegistrada007[] = [];
  const nunca = () => new Promise<never>(() => undefined);
  const cancelada = (signal: AbortSignal) => new Promise<never>((_, rechazar) => {
    if (signal.aborted) rechazar(signal.reason); else signal.addEventListener('abort', () => rechazar(signal.reason), { once: true });
  });

  async function ejecutar(m: ModoProveedor007, texto: string, signal: AbortSignal): Promise<unknown> {
    switch (m.tipo) {
      case 'responder': return m.salida === undefined ? responder(texto) : m.salida;
      case 'demora': await esperar(m.ms, undefined, { signal }); return responder(texto);
      case 'fallo': throw new Error('Fallo técnico simulado.');
      case 'saturacion': throw new SaturacionProveedor007(m.esperaMs);
      case 'invalida': return { estado: 'PROPUESTA', sugerencias: [], accion: 'simulada' };
      case 'colgar': return cancelada(signal);
      case 'ignorar': return nunca();
    }
  }

  const interprete: InterpreteNecesidad007 = {
    cotaEntrada: texto => 128 + [...texto].length,
    async interpretar(texto, { plazoMs, signal }) {
      signal.throwIfAborted();
      const llamada: LlamadaRegistrada007 = { texto, plazoMs, inicio: ahora() };
      registro.push(llamada);
      try {
        const salida = await ejecutar(cola.shift() ?? modo, texto, signal);
        llamada.desenlace = 'respuesta';
        return salida;
      } catch (error) {
        llamada.desenlace = signal.aborted ? 'cancelada' : 'error';
        throw error;
      } finally { llamada.fin = ahora(); }
    },
  };
  return {
    interprete,
    programar(m: ModoProveedor007) { modo = m; cola.length = 0; },
    siguientes(...m: ModoProveedor007[]) { cola.push(...m); },
    llamadas: () => registro.length,
    registro: (): readonly LlamadaRegistrada007[] => registro,
    reiniciar() { registro.length = 0; cola.length = 0; modo = { tipo: 'responder' }; },
  };
}
export type ProveedorControlable007 = ReturnType<typeof proveedorControlable007>;

/** Reloj manual para los plazos de aplicación (`PlazoInterpretacion007`). */
export function relojControlable007(inicio = 0) {
  let t = inicio;
  return { ahora: () => t, avanzar(ms: number) { t += ms; } };
}

/**
 * Envoltorio de la admisión duradera para coordinar carreras y fallos de almacenamiento:
 *   - `retenerDespacho()`: detiene el próximo intento después de reservar y antes de despachar hasta `soltar()`.
 *   - `fallarCierres(n)`: los próximos `n` cierres fallan como si el almacenamiento no respondiera (respuesta perdida, resultado incierto).
 *   - `cierres`: señales efectivamente entregadas al circuito.
 */
export function admisionIntervenida007(base: AdmisionAsistencia007) {
  let retencion: { llegado: () => void; liberar: Promise<void> } | undefined;
  let cierresFallidos = 0;
  const cierres: { id: string; resultado: ResultadoIntento007; senal: SenalCircuito007 }[] = [];
  const admision: AdmisionAsistencia007 = {
    admitir: (c, k, d) => base.admitir(c, k, d),
    async despachar(id, iniciar) {
      const r = retencion;
      if (r) { retencion = undefined; r.llegado(); await r.liberar; }
      return base.despachar(id, iniciar);
    },
    async finalizar(id, resultado, senal) {
      if (cierresFallidos > 0) { cierresFallidos--; throw new Error('Almacenamiento no disponible (simulado).'); }
      await base.finalizar(id, resultado, senal);
      cierres.push({ id, resultado, senal });
    },
    abandonar: id => base.abandonar(id),
  };
  return {
    admision,
    cierres,
    retenerDespacho() {
      let llegado!: () => void; let soltar!: () => void;
      const alcanzado = new Promise<void>(r => { llegado = r; });
      const liberar = new Promise<void>(r => { soltar = r; });
      retencion = { llegado, liberar };
      return { alcanzado, soltar };
    },
    fallarCierres(n: number) { cierresFallidos = n; },
  };
}

/** Conexiones de la base de prueba con una transacción abierta (activa o inactiva), sin contar la propia consulta. */
export async function transaccionesAbiertas007(db: DataSource): Promise<number> {
  const [fila] = await db.query(`SELECT count(*)::int AS n FROM pg_stat_activity
    WHERE datname=current_database() AND pid <> pg_backend_pid() AND xact_start IS NOT NULL`) as { n: number }[];
  return fila?.n ?? 0;
}
