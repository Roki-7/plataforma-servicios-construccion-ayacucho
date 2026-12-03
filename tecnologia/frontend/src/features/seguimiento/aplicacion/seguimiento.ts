import { ErrorApi } from '../../usuarios-acceso/aplicacion/puertos.js';
import type { AccionDeSeguimiento, EstadoObservacion, Observacion, ResolucionObservacion, ResumenDeSeguimiento } from '../modelos/seguimiento.js';

/** Mismos límites que el contrato (`C005NuevaObservacion` y `C005Respuesta`): el servidor es quien decide, esto solo guía mientras se escribe. */
export const LONGITUD_MINIMA = 10;
export const LONGITUD_MAXIMA = 1000;
export const TAMANO_DE_PAGINA = 10;

export const etiquetasEstadoObservacion: Record<EstadoObservacion, string> = { ABIERTA: 'Abierta', ATENDIDA: 'Atendida', RESUELTA: 'Resuelta' };
export const etiquetasResolucion: Record<ResolucionObservacion, string> = { CLIENTE: 'Resuelta por el cliente', CONFORMIDAD: 'Resuelta con la conformidad del cliente' };
export const etiquetasAccionSeguimiento: Record<AccionDeSeguimiento, string> = {
  SOLICITAR_CIERRE: 'Solicitar cierre', REGISTRAR_OBSERVACION: 'Registrar observación', ATENDER_OBSERVACION: 'Responder', RESOLVER_OBSERVACION: 'Marcar como resuelta', DAR_CONFORMIDAD: 'Dar conformidad',
};

/** Cuenta caracteres (no unidades UTF-16), tras recortar y unificar saltos de línea, igual que el servidor. */
export const longitudDeTexto = (valor: string) => [...valor.replace(/\r\n?/g, '\n').trim()].length;

/** Mensaje de validación local o `undefined` si el texto puede enviarse. Nunca sustituye la validación del servidor. */
export function validarTexto(valor: string, que: 'observación' | 'respuesta'): string | undefined {
  const n = longitudDeTexto(valor);
  if (n === 0) return `Escribe la ${que}.`;
  if (n < LONGITUD_MINIMA) return `Escribe al menos ${LONGITUD_MINIMA} caracteres (llevas ${n}).`;
  if (n > LONGITUD_MAXIMA) return `La ${que} admite hasta ${LONGITUD_MAXIMA} caracteres (llevas ${n}).`;
  if (/<\s*\/?\s*[a-z!]/i.test(valor)) return 'Escribe solo texto: no se admite marcado HTML.';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(valor)) return 'El texto contiene caracteres no permitidos.';
  return undefined;
}

/** Qué sigue en la revisión, dicho a cada participante a partir del resumen. */
export function explicacionDeSeguimiento(estado: string, rol: 'CLIENTE' | 'PRESTADOR', r: ResumenDeSeguimiento): string {
  const cliente = rol === 'CLIENTE';
  if (estado === 'CONFIRMADA') return cliente ? 'Cuando el prestador termine el trabajo, solicitará el cierre y podrás revisarlo.' : 'Cuando termines el trabajo, solicita el cierre para que el cliente lo revise.';
  if (estado === 'FINALIZADA') return cliente ? 'Diste tu conformidad: la contratación está finalizada y no admite más cambios.' : 'El cliente dio su conformidad: la contratación está finalizada y no admite más cambios.';
  if (estado !== 'CIERRE_SOLICITADO') return '';
  if (cliente) {
    if (r.abiertas > 0) return `Hay ${r.abiertas === 1 ? '1 observación abierta' : `${r.abiertas} observaciones abiertas`}: espera la respuesta del prestador antes de dar tu conformidad.`;
    if (r.atendidas > 0) return `El prestador atendió ${r.atendidas === 1 ? '1 observación' : `${r.atendidas} observaciones`}. Revísalas: puedes marcarlas como resueltas, registrar otra observación o dar tu conformidad.`;
    return 'Revisa el trabajo. Si todo está bien, da tu conformidad para finalizar; si algo falta, registra una observación.';
  }
  if (r.abiertas > 0) return `El cliente registró ${r.abiertas === 1 ? '1 observación' : `${r.abiertas} observaciones`} que debes atender.`;
  return 'Esperando la revisión del cliente. Solo él puede dar la conformidad: no hay cierre automático.';
}

