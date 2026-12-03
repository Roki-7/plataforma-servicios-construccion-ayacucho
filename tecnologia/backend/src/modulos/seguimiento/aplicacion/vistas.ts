import type { ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import type { ResumenDeContratacion } from '../../contrataciones/api-publica.js';
import { accionesPermitidas, type ConteoDeObservaciones, type RolSeguimiento } from '../dominio/acciones.js';
import type { Observacion } from '../dominio/observacion.js';

const fecha = (d: Date | null): string | null => d ? d.toISOString() : null;

/** Vista de `C005Observacion`. Nunca incluye cuentas: el autor del texto es el cliente y el de la respuesta, el prestador, y la interfaz ya lo sabe por el papel. */
export const vistaDeObservacion = (o: Observacion): { [campo: string]: ValorJson } => ({
  observacionId: o.id, numero: o.numero, texto: o.texto, estado: o.estado, respuesta: o.respuesta, respondidaEn: fecha(o.respondidaEn), resolucion: o.resolucion,
  resueltaEn: fecha(o.resueltaEn), version: o.version, creadaEn: o.creadaEn.toISOString(),
});

/** Vista de `C005ContratacionEstado`. */
export const vistaDeEstado = (c: ResumenDeContratacion): { [campo: string]: ValorJson } =>
  ({ contratacionId: c.id, estado: c.estado, version: c.version, actualizadaEn: c.actualizadaEn.toISOString() });

export interface DatosDeSeguimiento {
  readonly contratacion: ResumenDeContratacion;
  readonly rol: RolSeguimiento;
  readonly conteo: ConteoDeObservaciones;
  readonly cierreSolicitadoEn: Date | null;
  readonly finalizadaEn: Date | null;
  readonly observaciones: readonly Observacion[];
  readonly pagina: number;
  readonly tamano: number;
  readonly limiteDeAbiertas: number;
}

/** Vista de `C005Seguimiento`: estado, papel, acciones, resumen y la página de observaciones por número. */
export const vistaDeSeguimiento = (s: DatosDeSeguimiento): { [campo: string]: ValorJson } => ({
  contratacionId: s.contratacion.id, estado: s.contratacion.estado, version: s.contratacion.version, rol: s.rol,
  acciones: [...accionesPermitidas(s.contratacion.estado, s.rol, s.conteo, s.limiteDeAbiertas)],
  resumen: { abiertas: s.conteo.abiertas, atendidas: s.conteo.atendidas, resueltas: s.conteo.resueltas, total: s.conteo.total, cierreSolicitadoEn: fecha(s.cierreSolicitadoEn), finalizadaEn: fecha(s.finalizadaEn) },
  total: s.conteo.total, pagina: s.pagina, tamano: s.tamano, elementos: s.observaciones.map(vistaDeObservacion),
});
