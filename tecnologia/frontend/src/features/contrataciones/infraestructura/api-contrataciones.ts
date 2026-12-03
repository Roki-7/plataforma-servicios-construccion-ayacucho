import { crearTransporte } from '../../solicitudes-cotizaciones/infraestructura/transporte.js';
import type { ApiContrataciones, Contratacion, ContratacionDetalle, Transicion } from '../modelos/contratacion.js';
import type { Pagina } from '../../solicitudes-cotizaciones/modelos/contratos.js';

const recurso = (id: string) => '/' + encodeURIComponent(id);

/**
 * Cliente HTTP de la 004. Reutiliza el transporte de la 003: Bearer en memoria, sin cookies ni caché, errores del contrato como `ErrorApi` y `Idempotency-Key` en cada
 * mutación. La clave la elige quien llama y se conserva entre reintentos de la misma intención.
 */
export function crearApiContrataciones(token: () => string | undefined, invalidar: () => void): ApiContrataciones {
  const { json } = crearTransporte(token, invalidar, '/api/v1/contrataciones');
  const responder = (accion: 'confirmacion' | 'rechazo' | 'retiro') => (id: string, version: number, clave: string) =>
    json<Contratacion>(`${recurso(id)}/${accion}`, { metodo: 'POST', datos: { version }, clave });
  return {
    elegir: (cotizacionId, versionCotizacion, clave) => json<Contratacion>('/aceptaciones', { metodo: 'POST', datos: { cotizacionId, versionCotizacion }, clave }),
    confirmar: responder('confirmacion'),
    rechazar: responder('rechazo'),
    retirar: responder('retiro'),
    listar: (filtro = {}) => {
      const consulta = new URLSearchParams();
      if (filtro.rol) consulta.set('rol', filtro.rol);
      if (filtro.estado) consulta.set('estado', filtro.estado);
      consulta.set('pagina', String(filtro.pagina ?? 1));
      if (filtro.tamano) consulta.set('tamano', String(filtro.tamano));
      return json<Pagina<Contratacion>>('?' + consulta.toString());
    },
    obtener: id => json<ContratacionDetalle>(recurso(id)),
    historial: (id, pagina) => json<Pagina<Transicion>>(`${recurso(id)}/historial?` + new URLSearchParams({ pagina: String(pagina) }).toString()),
  };
}
