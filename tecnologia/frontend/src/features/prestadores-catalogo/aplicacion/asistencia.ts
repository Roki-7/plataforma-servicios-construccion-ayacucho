import { ErrorApi } from '../../usuarios-acceso/aplicacion/puertos.js';
import type { Alternativa007, Confirmacion007, Interpretacion007, Resultados007 } from '../modelos/asistencia-007.js';
import { maximoDescripcion007 } from '../modelos/asistencia-007.js';

/** Puerto de la API de asistencia (007). Requiere sesión con perfil cliente; el servidor lo comprueba en cada operación. */
export interface ApiAsistencia {
  interpretar(descripcion: string, clave: string, senal?: AbortSignal): Promise<unknown>;
  confirmar(entrada: Confirmacion007, senal?: AbortSignal): Promise<unknown>;
}

/**
 * Textos de WasiMaki para cada estado. La interfaz no muestra texto producido por el proveedor externo (NFR-702): los estados sin propuesta se
 * representan con estos mensajes, que coinciden con los del servidor.
 */
export const textosAsistencia = {
  avisoEnvio: 'Al pedir una sugerencia, su descripción se envía a un servicio externo de inteligencia artificial. Describa solo el trabajo: no incluya nombres, teléfonos, direcciones exactas, correos ni documentos de identidad.',
  aclaracion: 'Indique qué trabajo necesita: por ejemplo, qué desea construir, reparar o mantener. También puede usar los filtros de búsqueda.',
  sinClasificacion: 'No pudimos sugerir una clasificación del catálogo. Corrija la descripción o use los filtros de búsqueda.',
  privacidad: 'Su descripción parece incluir datos personales. Retírelos y describa solo el trabajo antes de volver a pedir la sugerencia.',
  ejemploCorreccion: 'Por ejemplo: «Reparar una fuga de agua debajo del lavadero de la cocina».',
  limiteEntrada: 'Reduzca la descripción para ajustarla al límite permitido e intente de nuevo.',
  descripcionInvalida: `Escriba una descripción del trabajo de hasta ${maximoDescripcion007} caracteres.`,
  sesion: 'Su sesión terminó. Inicie sesión de nuevo para usar la asistencia; los filtros de búsqueda siguen disponibles.',
  perfil: 'La asistencia requiere el perfil cliente habilitado. Puede seguir usando los filtros de búsqueda.',
  enCurso: 'Ya hay una sugerencia en preparación. Espere unos segundos o continúe con los filtros de búsqueda.',
  noVigente: 'La sugerencia anterior ya no es válida. Solicite una nueva sugerencia.',
  limite: 'Alcanzó el límite de uso de la asistencia por ahora. Continúe con los filtros de búsqueda.',
  noDisponible: 'La asistencia no está disponible en este momento. Continúe con los filtros de búsqueda.',
  criterioNoVigente: 'El criterio sugerido dejó de estar disponible en el catálogo. Revise su descripción o elija los filtros manualmente.',
  plazo: 'La sugerencia está tardando más de lo previsto. Continúe con los filtros de búsqueda; puede volver a pedirla más tarde.',
  noOfrecida: 'La asistencia no está habilitada en este servicio. Continúe con los filtros de búsqueda.',
} as const;

/**
 * Plazo del navegador desde el gesto hasta ofrecer la alternativa manual (NFR-706: ≤ 8 s). Deja margen sobre los 7 s del backend para mostrar el aviso
 * antes de 8 s aunque la red tarde; al vencer, la petición se cancela y una respuesta tardía se descarta.
 */
export const plazoGesto007 = 7500;

/**
 * Indisponibilidad permanente de la asistencia en el servicio (D-706B), distinta de una pausa o un límite transitorios:
 *   - 503 `ASISTENCIA_NO_DISPONIBLE` con `motivo: deshabilitada` (composición 007 sin intérprete);
 *   - 404, o 400 `DATOS_INVALIDOS` sin detalles: el servicio no tiene la operación (composición anterior a la 007). La 007 identifica siempre el campo
 *     en sus 400, y la descripción ya superó la validación local.
 */
export function esAsistenciaNoOfrecida(error: unknown): boolean {
  if (!(error instanceof ErrorApi)) return false;
  if (error.http === 404) return true;
  if (error.http === 503) return error.codigo === 'ASISTENCIA_NO_DISPONIBLE' && error.detalles.some(d => d.motivo === 'deshabilitada');
  return error.http === 400 && error.codigo === 'DATOS_INVALIDOS' && error.detalles.length === 0;
}

