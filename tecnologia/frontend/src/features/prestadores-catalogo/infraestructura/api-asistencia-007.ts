import { ErrorApi } from '../../usuarios-acceso/aplicacion/puertos.js';
import type { ApiAsistencia } from '../aplicacion/asistencia.js';
import type { Confirmacion007 } from '../modelos/asistencia-007.js';

/** Detalles `{campo?, motivo}` del cuerpo de error, sin otros campos. Permiten distinguir la asistencia no ofrecida de un rechazo de la descripción. */
function detallesSeguros(v: unknown): { campo?: string; motivo: string }[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 10).flatMap(x => {
    if (typeof x !== 'object' || x === null || typeof (x as { motivo?: unknown }).motivo !== 'string') return [];
    const { campo, motivo } = x as { campo?: unknown; motivo: string };
    return [typeof campo === 'string' ? { campo, motivo } : { motivo }];
  });
}

/**
 * Cliente HTTP del mismo origen para la asistencia de búsqueda (007). La identidad viaja solo en el token Bearer en memoria; el navegador añade
 * `Origin`. La interpretación lleva la clave de idempotencia del gesto; la confirmación es una lectura sin clave.
 */
export class ApiAsistenciaHttp implements ApiAsistencia {
  constructor(private readonly acceso: () => string | undefined, private readonly solicitar: typeof fetch = (...a) => fetch(...a), private readonly base = '/api/v1',
    private readonly alNoAutenticado: () => void = () => undefined) {
    if (base !== '/api/v1') throw new Error('La API debe utilizar el mismo origen /api/v1.');
  }
  private async enviar(ruta: string, cuerpo: unknown, clave: string | undefined, senal: AbortSignal | undefined): Promise<unknown> {
    const headers = new Headers({ Accept: 'application/json', 'Content-Type': 'application/json' });
    const token = this.acceso(); if (token) headers.set('Authorization', `Bearer ${token}`);
    if (clave) headers.set('Idempotency-Key', clave);
    let r: Response;
    try {
      r = await this.solicitar(this.base + ruta, { method: 'POST', headers, body: JSON.stringify(cuerpo), credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'no-referrer', ...(senal ? { signal: senal } : {}) });
    } catch (e) {
      if (senal?.aborted) throw e;
      throw new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'No fue posible comunicarse con el servidor.');
    }
    let datos: unknown;
    try { datos = await r.json(); } catch { throw new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'Respuesta del servidor no válida.'); }
    if (!r.ok) {
      if (r.status === 401) this.alNoAutenticado();
      const d = datos as { codigo?: unknown; mensaje?: unknown; detalles?: unknown };
      if (typeof d?.codigo === 'string' && typeof d.mensaje === 'string') throw new ErrorApi(r.status, d.codigo, d.mensaje, detallesSeguros(d.detalles));
      throw new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'Respuesta del servidor no válida.');
    }
    return datos;
  }
  interpretar(descripcion: string, clave: string, senal?: AbortSignal) { return this.enviar('/busquedas/interpretacion', { descripcion }, clave, senal); }
  confirmar(entrada: Confirmacion007, senal?: AbortSignal) { return this.enviar('/busquedas/confirmacion', entrada, undefined, senal); }
}
