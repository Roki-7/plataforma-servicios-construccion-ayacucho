import { dependenciaNoDisponible, ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import { esperaExternaMaximaMs007, PlazoInterpretacion007 } from './plazos-interpretacion-007.js';
import {
  type AdmisionAsistencia007, type CandidataVocabulario007, type CatalogoVigente007, type ComprobacionPrivacidad007, type Descriptor007,
  type InterpreteNecesidad007, type Propuesta007, type MetricasAsistencia007, type ResolverClasificaciones007, type ResultadoIntento007,
  type ResultadoMetrica007, SaturacionProveedor007, type SenalCircuito007,
} from './puertos/asistencia-ia.js';
import { maximoAlternativas007 } from './resolver-clasificaciones-asistidas.js';
import { comprobarCotaEntrada, cotaAdmitida007, validarTextoAsistido } from './validar-descripcion-asistida.js';
import { enVocabulario007, seleccionarVocabulario007 } from './vocabulario-asistido-007.js';

/** Mensajes controlados por WasiMaki. Nunca se muestra texto generado por el proveedor. */
export const mensajes007 = {
  aclaracion: 'Indique qué trabajo necesita: por ejemplo, qué desea construir, reparar o mantener. También puede usar los filtros de búsqueda.',
  sinClasificacion: 'No pudimos sugerir una clasificación del catálogo. Corrija la descripción o use los filtros de búsqueda.',
} as const;

/** Espera máxima al proveedor (D-704), siempre subordinada al plazo restante de `PlazoInterpretacion007`. */
export const esperaExternaMs007 = esperaExternaMaximaMs007;
/** Tamaño máximo admitido de la salida serializada del intérprete. Una salida mayor se considera excesiva y se descarta. */
const maximoSalidaBytes = 2048;
const maximoNombre = 120;

type SalidaValidada =
  | { readonly estado: 'PROPUESTA'; readonly descriptores: readonly Descriptor007[] }
  | { readonly estado: 'ACLARACION_NECESARIA' | 'SIN_CLASIFICACION' };

const objetoPlano = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v));
const clavesExactas = (o: Record<string, unknown>, requeridas: readonly string[], opcionales: readonly string[] = []) =>
  requeridas.every(k => Object.hasOwn(o, k)) && Object.keys(o).every(k => requeridas.includes(k) || opcionales.includes(k));