/** Validación local equivalente a la del servidor: texto bien formado, sin controles salvo tabulador y saltos de línea, y de 1 a 500 caracteres. */
export function descripcionLocalValida(descripcion: string): boolean {
  if (!descripcion.trim() || [...descripcion].length > maximoDescripcion007) return false;
  for (let i = 0; i < descripcion.length; i++) {
    const c = descripcion.charCodeAt(i);
    if ((c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) || c === 0x7f) return false;
    // Pares sustitutos completos (texto bien formado).
    if (c >= 0xd800 && c <= 0xdbff) { const s = descripcion.charCodeAt(i + 1); if (!(s >= 0xdc00 && s <= 0xdfff)) return false; i++; }
    else if (c >= 0xdc00 && c <= 0xdfff) return false;
  }
  return true;
}

/**
 * Tipos de dato que la persona debe retirar tras un bloqueo de privacidad (CA-IA-13, T035). Son categorías fijas de WasiMaki: la guía nunca repite el valor
 * detectado ni dice cuál de ellas se encontró.
 */
export const datosARetirar007 = ['Nombres y apellidos', 'Teléfonos o números de celular', 'Direcciones exactas', 'Correos electrónicos', 'Documentos de identidad'] as const;

/** Qué conviene hacer después de un aviso: corregir el texto o seguir con los filtros manuales. `guia` muestra la lista de datos a retirar. */
export type AccionAviso = 'corregir' | 'filtros';
export interface AvisoAsistencia { readonly texto: string; readonly accion: AccionAviso; readonly guia?: 'privacidad' }

/** Traduce el error de una petición de interpretación a un aviso comprensible (FR-709, FR-711). Nunca repite lo detectado ni detalles internos. */
export function avisoInterpretacion(error: unknown): AvisoAsistencia {
  if (!(error instanceof ErrorApi)) return { texto: textosAsistencia.noDisponible, accion: 'filtros' };
  switch (error.codigo) {
    case 'DESCRIPCION_REQUIERE_CORRECCION': return { texto: textosAsistencia.privacidad, accion: 'corregir', guia: 'privacidad' };
    case 'LIMITE_ENTRADA_INTERPRETACION': return { texto: textosAsistencia.limiteEntrada, accion: 'corregir' };
    case 'DATOS_INVALIDOS': case 'PROPIEDAD_NO_ADMITIDA': case 'CUERPO_DEMASIADO_GRANDE': return { texto: textosAsistencia.descripcionInvalida, accion: 'corregir' };
    case 'NO_AUTENTICADO': return { texto: textosAsistencia.sesion, accion: 'filtros' };
    case 'SIN_PERMISO': return { texto: textosAsistencia.perfil, accion: 'filtros' };
    case 'INTERPRETACION_EN_CURSO': return { texto: textosAsistencia.enCurso, accion: 'filtros' };
    case 'PROPUESTA_NO_VIGENTE': case 'CLAVE_IDEMPOTENCIA_REUTILIZADA': return { texto: textosAsistencia.noVigente, accion: 'corregir' };
    case 'LIMITE_ASISTENCIA_ALCANZADO': case 'PRESUPUESTO_ASISTENCIA_AGOTADO': return { texto: textosAsistencia.limite, accion: 'filtros' };
    default: return { texto: error.http === 401 ? textosAsistencia.sesion : error.http === 403 ? textosAsistencia.perfil : textosAsistencia.noDisponible, accion: 'filtros' };
  }
}

/** Mensaje de un fallo al aplicar el criterio confirmado. La caducidad del criterio no amplía la búsqueda (CA-IA-06). */
export function mensajeConfirmacion(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.codigo === 'CLASIFICACION_NO_VIGENTE') return textosAsistencia.criterioNoVigente;
    if (error.http === 401) return textosAsistencia.sesion;
    if (error.http === 403) return textosAsistencia.perfil;
  }
  return 'No fue posible aplicar el criterio sugerido. Reintente o use los filtros de búsqueda.';
}
export const esCriterioNoVigente = (error: unknown) => error instanceof ErrorApi && error.codigo === 'CLASIFICACION_NO_VIGENTE';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const claves = (v: Record<string, unknown>, esperadas: readonly string[]) => Object.keys(v).length === esperadas.length && esperadas.every(k => k in v);
const nombreValido = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 120;
const invalida = () => new ErrorApi(503, 'RESPUESTA_INTERPRETACION_INVALIDA', textosAsistencia.noDisponible);

