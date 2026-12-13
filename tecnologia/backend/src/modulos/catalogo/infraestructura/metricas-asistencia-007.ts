import type { EventoMetrica007, MetricasAsistencia007, ResultadoMetrica007 } from '../aplicacion/puertos/asistencia-ia.js';

/** Reserva estimada por intento enviado (D-704a), en nanodólares de referencia. Coincide con `reservaNano` de la admisión. */
const reservaNano007 = 1_254_400;
/** Cotas de los tramos de duración (ms). Coinciden con los plazos de la 007: 1 s, 3 s, 5 s externos, 7 s de backend y 8 s de interfaz. */
const tramosMs = [1000, 3000, 5000, 7000, 8000] as const;
/** Desenlaces admitidos: cualquier otro valor se agrega como `indisponible` y nunca se copia a la salida. */
const resultadosValidos: ReadonlySet<string> = new Set<ResultadoMetrica007>([
  'propuesta', 'aclaracion', 'sin_clasificacion', 'salida_invalida', 'indisponible', 'saturacion', 'repeticion', 'bloqueo_entrada', 'bloqueo_privacidad',
  'bloqueo_tokens', 'bloqueo_limite', 'bloqueo_presupuesto', 'bloqueo_pausa', 'clave_en_uso',
]);

export interface ResumenMetricas007 {
  readonly solicitudes: number;
  readonly enviados: number;
  readonly consumoEstimadoNano: number;
  readonly resultados: Readonly<Partial<Record<ResultadoMetrica007, number>>>;
  /** Conteo por tramo: `<=1000`, `<=3000`, `<=5000`, `<=7000`, `<=8000` y `>8000`. */
  readonly duracion: Readonly<Record<string, number>>;
}

/**
 * Métricas seguras de la asistencia 007 (T034, NFR-704). Agrega intentos, bloqueos, desenlace, duración y consumo estimado y, si hay colector, emite una
 * línea JSON por solicitud con un conjunto fijo de campos. No acepta ni conserva cuenta, sesión, huellas, claves de idempotencia, descripciones ni cuerpos:
 * el evento se reconstruye campo a campo con valores cerrados antes de registrarlo.
 */
export class MetricasAsistenciaEnMemoria implements MetricasAsistencia007 {
  private solicitudes = 0;
  private enviados = 0;
  private readonly resultados = new Map<ResultadoMetrica007, number>();
  private readonly duracion = new Map<string, number>();

  constructor(private readonly colector?: (linea: string) => void) {}

  registrar(evento: EventoMetrica007): void {
    const duracionMs = Number.isFinite(evento.duracionMs) && evento.duracionMs >= 0 ? Math.round(evento.duracionMs) : 0;
    const enviado = evento.enviado === true;
    const resultado: ResultadoMetrica007 = resultadosValidos.has(evento.resultado) ? evento.resultado : 'indisponible';
    const tramo = tramosMs.find(t => duracionMs <= t);
    const clave = tramo === undefined ? '>8000' : `<=${tramo}`;
    this.solicitudes++;
    if (enviado) this.enviados++;
    this.resultados.set(resultado, (this.resultados.get(resultado) ?? 0) + 1);
    this.duracion.set(clave, (this.duracion.get(clave) ?? 0) + 1);
    if (!this.colector) return;
    const linea = JSON.stringify({ evento: 'asistencia_007', resultado, enviado, duracion_ms: duracionMs, consumo_estimado_nano: enviado ? reservaNano007 : 0 });
    try { this.colector(linea); } catch { /* un colector caído no cambia la respuesta */ }
  }

  resumen(): ResumenMetricas007 {
    return {
      solicitudes: this.solicitudes, enviados: this.enviados, consumoEstimadoNano: this.enviados * reservaNano007,
      resultados: Object.fromEntries(this.resultados), duracion: Object.fromEntries(this.duracion),
    };
  }
}
