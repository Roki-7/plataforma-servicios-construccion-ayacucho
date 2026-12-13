/**
 * Plazos de la interpretación 007 (D-704, plan «Tiempo y accesibilidad»). El backend dispone de un presupuesto de diseño de hasta 7 s desde que recibe la
 * solicitud, para que la interfaz ofrezca la alternativa manual antes de 8 s desde el gesto. La espera al proveedor es el menor valor entre 5 s y el tiempo
 * restante tras reservar el margen de cierre y respuesta. Sin tiempo útil no se despacha.
 */
export const presupuestoBackendMs007 = 7000;
export const esperaExternaMaximaMs007 = 5000;
/** Margen reservado para cerrar el intento, resolver alternativas y responder después de la espera externa. */
export const margenRespuestaMs007 = 750;
/** Espera externa mínima que justifica un envío. Con menos tiempo la reserva se abandona sin despachar. */
export const esperaUtilMinimaMs007 = 500;

export type Reloj007 = () => number;

export class PlazoInterpretacion007 {
  private readonly vence: number;
  constructor(
    private readonly reloj: Reloj007 = () => performance.now(),
    presupuestoMs = presupuestoBackendMs007,
  ) {
    if (!Number.isSafeInteger(presupuestoMs) || presupuestoMs < 1 || presupuestoMs > presupuestoBackendMs007) {
      throw new Error('Presupuesto backend de la asistencia no válido.');
    }
    this.vence = reloj() + presupuestoMs;
  }

  restanteMs(): number {
    return Math.max(0, Math.floor(this.vence - this.reloj()));
  }

  /** Espera externa permitida ahora, acotada por `maximoMs` (≤ 5 s), o `null` si no queda tiempo útil para un envío. */
  esperaExternaMs(maximoMs = esperaExternaMaximaMs007): number | null {
    const tope = Math.min(maximoMs, esperaExternaMaximaMs007);
    const porPlazo = this.restanteMs() - margenRespuestaMs007;
    return porPlazo >= Math.min(esperaUtilMinimaMs007, tope) ? Math.min(tope, porPlazo) : null;
  }
}
