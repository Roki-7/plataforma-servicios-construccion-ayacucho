import { crearTransporte } from '../../solicitudes-cotizaciones/infraestructura/transporte.js';
import type { ApiSeguimiento, EstadoDeContratacionResultante, Observacion, Seguimiento } from '../modelos/seguimiento.js';

const recurso = (id: string) => '/' + encodeURIComponent(id);

/**
 * Cliente HTTP de la 005. Reutiliza el transporte de la 003 y la 004: Bearer en memoria, sin cookies ni caché, errores del contrato como `ErrorApi` y `Idempotency-Key` en cada
 * mutación. La clave la elige quien llama y se conserva entre reintentos de la misma intención.
 */
export function crearApiSeguimiento(token: () => string | undefined, invalidar: () => void): ApiSeguimiento {
  const { json } = crearTransporte(token, invalidar, '/api/v1/contrataciones');
  const observaciones = (id: string) => `${recurso(id)}/observaciones`;
  return {
    solicitarCierre: (id, version, clave) => json<EstadoDeContratacionResultante>(`${recurso(id)}/cierre`, { metodo: 'POST', datos: { version }, clave }),
    darConformidad: (id, version, clave) => json<EstadoDeContratacionResultante>(`${recurso(id)}/conformidad`, { metodo: 'POST', datos: { version }, clave }),
    observar: (id, texto, clave) => json<Observacion>(observaciones(id), { metodo: 'POST', datos: { texto }, clave }),
    atender: (id, observacionId, version, texto, clave) => json<Observacion>(`${observaciones(id)}${recurso(observacionId)}/respuesta`, { metodo: 'POST', datos: { version, texto }, clave }),
    resolver: (id, observacionId, version, clave) => json<Observacion>(`${observaciones(id)}${recurso(observacionId)}/resolucion`, { metodo: 'POST', datos: { version }, clave }),
    consultar: (id, pagina = 1, tamano = 10) => json<Seguimiento>(`${observaciones(id)}?` + new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) }).toString()),
  };
}
