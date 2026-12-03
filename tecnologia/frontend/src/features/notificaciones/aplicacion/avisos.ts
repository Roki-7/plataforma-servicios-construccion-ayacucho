import { ErrorApi } from '../../usuarios-acceso/aplicacion/puertos.js';
import { fechaHoraLima } from '../../solicitudes-cotizaciones/aplicacion/cotizacion.js';
import { tiempoRestante } from '../../contrataciones/aplicacion/contratacion.js';
import type { Aviso, FamiliaDeAviso, FiltroDeAvisos } from '../modelos/avisos.js';

export const TAMANO_DE_PAGINA = 20;
export const SONDEO_MS = 60_000;

export const etiquetasFiltro: Record<FiltroDeAvisos, string> = { TODOS: 'Todos', NO_LEIDOS: 'Sin leer' };
export const etiquetasFamilia: Record<FamiliaDeAviso, string> = { SOLICITUD: 'Solicitud', CONTRATACION: 'Contratación', SEGUIMIENTO: 'Seguimiento' };

/** Texto de la insignia de la campana: vacío sin avisos y «99+» desde 100. */
/** El destino de un aviso solo puede ser una ruta interna de la aplicación (`/contrataciones/abc`). Cualquier otra cosa (otro origen, `javascript:`, `//host`) lleva a la bandeja. */
export const enlaceInterno = (enlace: string): string => /^\/(?!\/)[a-z0-9/-]*$/.test(enlace) ? enlace : '/avisos';
export const textoDeContador = (n: number): string => n <= 0 ? '' : n > 99 ? '99+' : String(n);

/** Nombre accesible de la campana: el contador nunca es el único portador del significado. */
export function nombreDeCampana(n: number): string {
  if (n <= 0) return 'Avisos, ninguno sin leer';
  if (n > 99) return 'Avisos, más de 99 sin leer';
  return n === 1 ? 'Avisos, 1 sin leer' : `Avisos, ${n} sin leer`;
}

/** Anuncio para lectores de pantalla cuando llegan avisos nuevos mientras la persona está en la aplicación. */
export const anuncioDeNuevos = (nuevos: number): string => nuevos === 1 ? 'Tienes 1 aviso nuevo.' : `Tienes ${nuevos > 99 ? 'más de 99' : nuevos} avisos nuevos.`;

export const fechaDeAviso = (iso: string): string => fechaHoraLima(iso);

/** Línea del plazo de un aviso que requiere respuesta. Si el plazo ya pasó entre dos consultas, se dice sin inventar una acción. */
export function lineaDePlazo(a: Aviso, ahora: Date = new Date()): string {
  if (!a.requiereRespuesta) return '';
  const vence = new Date(a.requiereRespuesta.venceEn);
  if (vence.getTime() <= ahora.getTime()) return 'El plazo para responder terminó.';
  return `Responde antes del ${fechaDeAviso(a.requiereRespuesta.venceEn)} · quedan ${tiempoRestante(a.requiereRespuesta.venceEn, ahora)}.`;
}

export const mensajeDeVacio = (filtro: FiltroDeAvisos): string => filtro === 'NO_LEIDOS'
  ? 'No tienes avisos sin leer.'
  : 'Aún no tienes avisos. Cuando haya novedades en tus solicitudes y contrataciones, aparecerán aquí.';

/** Mensajes comprensibles por código. No reproduce datos del servidor ni revela si un aviso ajeno existe. */
export function mensajeDeFalloDeAvisos(e: unknown): string {
  if (!(e instanceof ErrorApi)) return 'No se pudieron cargar tus avisos. Inténtalo de nuevo.';
  const porCodigo: Record<string, string> = {
    RECURSO_NO_DISPONIBLE: 'Este aviso ya no está disponible.',
    DATOS_INVALIDOS: 'No se pudo procesar la consulta de avisos. Vuelve a cargar la página.',
    CONFLICTO_CONCURRENTE: 'Otra operación se cruzó con la tuya. Inténtalo de nuevo.',
    NO_AUTENTICADO: 'Tu sesión terminó. Inicia sesión de nuevo para ver tus avisos.',
    DEPENDENCIA_NO_DISPONIBLE: 'No se pudieron cargar tus avisos. Inténtalo de nuevo en unos momentos.',
  };
  return porCodigo[e.codigo] ?? 'No se pudieron cargar tus avisos. Inténtalo de nuevo.';
}

/** Une una página nueva a la lista sin repetir avisos (el cursor ya evita repetidos; esto protege ante una recarga concurrente). */
export function unirPaginas(actual: readonly Aviso[], nueva: readonly Aviso[]): Aviso[] {
  const vistos = new Set(actual.map(a => a.avisoId));
  return [...actual, ...nueva.filter(a => !vistos.has(a.avisoId))];
}
