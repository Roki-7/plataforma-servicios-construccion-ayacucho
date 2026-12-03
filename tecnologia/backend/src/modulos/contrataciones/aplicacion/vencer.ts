import { transicionar } from '../dominio/contratacion.js';
import { conflictoConcurrente } from '../dominio/errores.js';
import { avisosDe } from './avisos.js';
import { NucleoContrataciones } from './nucleo.js';

/**
 * Vencimiento de selecciones pendientes (HU13, FR-408). Lo ejecuta el proceso periódico del monolito, sin sesión ni idempotencia de usuario. Cada candidato se elige
 * sin bloqueo y se vuelve a procesar con la cadena completa de bloqueos (solicitud → cotización → contratación): si otra operación lo resolvió entre tanto, no hace
 * nada. Es idempotente: dos ejecuciones simultáneas vencen cada selección una sola vez, y las que ya no están pendientes o aún están a tiempo no se tocan.
 */
export class Vencer extends NucleoContrataciones {
  /** Vence una selección. Devuelve `true` solo si esta ejecución produjo el vencimiento. */
  async vencer(contratacionId: string): Promise<boolean> {
    return this.d.ejecutor.ejecutar(async tx => {
      const referencia = await this.d.repositorio.referencia(contratacionId, tx);
      if (!referencia || referencia.estado !== 'EN_CONFIRMACION') return false;
      const { contratacion: actual } = await this.bloquearCadena(tx, referencia);
      const ahora = this.ahora();
      if (actual.estado !== 'EN_CONFIRMACION' || actual.fechaLimite.getTime() >= ahora.getTime()) return false;
      const vencida = transicionar(actual, 'VENCIDA', ahora);
      const ok = await this.d.repositorio.guardarTransicion(tx, vencida, actual.version, {
        contratacionId: actual.id, desde: 'EN_CONFIRMACION', hacia: 'VENCIDA', causa: null, actorRol: 'SISTEMA', actorCuentaId: null,
      });
      if (!ok) throw conflictoConcurrente();
      await this.d.cotizaciones.liberarSeleccion(actual.cotizacionId, tx);
      await this.d.avisos.registrar(avisosDe('VENCIDA', vencida), tx);
      return true;
    });
  }

  /**
   * Una pasada del proceso periódico: procesa hasta `limite` selecciones vencidas, una transacción por selección. Un fallo en una no impide las demás.
   * Devuelve cuántas venció esta pasada y cuántas fallaron.
   */
  async vencerPendientes(limite = 100): Promise<{ readonly vencidas: number; readonly fallidas: number }> {
    const ids = await this.d.repositorio.vencidas(this.ahora(), limite);
    let vencidas = 0; let fallidas = 0;
    for (const id of ids) {
      try { if (await this.vencer(id)) vencidas += 1; } catch { fallidas += 1; }
    }
    return { vencidas, fallidas };
  }
}