/** Nombre breve en texto plano: sin controles, marcado, enlaces ni direcciones de red. */
function nombreBreve(v: unknown): string | undefined {
  if (typeof v !== 'string' || !v.isWellFormed()) return undefined;
  const t = v.normalize('NFC').trim();
  if (!t || [...t].length > maximoNombre) return undefined;
  if (/[\p{Cc}\p{Cf}<>{}[\]\\`]/u.test(t) || /(?:[a-z][a-z0-9+.-]*:\/\/|www\.|\.(?:com|net|org|pe|io)\b|@)/iu.test(t)) return undefined;
  return t;
}

/**
 * Contrato estricto de salida del intérprete. Admite solo `PROPUESTA` con 1 a 3 sugerencias `{filtro, nombre, padre?}`, `ACLARACION_NECESARIA` o
 * `SIN_CLASIFICACION`, sin campos adicionales. Cualquier otra forma (truncada, excesiva, con acciones, enlaces, filtros ajenos o datos de oferta) es inválida.
 */
export function validarSalidaInterprete(salida: unknown): SalidaValidada | null {
  let serializada: string | undefined;
  try { serializada = JSON.stringify(salida); } catch { return null; }
  if (serializada === undefined || new TextEncoder().encode(serializada).length > maximoSalidaBytes || !objetoPlano(salida)) return null;
  if (salida['estado'] === 'ACLARACION_NECESARIA' || salida['estado'] === 'SIN_CLASIFICACION') {
    return clavesExactas(salida, ['estado']) ? { estado: salida['estado'] } : null;
  }
  if (salida['estado'] !== 'PROPUESTA' || !clavesExactas(salida, ['estado', 'sugerencias'])) return null;
  const sugerencias = salida['sugerencias'];
  if (!Array.isArray(sugerencias) || sugerencias.length < 1 || sugerencias.length > maximoAlternativas007) return null;
  const descriptores: Descriptor007[] = [];
  for (const s of sugerencias) {
    if (!objetoPlano(s) || !clavesExactas(s, ['filtro', 'nombre'], ['padre'])) return null;
    if (s['filtro'] !== 'categoria' && s['filtro'] !== 'especialidad') return null;
    const nombre = nombreBreve(s['nombre']);
    const padre = s['padre'] === undefined ? undefined : nombreBreve(s['padre']);
    if (!nombre || (s['padre'] !== undefined && !padre)) return null;
    descriptores.push({ filtro: s['filtro'], nombre, ...(padre ? { padre } : {}) });
  }
  return { estado: 'PROPUESTA', descriptores };
}

const noDisponible = () => new ErrorAplicacion(503, 'ASISTENCIA_NO_DISPONIBLE', 'La asistencia no está disponible por ahora. Puede continuar con los filtros de búsqueda.');
const invalida = () => new ErrorAplicacion(503, 'RESPUESTA_INTERPRETACION_INVALIDA', 'No fue posible interpretar la descripción. Puede continuar con los filtros de búsqueda.');
const noVigente = () => new ErrorAplicacion(409, 'PROPUESTA_NO_VIGENTE', 'La propuesta anterior ya no está vigente. Solicite una nueva interpretación.');

export interface DependenciasInterpretacion007 {
  readonly interprete: InterpreteNecesidad007;
  readonly admision: AdmisionAsistencia007;
  readonly resolver: ResolverClasificaciones007;
  readonly privacidad: ComprobacionPrivacidad007;
  readonly esperaExternaMs?: number;
  /** Fábrica del plazo backend (7 s por defecto). Las pruebas la sustituyen por un reloj controlable. */
  readonly nuevoPlazo?: () => PlazoInterpretacion007;
  /** Métricas seguras (T034). Opcionales: sin colector la interpretación no cambia. */
  readonly metricas?: MetricasAsistencia007;
  /**
   * Catálogo vigente para el vocabulario cerrado (decisión I-4, opción A). Con él, el intérprete recibe la lista de nombres oficiales seleccionada por
   * `seleccionarVocabulario007` y la salida se descarta si propone algo fuera de esa lista.
   */
  readonly vocabulario?: CatalogoVigente007;
}

/** Estado de una solicitud para su métrica: si hubo envío y el desenlace decidido dentro del flujo. */
interface Traza007 { enviado: boolean; resultado?: ResultadoMetrica007 }

/** Desenlace por defecto a partir del error público, cuando el flujo no lo fijó. */
function resultadoDeError(error: unknown, traza: Traza007): ResultadoMetrica007 {
  if (traza.resultado) return traza.resultado;
  if (!(error instanceof ErrorAplicacion)) return 'indisponible';
  switch (error.codigo) {
    case 'DESCRIPCION_REQUIERE_CORRECCION': return 'bloqueo_privacidad';
    case 'LIMITE_ENTRADA_INTERPRETACION': return 'bloqueo_tokens';
    case 'LIMITE_ASISTENCIA_ALCANZADO': return 'bloqueo_limite';
    case 'PRESUPUESTO_ASISTENCIA_AGOTADO': return 'bloqueo_presupuesto';
    case 'RESPUESTA_INTERPRETACION_INVALIDA': return 'salida_invalida';
    case 'CLAVE_IDEMPOTENCIA_REUTILIZADA': case 'INTERPRETACION_EN_CURSO': case 'PROPUESTA_NO_VIGENTE': return 'clave_en_uso';
    default: return error.http === 400 ? 'bloqueo_entrada' : 'indisponible';
  }
}
const resultadoDePropuesta = (p: Propuesta007): ResultadoMetrica007 =>
  p.estado === 'PROPUESTA' ? 'propuesta' : p.estado === 'ACLARACION_NECESARIA' ? 'aclaracion' : 'sin_clasificacion';

/** Corte local de la espera externa. Distingue el plazo agotado de los errores del proveedor sin exponer detalles. */
class PlazoAgotado007 extends Error {}

/**
 * Caso de uso de interpretación (FR-701 a FR-705). Valida entrada, privacidad y cota de tokens antes de admitir; reserva en el control duradero; realiza como
 * máximo una llamada al intérprete; valida la salida con el contrato estricto y resuelve las alternativas contra el catálogo vigente. Nunca consulta la oferta.
 */
export class InterpretarBusqueda {
  private readonly espera: number;
  constructor(private readonly d: DependenciasInterpretacion007) {
    this.espera = d.esperaExternaMs ?? esperaExternaMs007;
    if (!Number.isSafeInteger(this.espera) || this.espera < 1 || this.espera > esperaExternaMs007) throw new Error('Espera externa de la asistencia no válida.');
  }

  /** Inicia el plazo backend. El controlador lo llama al recibir la solicitud, antes de autorizar, para que todo el tratamiento cuente. */
  iniciarPlazo(): PlazoInterpretacion007 {
    return this.d.nuevoPlazo ? this.d.nuevoPlazo() : new PlazoInterpretacion007();
  }

  async ejecutar(cuentaId: string, clave: string, entrada: unknown, plazo = this.iniciarPlazo()): Promise<Propuesta007> {
    const inicio = performance.now();
    const traza: Traza007 = { enviado: false };
    const medir = (resultado: ResultadoMetrica007) => {
      try { this.d.metricas?.registrar({ resultado, enviado: traza.enviado, duracionMs: performance.now() - inicio }); } catch { /* sin efecto en la respuesta */ }
    };
    try {
      const propuesta = await this.procesar(cuentaId, clave, entrada, plazo, traza);
      medir(traza.resultado ?? resultadoDePropuesta(propuesta));
      return propuesta;
    } catch (error) { medir(resultadoDeError(error, traza)); throw error; }
  }

  private async procesar(cuentaId: string, clave: string, entrada: unknown, plazo: PlazoInterpretacion007, traza: Traza007): Promise<Propuesta007> {
    const texto = validarTextoAsistido(entrada, this.d.privacidad);
    const vocabulario = await this.prepararVocabulario(texto, traza);
    const decision = await this.d.admision.admitir(cuentaId, clave, texto);
    switch (decision.tipo) {
      case 'replay': traza.resultado = 'repeticion'; return this.reproducir(decision.resultado);
      case 'conflicto': throw new ErrorAplicacion(409, 'CLAVE_IDEMPOTENCIA_REUTILIZADA', 'La clave ya se usó con otra descripción.');
      case 'en_curso': throw new ErrorAplicacion(409, 'INTERPRETACION_EN_CURSO', 'La interpretación anterior sigue en curso.');
      case 'vencida': throw noVigente();
      case 'limite': throw new ErrorAplicacion(429, 'LIMITE_ASISTENCIA_ALCANZADO', 'Alcanzó el límite de asistencia. Puede continuar con los filtros de búsqueda.', [],
        decision.reintentarEnMs === undefined ? undefined : Math.max(1, Math.ceil(decision.reintentarEnMs / 1000)));
      case 'presupuesto': throw new ErrorAplicacion(429, 'PRESUPUESTO_ASISTENCIA_AGOTADO', 'La asistencia alcanzó su límite de uso. Puede continuar con los filtros de búsqueda.');
      case 'indisponible': traza.resultado = 'bloqueo_pausa'; throw noDisponible();
      case 'reservada': return this.interpretar(decision.id, texto, plazo, traza, vocabulario);
    }
  }

  /**
   * Cota de tokens y vocabulario cerrado, antes de admitir: un rechazo aquí no reserva cuota ni llama al intérprete. Sin catálogo configurado se aplica la
   * cota del texto como antes. Si el texto cabe pero ningún vocabulario apto cabe, la asistencia no está disponible (503) y sigue la búsqueda manual.
   */
  private async prepararVocabulario(texto: string, traza: Traza007): Promise<readonly CandidataVocabulario007[] | undefined> {
    const cota = (v?: readonly CandidataVocabulario007[]) => this.d.interprete.cotaEntrada(texto, v);
    if (!this.d.vocabulario) { comprobarCotaEntrada(cota()); return undefined; }
    const seleccion = seleccionarVocabulario007(await this.d.vocabulario.vigentes(), cota);
    if (seleccion) return seleccion.vocabulario;
    // Sin vocabulario apto. Si la causa es la longitud del texto (las instrucciones caben solas, con el texto no), se pide reducirlo (422).
    const causaTexto = !cotaAdmitida007(cota([])) && cotaAdmitida007(this.d.interprete.cotaEntrada('', []));
    if (causaTexto) comprobarCotaEntrada(cota([]));
    traza.resultado = 'indisponible';
    throw noDisponible();
  }

  private async reproducir(resultado: ResultadoIntento007): Promise<Propuesta007> {
    if (resultado.tipo !== 'propuesta') throw resultado.tipo === 'invalida' ? invalida() : noDisponible();
    if (resultado.propuesta.estado !== 'PROPUESTA') return resultado.propuesta;
    const vigentes = await this.d.resolver.revalidar(resultado.propuesta.alternativas);
    if (!vigentes) throw noVigente();
    return { estado: 'PROPUESTA', alternativas: vigentes };
  }

  /**
   * Un único envío por solicitud explícita, sin reintentos. Sin tiempo útil se abandona la reserva sin despachar. El temporizador cubre el despacho y la
   * espera externa (≤ 5 s dentro del plazo restante) y corta aunque el adaptador ignore la cancelación. Señales del circuito: salida conforme → éxito (aunque
   * falle después la resolución local); error, plazo agotado o salida inválida → fallo; 429 del proveedor → saturación.
   */
  private async interpretar(id: string, texto: string, plazo: PlazoInterpretacion007, traza: Traza007,
    vocabulario?: readonly CandidataVocabulario007[]): Promise<Propuesta007> {
    const espera = plazo.esperaExternaMs(this.espera);
    if (espera === null) { await this.abandonar(id); throw noDisponible(); }
    const control = new AbortController();
    const corte = new Promise<never>((_, rechazar) => {
      control.signal.addEventListener('abort', () => rechazar(new PlazoAgotado007()), { once: true });
    });
    void corte.catch(() => undefined);
    const temporizador = setTimeout(() => control.abort(), espera);
    temporizador.unref();
    let salida: unknown;
    try {
      salida = await Promise.race([this.despacharYEsperar(id, texto, espera, control.signal, traza, vocabulario), corte]);
    } catch (error) {
      if (error instanceof ErrorAplicacion) throw error;
      if (error instanceof SaturacionProveedor007) traza.resultado = 'saturacion';
      await this.cerrar(id, { tipo: 'indisponible' }, error instanceof SaturacionProveedor007 ? { saturacion: error.esperaMs } : 'fallo');
      throw noDisponible();
    } finally { clearTimeout(temporizador); }
    const validada = validarSalidaInterprete(salida);
    if (!validada) { await this.cerrar(id, { tipo: 'invalida' }, 'fallo'); throw invalida(); }
    // Lista cerrada: lo que no se ofreció se descarta antes de resolver contra los identificadores oficiales vigentes.
    const acotada: SalidaValidada = validada.estado === 'PROPUESTA' && vocabulario
      ? { estado: 'PROPUESTA', descriptores: validada.descriptores.filter(d => enVocabulario007(d, vocabulario)) }
      : validada;
    let propuesta: Propuesta007;
    try { propuesta = await this.proponer(acotada); }
    catch { await this.cerrar(id, { tipo: 'indisponible' }, 'exito'); throw dependenciaNoDisponible(); }
    await this.cerrar(id, { tipo: 'propuesta', propuesta }, 'exito');
    return propuesta;
  }

  private async despacharYEsperar(id: string, texto: string, espera: number, signal: AbortSignal, traza: Traza007,
    vocabulario?: readonly CandidataVocabulario007[]): Promise<unknown> {
    const envio = await this.d.admision.despachar(id, () => this.d.interprete.interpretar(texto, { plazoMs: espera, signal, ...(vocabulario ? { vocabulario } : {}) }));
    if (!envio.enviado) { traza.resultado = 'bloqueo_pausa'; throw noDisponible(); }
    traza.enviado = true;
    return envio.resultado;
  }

  private async proponer(salida: SalidaValidada): Promise<Propuesta007> {
    if (salida.estado !== 'PROPUESTA') {
      return salida.estado === 'ACLARACION_NECESARIA' ? { estado: salida.estado, mensaje: mensajes007.aclaracion } : { estado: salida.estado, mensaje: mensajes007.sinClasificacion };
    }
    if (salida.descriptores.length === 0) return { estado: 'SIN_CLASIFICACION', mensaje: mensajes007.sinClasificacion };
    const alternativas = await this.d.resolver.resolver(salida.descriptores);
    return alternativas.length ? { estado: 'PROPUESTA', alternativas } : { estado: 'SIN_CLASIFICACION', mensaje: mensajes007.sinClasificacion };
  }

  /** El cierre conserva la contabilidad aunque falle: el intento enviado ya cuenta, su clave queda consumida y el resultado es incierto. */
  private async cerrar(id: string, resultado: ResultadoIntento007, senal: SenalCircuito007): Promise<void> {
    try { await this.d.admision.finalizar(id, resultado, senal); } catch { /* el intento sigue contabilizado como enviado */ }
  }

  /** Sin plazo útil la reserva se cierra sin envío. Si el abandono falla, la reserva vence sin despacharse y no se reutiliza la clave. */
  private async abandonar(id: string): Promise<void> {
    try { await this.d.admision.abandonar(id); } catch { /* la reserva vence por su ventana de despacho */ }
  }
}
