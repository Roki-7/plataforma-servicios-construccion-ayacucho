import { setTimeout as esperar } from 'node:timers/promises';
import type { InterpreteNecesidad007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';

interface OpcionesSimulador007 {
  readonly responder: (texto: string, signal: AbortSignal) => unknown;
  readonly contar?: (texto: string) => number;
  readonly demoraMs?: number;
  readonly ahora?: () => number;
}
export function interpreteSimulado(opciones: OpcionesSimulador007): InterpreteNecesidad007 & { llamadas(): number } {
  let llamadas = 0;
  const ahora = opciones.ahora ?? Date.now;
  return {
    llamadas: () => llamadas,
    cotaEntrada: opciones.contar ?? (texto => 128 + [...texto].length),
    async interpretar(texto, { signal, plazoMs }) {
      signal.throwIfAborted();
      if (plazoMs <= 0) throw new Error('Plazo de prueba agotado.');
      llamadas++;
      const vence = ahora() + plazoMs;
      if (opciones.demoraMs !== undefined) await esperar(Math.min(plazoMs, opciones.demoraMs), undefined, { signal });
      if (ahora() >= vence) throw new Error('Plazo de prueba agotado.');
      return opciones.responder(texto, signal);
    },
  };
}
