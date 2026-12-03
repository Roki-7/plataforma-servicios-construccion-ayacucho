import { crearTransporte } from '../../solicitudes-cotizaciones/infraestructura/transporte.js';
import type { ApiAvisos, Aviso, ListaDeAvisos, ResumenDeAvisos } from '../modelos/avisos.js';

/**
 * Cliente HTTP de la 006. Reutiliza el transporte de la 003 a la 005: Bearer en memoria, sin cookies ni caché, errores del contrato como `ErrorApi` y `Idempotency-Key` en la mutación.
 */
export function crearApiAvisos(token: () => string | undefined, invalidar: () => void): ApiAvisos {
  const { json } = crearTransporte(token, invalidar, '/api/v1/avisos');
  return {
    listar: ({ filtro, cursor, limite }) => {
      const consulta = new URLSearchParams({ filtro, ...(limite ? { limite: String(limite) } : {}), ...(cursor ? { cursor } : {}) });
      return json<ListaDeAvisos>(`?${consulta.toString()}`);
    },
    resumir: () => json<ResumenDeAvisos>('/resumen'),
    marcarLeido: (avisoId, clave) => json<Aviso>(`/${encodeURIComponent(avisoId)}`, { metodo: 'PATCH', datos: { leido: true }, clave }),
  };
}