export interface FalloDeSeguimiento { mensaje: string; recargar: boolean; motivos: string[] }

/** Mensajes comprensibles por código. No reproduce datos del servidor ni revela si un recurso ajeno existe. */
export function falloDeSeguimiento(e: unknown): FalloDeSeguimiento {
  const base: FalloDeSeguimiento = { mensaje: e instanceof Error ? e.message : 'No se pudo completar la operación.', recargar: false, motivos: [] };
  if (!(e instanceof ErrorApi)) return base;
  const motivos = e.detalles.map(d => d.motivo);
  const porCodigo: Record<string, [string, boolean]> = {
    VERSION_DESACTUALIZADA: ['La contratación o la observación cambió desde que la abriste. Vuelve a cargarla para ver lo vigente.', true],
    ESTADO_INCOMPATIBLE: ['El estado de la contratación cambió y esta acción ya no corresponde. Vuelve a cargarla.', true],
    OBSERVACIONES_ABIERTAS: ['Hay observaciones abiertas. Espera la respuesta del prestador antes de dar tu conformidad.', true],
    OBSERVACION_NO_ABIERTA: ['Esta observación ya fue atendida.', true],
    OBSERVACION_NO_ATENDIDA: ['Esta observación todavía no tiene respuesta o ya está resuelta.', true],
    LIMITE_DE_OBSERVACIONES: ['Hay demasiadas observaciones abiertas. Espera a que el prestador atienda algunas antes de registrar otra.', true],
    DATOS_INVALIDOS: ['Revisa el texto: ' + (motivos[0] ?? 'no cumple las condiciones.'), false],
    CONFLICTO_CONCURRENTE: ['Otra operación se cruzó con la tuya. Vuelve a cargar e inténtalo de nuevo.', true],
    CLAVE_IDEMPOTENCIA_REUTILIZADA: ['No se pudo reintentar esa operación. Vuelve a cargar e inténtalo de nuevo.', true],
    RECURSO_NO_DISPONIBLE: ['Esta contratación no está disponible. Puede haber cambiado o no corresponderte.', true],
    SIN_PERMISO: ['Tu cuenta no puede hacer esto en esta contratación.', false],
    DEPENDENCIA_NO_DISPONIBLE: ['No se pudo completar la operación. Inténtalo de nuevo en unos momentos.', false],
  };
  const [mensaje, recargar] = porCodigo[e.codigo] ?? [e.message, false];
  return { mensaje, recargar, motivos: e.codigo === 'DATOS_INVALIDOS' ? [] : motivos };
}

/** Aviso de resultado de cada acción, para el anuncio a lectores de pantalla. */
export const resultadoDeSeguimiento: Record<AccionDeSeguimiento, string> = {
  SOLICITAR_CIERRE: 'Solicitaste el cierre. Ahora el cliente revisará el trabajo.',
  REGISTRAR_OBSERVACION: 'Registraste la observación. El prestador deberá atenderla.',
  ATENDER_OBSERVACION: 'Respondiste la observación. El cliente la revisará.',
  RESOLVER_OBSERVACION: 'Marcaste la observación como resuelta.',
  DAR_CONFORMIDAD: 'Diste tu conformidad. La contratación quedó finalizada.',
};

/** Orden en que se muestran las observaciones: por número, tal como las entrega el servidor. */
export const ordenarObservaciones = (lista: readonly Observacion[]) => [...lista].sort((a, b) => a.numero - b.numero);
