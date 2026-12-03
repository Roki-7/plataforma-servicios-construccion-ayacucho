import { SONDEO_MS } from './avisos.js';
import type { Aviso, ApiAvisos } from '../modelos/avisos.js';

export interface EstadoDeAvisos {
  /** `true` tras la primera consulta correcta. Antes no se muestra ningún contador. */
  readonly cargado: boolean;
  readonly noLeidos: number;
  readonly requierenRespuesta: readonly Aviso[];
  /** La última consulta falló: se conserva el último valor conocido y se avisa con calma. */
  readonly error: boolean;
}

/**
 * Estado compartido del resumen de avisos (campana y bandeja). Consulta al iniciar, cada minuto mientras la pestaña está visible y al volver a ella; no usa WebSocket ni sondeo
 * agresivo. Las consultas se descartan si llegó una más reciente y, tras un cierre de sesión, `reiniciar()` borra todo rastro del resumen.
 */
export function crearEstadoDeAvisos(api: Pick<ApiAvisos, 'resumir'>, cadaMs = SONDEO_MS) {
  const inicial: EstadoDeAvisos = { cargado: false, noLeidos: 0, requierenRespuesta: [], error: false };
  let estado = inicial; let consulta = 0; let temporizador: ReturnType<typeof setInterval> | undefined; let activo = false;
  const oyentes = new Set<() => void>();
  const poner = (siguiente: EstadoDeAvisos) => { estado = siguiente; oyentes.forEach(o => o()); };

  async function refrescar(): Promise<void> {
    const mia = ++consulta;
    try {
      const r = await api.resumir();
      if (mia === consulta && activo) poner({ cargado: true, noLeidos: r.noLeidos, requierenRespuesta: r.requierenRespuesta, error: false });
    } catch { if (mia === consulta && activo) poner({ ...estado, error: true }); }
  }
  const alVolver = () => { if (!document.hidden) void refrescar(); };

  return {
    obtener: () => estado,
    suscribir: (oyente: () => void) => { oyentes.add(oyente); return () => { oyentes.delete(oyente); }; },
    refrescar,
    iniciar() {
      if (activo) return; activo = true; void refrescar();
      temporizador = setInterval(() => { if (!document.hidden) void refrescar(); }, cadaMs);
      document.addEventListener('visibilitychange', alVolver);
    },
    /** Al leer un aviso sin leer, el contador baja en el acto; la siguiente consulta lo confirma. */
    alMarcarLeido(aviso: Pick<Aviso, 'avisoId' | 'leido'>) {
      if (aviso.leido) return;
      poner({ ...estado, noLeidos: Math.max(0, estado.noLeidos - 1), requierenRespuesta: estado.requierenRespuesta.map(a => a.avisoId === aviso.avisoId ? { ...a, leido: true } : a) });
    },
    detener() {
      activo = false; consulta += 1;
      if (temporizador) clearInterval(temporizador); temporizador = undefined;
      document.removeEventListener('visibilitychange', alVolver);
      poner(inicial);
    },
  };
}
export type EstadoCompartidoDeAvisos = ReturnType<typeof crearEstadoDeAvisos>;