function alternativa(v: unknown): Alternativa007 {
  if (!esObjeto(v) || !claves(v, ['filtro', 'clasificacionId', 'nombre', 'categoriaPadreId', 'nombrePadre'])) throw invalida();
  const { filtro, clasificacionId, nombre, categoriaPadreId, nombrePadre } = v;
  if ((filtro !== 'categoria' && filtro !== 'especialidad') || typeof clasificacionId !== 'string' || !uuid.test(clasificacionId) || !nombreValido(nombre)) throw invalida();
  const sinPadre = categoriaPadreId === null && nombrePadre === null;
  const conPadre = typeof categoriaPadreId === 'string' && uuid.test(categoriaPadreId) && nombreValido(nombrePadre);
  if (!sinPadre && !conPadre) throw invalida();
  return { filtro, clasificacionId, nombre, categoriaPadreId: sinPadre ? null : categoriaPadreId as string, nombrePadre: sinPadre ? null : nombrePadre as string };
}

/**
 * Comprueba la respuesta antes de representarla: solo estados del contrato y alternativas de catálogo, de 1 a 3, únicas por filtro y clasificación.
 * Una respuesta fuera del contrato se trata como asistencia no disponible y la búsqueda manual sigue intacta.
 */
export function leerInterpretacion(v: unknown): Interpretacion007 {
  if (!esObjeto(v)) throw invalida();
  if (v.estado === 'PROPUESTA') {
    if (!claves(v, ['estado', 'alternativas']) || !Array.isArray(v.alternativas) || v.alternativas.length < 1 || v.alternativas.length > 3) throw invalida();
    const alternativas = v.alternativas.map(alternativa);
    if (new Set(alternativas.map(a => `${a.filtro}:${a.clasificacionId}`)).size !== alternativas.length) throw invalida();
    return { estado: 'PROPUESTA', alternativas };
  }
  if ((v.estado === 'ACLARACION_NECESARIA' || v.estado === 'SIN_CLASIFICACION') && claves(v, ['estado', 'mensaje'])) {
    return { estado: v.estado, mensaje: v.estado === 'ACLARACION_NECESARIA' ? textosAsistencia.aclaracion : textosAsistencia.sinClasificacion };
  }
  throw invalida();
}

function leerResultados(v: unknown, tipo: Confirmacion007['tipo']): Resultados007 {
  if (!esObjeto(v) || v.tipo !== tipo || !esObjeto(v.resultados) || !Array.isArray(v.resultados.elementos)
    || ![v.resultados.total, v.resultados.pagina, v.resultados.tamano].every(n => Number.isSafeInteger(n))) {
    throw new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'Respuesta del servidor no válida.');
  }
  return v as unknown as Resultados007;
}

/**
 * Casos de uso de la asistencia. Cada gesto explícito de interpretación lleva su propia clave de idempotencia; la confirmación (y su paginación)
 * es una consulta de solo lectura que no invoca al proveedor.
 */
export class AsistenciaWeb {
  private noOfrecida = false;
  constructor(private readonly api: ApiAsistencia, private readonly nuevaClave: () => string) {}
  /** El servidor confirmó que no ofrece la asistencia: el panel se retira hasta recargar la aplicación, también al navegar o cambiar de sesión. */
  retirar() { this.noOfrecida = true; }
  get retirada() { return this.noOfrecida; }
  async interpretar(descripcion: string, senal?: AbortSignal): Promise<Interpretacion007> {
    return leerInterpretacion(await this.api.interpretar(descripcion.trim(), this.nuevaClave(), senal));
  }
  async confirmar(entrada: Confirmacion007, senal?: AbortSignal): Promise<Resultados007> {
    return leerResultados(await this.api.confirmar(entrada, senal), entrada.tipo);
  }
}

/** Nombre visible de una alternativa con su categoría padre, si la tiene. */
export const nombreAlternativa = (a: Alternativa007) => (a.nombrePadre ? `${a.nombrePadre} › ${a.nombre}` : a.nombre);
export const tipoAlternativa = (a: Alternativa007) => (a.filtro === 'especialidad' ? 'Especialidad' : a.categoriaPadreId ? 'Subcategoría' : 'Categoría');
