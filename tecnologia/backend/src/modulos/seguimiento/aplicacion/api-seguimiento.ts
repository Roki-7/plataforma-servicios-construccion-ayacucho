import type { ContextoTransaccion } from '../../../compartido/aplicacion/transaccion.js';
import type { ContratacionesParaSeguimiento } from '../../contrataciones/api-publica.js';
import type { CierrePendiente, SeguimientoApi } from '../api-publica.js';
import type { RepositorioObservaciones } from './puertos/repositorio.js';

/** Implementación de solo lectura de `SeguimientoApi` para 011 y 012. No escribe nada ni registra rutas HTTP. */
export class ApiSeguimiento implements SeguimientoApi {
  constructor(private readonly repositorio: Pick<RepositorioObservaciones, 'conteos'>, private readonly contrataciones: Pick<ContratacionesParaSeguimiento, 'cierresSolicitados'>) {}

  async cierresPendientes(limite: number, tx?: ContextoTransaccion): Promise<readonly CierrePendiente[]> {
    const cierres = await this.contrataciones.cierresSolicitados(limite, tx);
    if (cierres.length === 0) return [];
    const conteos = await this.repositorio.conteos(cierres.map(c => c.contratacionId), tx);
    return cierres.map(c => {
      const n = conteos.get(c.contratacionId);
      return { ...c, abiertas: n?.abiertas ?? 0, atendidas: n?.atendidas ?? 0, resueltas: n?.resueltas ?? 0, total: n?.total ?? 0 };
    });
  }
}
