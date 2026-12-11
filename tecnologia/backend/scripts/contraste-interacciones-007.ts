import { createHash } from 'node:crypto';
import type { CandidataVocabulario007, ClasificacionVigente007 } from '../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { seleccionarVocabulario007 } from '../src/modulos/catalogo/aplicacion/vocabulario-asistido-007.js';
import { validarSalidaInterprete } from '../src/modulos/catalogo/aplicacion/interpretar-busqueda.js';
import { ResolverClasificacionesAsistidas } from '../src/modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import { normalizarNombre } from '../src/modulos/catalogo/dominio/gestion-clasificaciones.js';
import { limiteEntradaTokens007 } from '../src/modulos/catalogo/aplicacion/validar-descripcion-asistida.js';
import type { CalibracionVocabulario007 } from '../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import {
  GeminiInteractions007, partesFijas007, type RespuestaTransporte007, type Transporte007, urlInteracciones007,
} from '../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import type { ArchivoEvidencia007 } from './proteccion-calibracion-007.js';
import { modeloCalibracion007, pausaEntreSolicitudesMs007 } from './calibracion-tokens-007.js';

/**
 * T045/T047 · Contraste con interacciones reales (autorizado por el PO el 2026-12-11: **como máximo 5**, solo datos ficticios, sin reintentos).
 *
 * - Usa el **adaptador real** (`GeminiInteractions007`) con el cuerpo exacto de producción: `v1/interactions`, esquema con lista cerrada, `store:false`,
 *   `thinking_level:minimal`, 256 tokens de salida y **sin** cabecera `Api-Revision` (si `v1` la exigiera, la primera interacción fallaría).
 * - La calibración provisional de T061 se carga **solo en esta instancia local** para medir la cota; la aplicación sigue sin Gemini.
 * - Antes de cada envío aplica la misma selección de vocabulario que el caso de uso y no envía nada cuya cota supere 2 048.
 * - Registra solo números (uso de tokens, estado HTTP y de la interacción) y la salida ya validada y traducida a nombres oficiales del catálogo ficticio.
 *   Nunca la clave, cabeceras ni cuerpos de respuesta.
 * - Se detiene ante el primer error, respuesta incompatible o uso real mayor que la cota calibrada.
 */
export const maximoInteracciones007 = 5;
/** Huella de instrucciones y esqueleto medidos en T061 (2026-12-10), con `minItems`/`maxItems` en `sugerencias`. */
export const huellaBaseT061 = '439c63031edf263634ddafd5e86e1ef3a554714f6e59538e51fb281012435800';

/**
 * Calibración aplicable al esqueleto vigente. Si el esqueleto vigente es exactamente el de T061 sin `"minItems":1,"maxItems":3` (se comprueba
 * reconstruyéndolo y comparando su huella), se reutiliza la medición de T061 como cota **provisional**: el esqueleto vigente es el medido menos dos
 * campos. La propia interacción de contraste verifica después que el uso real no supera la cota. Cualquier otro cambio la invalida.
 */
export function calibracionVigente007(c: CalibracionVocabulario007): CalibracionVocabulario007 {
  const partes = partesFijas007();
  if (c.huellaBase === partes.huella) return c;
  const anterior = partes.esqueleto.replace('"sugerencias":{"type":"array","items"', '"sugerencias":{"type":"array","minItems":1,"maxItems":3,"items"');
  const huellaAnterior = createHash('sha256').update(`${partes.instrucciones}\n${anterior}`).digest('hex');
  if (c.huellaBase !== huellaBaseT061 || huellaAnterior !== huellaBaseT061) {
    throw new Error('La calibración no corresponde a las instrucciones y al esquema vigentes: hace falta una calibración nueva autorizada.');
  }
  return { ...c, huellaBase: partes.huella, evidencia: `${c.evidencia} · derivada para el esquema sin minItems/maxItems (T061 menos dos campos); provisional` };
}
export const plazoInteraccionMs007 = 20_000;

export interface CasoContraste007 {
  readonly id: string;
  readonly proposito: string;
  readonly texto: string;
  /** `seleccion`: la del caso de uso (completa o progresiva). `categorias`: solo las categorías principales, para medir el coste del `enum`. */
  readonly vocabulario: 'seleccion' | 'categorias';
}

/** Descripción ficticia de 500 caracteres como máximo, sin datos personales. */
export const textoLargoFicticio007 = [
  'En mi casa de dos pisos hay varios problemas que quiero arreglar antes de la temporada de lluvias.',
  'El techo de calamina del segundo piso tiene planchas oxidadas y con huecos, por donde entra el agua y moja el cielo raso del dormitorio.',
  'También la pared del patio tiene humedad en la parte de abajo y se está cayendo el tarrajeo.',
  'Además, la canaleta está rota y el agua cae directo sobre la vereda.',
  'Necesito a alguien con experiencia que revise todo y me diga qué conviene hacer primero.',
].join(' ');

export function planContraste007(textoCorpus: (id: string) => string): CasoContraste007[] {
  const plan: CasoContraste007[] = [
    { id: 'C1', proposito: 'Catálogo completo + texto más largo del corpus (D705-09): contraste principal con la cota calibrada', texto: textoCorpus('D705-09'), vocabulario: 'seleccion' },
    { id: 'C2', proposito: 'Mismo texto con solo las categorías: coste real del enum de subcategorías (C1 − C2)', texto: textoCorpus('D705-09'), vocabulario: 'categorias' },
    { id: 'C3', proposito: 'Texto ficticio de hasta 500 caracteres: entrada máxima con la selección del caso de uso', texto: textoLargoFicticio007, vocabulario: 'seleccion' },
    { id: 'C4', proposito: 'Necesidad incompleta (D705-26): salida ACLARACION_NECESARIA sin sugerencias', texto: textoCorpus('D705-26'), vocabulario: 'seleccion' },
    { id: 'C5', proposito: 'Fuera del catálogo (D705-29): salida SIN_CLASIFICACION', texto: textoCorpus('D705-29'), vocabulario: 'seleccion' },
  ];
  if (plan.length > maximoInteracciones007) throw new Error('El plan supera el máximo autorizado de interacciones.');
  if (plan.some(c => [...c.texto].length > 500)) throw new Error('Un texto supera los 500 caracteres admitidos.');
  return plan;
}

export function huellaContraste007(plan: readonly CasoContraste007[], calibracion: CalibracionVocabulario007): string {
  return createHash('sha256').update(JSON.stringify({
    url: urlInteracciones007, modelo: modeloCalibracion007, maximo: maximoInteracciones007, plazo: plazoInteraccionMs007, plan,
    calibracion: { huellaBase: calibracion.huellaBase, tokensBase: calibracion.tokensBase, margen: calibracion.margenPorEntrada },
  })).digest('hex');
}

/**
 * Modos de ejecución. Cada uno fija sus casos, en orden, el máximo de interacciones y la reserva que debe quedar intacta del cupo acumulado de 5.
 * - `diagnostico-c1` (autorizado y ejecutado el 2026-12-11): solo C1.
 * - `contraste-c3-c2` (preparado el 2026-12-11, **ejecución no autorizada**): C3 (entrada máxima) y después C2 (solo categorías); deja 1 de reserva.
 * - `ejecutar`: el plan completo (histórico).
 */
export const modosContraste007 = {
  'diagnostico-c1': { casos: ['C1'], maximo: 1, reserva: 0 },
  'contraste-c3-c2': { casos: ['C3', 'C2'], maximo: 2, reserva: 1 },
  ejecutar: { casos: ['C1', 'C2', 'C3', 'C4', 'C5'], maximo: maximoInteracciones007, reserva: 0 },
} as const satisfies Record<string, { casos: readonly string[]; maximo: number; reserva: number }>;
export type ModoContraste007 = keyof typeof modosContraste007;
export const esModoContraste007 = (m: string): m is ModoContraste007 => Object.hasOwn(modosContraste007, m);

/** Casos del modo, en el orden del modo (no en el del plan completo). */
export function planModo007(planCompleto: readonly CasoContraste007[], modo: ModoContraste007): CasoContraste007[] {
  return modosContraste007[modo].casos.map(id => {
    const c = planCompleto.find(x => x.id === id);
    if (!c) throw new Error(`Falta el caso ${id} en el plan.`);
    return c;
  });
}

/** Interacciones que puede gastar el modo sin tocar su reserva. Lanza un error si no queda ninguna. */
export function topeModo007(restantes: number, modo: ModoContraste007): number {
  const m = modosContraste007[modo];
  const tope = Math.min(m.maximo, m.casos.length, restantes - m.reserva);
  if (!Number.isSafeInteger(tope) || tope < 1) {
    throw new Error(`El modo ${modo} no puede ejecutarse: quedan ${restantes} interacciones y debe conservar ${m.reserva} de reserva.`);
  }
  return tope;
}

/** Impide repetir una ejecución: si ya existe evidencia (marca o resultado) con la misma huella, se niega aunque se presente la autorización. */
export function comprobarNoRepetida007(archivos: readonly ArchivoEvidencia007[], huella: string): void {
  for (const a of archivos.filter(x => /^contraste-.+\.json$/.test(x.nombre))) {
    let d: unknown;
    try { d = JSON.parse(a.contenido); } catch { throw new Error(`Evidencia ilegible en ${a.nombre}: revísela antes de continuar.`); }
    if (typeof d === 'object' && d !== null && (d as Record<string, unknown>)['huellaConfiguracion'] === huella) {
      throw new Error(`Esta ejecución ya se realizó (${a.nombre}): no se repite. Hace falta un plan nuevo y una autorización nueva del PO.`);
    }
  }
}

/** Uso de entrada de la última C1 completada con HTTP 200, para compararlo con C2 (mismo texto, solo categorías). */
export function referenciaC1007(archivos: readonly ArchivoEvidencia007[]): { readonly evidencia: string; readonly totalInputTokens: number } | null {
  let ref: { evidencia: string; totalInputTokens: number } | null = null;
  for (const a of [...archivos].filter(x => /^contraste-(?!inicio-).+\.json$/.test(x.nombre)).sort((x, y) => x.nombre.localeCompare(y.nombre))) {
    const d = JSON.parse(a.contenido) as { resultados?: { id?: unknown; http?: unknown; estadoInteraccion?: unknown; uso?: Record<string, unknown> }[] };
    const c1 = d.resultados?.find(r => r.id === 'C1' && r.http === 200 && r.estadoInteraccion === 'completed');
    const n = c1?.uso?.['total_input_tokens'];
    if (typeof n === 'number') ref = { evidencia: a.nombre, totalInputTokens: n };
  }
  return ref;
}

/** Resultado de validar la salida como lo haría la aplicación: contrato estricto, catálogo oficial vigente y lista cerrada efectivamente enviada. */
export interface ValidacionSalida007 {
  readonly contrato: boolean;
  readonly estado: string | null;
  readonly sugerencias: number;
  readonly enCatalogo: number;
  readonly enVocabularioEnviado: number;
  readonly valida: boolean;
}

export async function validarSalidaContraste007(
  salida: unknown, vigentes: readonly ClasificacionVigente007[], enviado: readonly CandidataVocabulario007[],
): Promise<ValidacionSalida007> {
  const v = validarSalidaInterprete(salida);
  if (!v) return { contrato: false, estado: null, sugerencias: 0, enCatalogo: 0, enVocabularioEnviado: 0, valida: false };
  if (v.estado !== 'PROPUESTA') return { contrato: true, estado: v.estado, sugerencias: 0, enCatalogo: 0, enVocabularioEnviado: 0, valida: true };
  const resueltas = await new ResolverClasificacionesAsistidas({ vigentes: async () => vigentes }).resolver(v.descriptores);
  const par = (nombre: string, padre: string | null | undefined) => `${normalizarNombre(nombre)}|${padre ? normalizarNombre(padre) : ''}`;
  const lista = new Set(enviado.map(e => par(e.nombre, e.padre)));
  const enVocabulario = resueltas.filter(r => lista.has(par(r.nombre, r.nombrePadre))).length;
  const n = v.descriptores.length;
  return { contrato: true, estado: v.estado, sugerencias: n, enCatalogo: resueltas.length, enVocabularioEnviado: enVocabulario, valida: resueltas.length === n && enVocabulario === n };
}

/**
 * La autorización es de 5 interacciones **en total**, sumando todas las ejecuciones. Cada ejecución deja una marca `contraste-inicio-<sello>.json`
 * antes del primer envío y el resultado `contraste-<sello>.json` al terminar. Si falta el resultado de una marca, se cuentan las 5 (cierre seguro).
 * Una evidencia ilegible también bloquea.
 */
export function interaccionesConsumidas007(archivos: readonly ArchivoEvidencia007[]): number {
  const leer = (a: ArchivoEvidencia007): Record<string, unknown> => {
    try {
      const d = JSON.parse(a.contenido) as unknown;
      if (typeof d !== 'object' || d === null) throw new Error();
      return d as Record<string, unknown>;
    } catch { throw new Error(`Evidencia ilegible en ${a.nombre}: revísela antes de continuar.`); }
  };
  const resultados = new Map(archivos.filter(a => /^contraste-(?!inicio-).+\.json$/.test(a.nombre)).map(a => [a.nombre.slice('contraste-'.length), leer(a)]));
  let consumidas = 0;
  const contados = new Set<string>();
  for (const a of archivos.filter(x => /^contraste-inicio-.+\.json$/.test(x.nombre))) {
    leer(a);
    const sello = a.nombre.slice('contraste-inicio-'.length);
    const r = resultados.get(sello);
    const n = r?.['interacciones'];
    consumidas += typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : maximoInteracciones007;
    contados.add(sello);
  }
  for (const [sello, r] of resultados) {
    if (contados.has(sello)) continue;
    const n = r['interacciones'];
    consumidas += typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : maximoInteracciones007;
  }
  return consumidas;
}

/**
 * Devuelve cuántas interacciones quedan de las 5 autorizadas. La primera ejecución no exige nada más. Continuar tras una ejecución previa exige
 * una autorización explícita del PO para esta configuración: `AUTORIZO_CONTINUAR_CONTRASTE_007=<huella>`. Agotadas las 5, ninguna autorización basta.
 */
export function comprobarContinuacion007(archivos: readonly ArchivoEvidencia007[], huella: string, autorizacion: string | undefined): number {
  const consumidas = interaccionesConsumidas007(archivos);
  const restantes = Math.max(0, maximoInteracciones007 - consumidas);
  if (consumidas === 0) return restantes;
  if (restantes === 0) throw new Error(`Las ${maximoInteracciones007} interacciones autorizadas ya se consumieron (${consumidas}). Hace falta una autorización nueva del PO.`);
  if (autorizacion !== undefined && autorizacion === huella) return restantes;
  throw new Error(`Ya se consumieron ${consumidas} de las ${maximoInteracciones007} interacciones autorizadas. Para usar las ${restantes} restantes hace falta `
    + `la autorización explícita del PO: AUTORIZO_CONTINUAR_CONTRASTE_007=${huella}`);
}

export interface UsoInteraccion007 { readonly [campo: string]: number }
/** Error del proveedor saneado: código, estado, motivos y mensaje recortado, sin la clave ni nada con forma de clave. */
export interface ErrorProveedor007 { readonly codigo: string | number | null; readonly estado: string | null; readonly motivos: readonly string[]; readonly mensaje: string | null }
interface Registro007 { http?: number; estado?: string | null; uso?: UsoInteraccion007; error?: ErrorProveedor007 }

export function sanearError007(cuerpo: unknown, clave: string): ErrorProveedor007 | undefined {
  if (typeof cuerpo !== 'object' || cuerpo === null) return undefined;
  const e = (cuerpo as { error?: unknown }).error;
  if (typeof e !== 'object' || e === null) return undefined;
  const o = e as Record<string, unknown>;
  const limpiar = (t: string) => t.split(clave).join('[CLAVE]').replace(/AIza[0-9A-Za-z_-]{10,}/g, '[CLAVE]').replace(/\bAQ\.[0-9A-Za-z_.-]{10,}/g, '[CLAVE]')
    .replace(/\p{Cc}/gu, ' ').slice(0, 500);
  const motivos = Array.isArray(o['details'])
    ? (o['details'] as unknown[]).flatMap(d => (typeof d === 'object' && d !== null && typeof (d as { reason?: unknown }).reason === 'string' ? [limpiar((d as { reason: string }).reason).slice(0, 80)] : [])).slice(0, 5)
    : [];
  return {
    codigo: typeof o['code'] === 'string' ? limpiar(o['code']).slice(0, 80) : typeof o['code'] === 'number' ? o['code'] : null,
    estado: typeof o['status'] === 'string' ? limpiar(o['status']).slice(0, 80) : null,
    motivos,
    mensaje: typeof o['message'] === 'string' ? limpiar(o['message']) : null,
  };
}
export interface ResultadoContraste007 {
  readonly id: string;
  readonly etiquetas: number;
  readonly vocabularioCompleto: boolean;
  readonly cotaCalibrada: number;
  readonly http: number;
  readonly estadoInteraccion: string | null;
  readonly uso: UsoInteraccion007;
  /** `total_input_tokens − cotaCalibrada` (negativo = la cota cubre el uso real). */
  readonly margenCota: number | null;
  readonly salida: unknown;
  /** Solo en respuestas distintas de 200 (desde el 2026-12-11, tras el 400 sin diagnóstico de C1). */
  readonly error?: ErrorProveedor007;
  /** Validación de la salida contra el contrato, el catálogo y la lista enviada (desde el 2026-12-11, modo contraste-c3-c2). */
  readonly validacion?: ValidacionSalida007;
}
export interface EjecucionContraste007 {
  readonly modelo: string;
  readonly huellaConfiguracion: string;
  readonly apiRevisionEnviada: false;
  readonly interacciones: number;
  readonly resultados: readonly ResultadoContraste007[];
  readonly fallo?: { readonly id: string; readonly motivo: string };
}

/**
 * Captura números, el estado de la respuesta y, si no es 200, el error saneado; devuelve al adaptador una respuesta equivalente para que la procese como
 * en producción. El adaptador de producción sigue sin registrar mensajes del proveedor.
 */
function transporteInstrumentado(enviar: Transporte007, registro: Registro007, clave: string): Transporte007 {
  return async (url, peticion) => {
    const r = await enviar(url, peticion);
    const texto = await r.text();
    registro.http = r.status;
    try {
      const datos = JSON.parse(texto) as Record<string, unknown>;
      registro.estado = typeof datos['status'] === 'string' ? datos['status'] : null;
      if (r.status !== 200) { const e = sanearError007(datos, clave); if (e) registro.error = e; }
      const uso = datos['usage'];
      if (uso && typeof uso === 'object') {
        registro.uso = Object.fromEntries(Object.entries(uso as Record<string, unknown>).filter(([k, v]) => k.startsWith('total_') && typeof v === 'number')) as UsoInteraccion007;
      }
    } catch { registro.estado = null; }
    const copia: RespuestaTransporte007 = { status: r.status, headers: r.headers, text: async () => texto };
    return copia;
  };
}

export async function ejecutarContraste007(
  plan: readonly CasoContraste007[], vigentes: readonly ClasificacionVigente007[], opciones: {
    readonly clave: string; readonly calibracion: CalibracionVocabulario007; readonly huella: string; readonly transporte: Transporte007;
    readonly esperar?: (ms: number) => Promise<void>;
    /** Interacciones que quedan de las 5 autorizadas (por omisión, 5). Solo se ejecutan los primeros casos del plan hasta ese número. */
    readonly restantes?: number;
  },
): Promise<EjecucionContraste007> {
  if (plan.length > maximoInteracciones007) throw new Error('El plan supera el máximo autorizado de interacciones.');
  const tope = Math.min(opciones.restantes ?? maximoInteracciones007, maximoInteracciones007);
  if (!Number.isSafeInteger(tope) || tope < 1) throw new Error('No quedan interacciones autorizadas.');
  const esperar = opciones.esperar ?? (ms => new Promise<void>(r => setTimeout(r, ms)));
  const resultados: ResultadoContraste007[] = [];
  let interacciones = 0;
  const base = { modelo: modeloCalibracion007, huellaConfiguracion: opciones.huella, apiRevisionEnviada: false as const };
  const fin = (fallo?: { id: string; motivo: string }): EjecucionContraste007 => ({ ...base, interacciones, resultados, ...(fallo ? { fallo } : {}) });
  for (const caso of plan.slice(0, tope)) {
    const registro: Registro007 = {};
    const adaptador = new GeminiInteractions007({
      claveApi: opciones.clave, modelo: modeloCalibracion007, calibracion: opciones.calibracion, transporte: transporteInstrumentado(opciones.transporte, registro, opciones.clave),
    });
    const cota = (v: readonly CandidataVocabulario007[]) => adaptador.cotaEntrada(caso.texto, v);
    const seleccion = caso.vocabulario === 'categorias'
      ? (() => { const v = vigentes.filter(c => c.categoriaPadreId === null).map(c => ({ nombre: c.nombre, padre: null })); return { vocabulario: v, completo: false, cota: cota(v) }; })()
      : seleccionarVocabulario007(vigentes, cota);
    if (!seleccion || seleccion.cota > limiteEntradaTokens007) return fin({ id: caso.id, motivo: 'cota-superior-al-limite-sin-envio' });
    if (interacciones >= tope) throw new Error('Máximo de interacciones alcanzado.');
    if (interacciones > 0) await esperar(pausaEntreSolicitudesMs007);
    interacciones += 1;
    let salida: unknown;
    try {
      salida = await adaptador.interpretar(caso.texto, { plazoMs: plazoInteraccionMs007, signal: new AbortController().signal, vocabulario: seleccion.vocabulario });
    } catch (e) {
      const motivo = e instanceof Error && /^Proveedor de interpretación: [a-z]+\.$/.test(e.message) ? e.message.slice(29, -1) : (e as Error)?.name ?? 'error';
      resultados.push(resultado(caso, seleccion, registro, null));
      return fin({ id: caso.id, motivo });
    }
    const validacion = await validarSalidaContraste007(salida, vigentes, seleccion.vocabulario);
    const r = { ...resultado(caso, seleccion, registro, salida), validacion };
    resultados.push(r);
    if (!validacion.valida) return fin({ id: caso.id, motivo: validacion.contrato ? 'salida-fuera-del-catalogo-o-de-la-lista' : 'salida-no-valida' });
    if (r.margenCota === null) return fin({ id: caso.id, motivo: 'uso-no-informado' });
    if (r.margenCota > 0) return fin({ id: caso.id, motivo: 'uso-real-mayor-que-la-cota' });
  }
  return fin();
}

function resultado(
  caso: CasoContraste007, seleccion: { vocabulario: readonly CandidataVocabulario007[]; completo: boolean; cota: number },
  registro: Registro007, salida: unknown,
): ResultadoContraste007 {
  const entrada = registro.uso?.['total_input_tokens'];
  return {
    id: caso.id, etiquetas: seleccion.vocabulario.length, vocabularioCompleto: seleccion.completo, cotaCalibrada: seleccion.cota,
    http: registro.http ?? 0, estadoInteraccion: registro.estado ?? null, uso: registro.uso ?? {},
    margenCota: typeof entrada === 'number' ? entrada - seleccion.cota : null, salida,
    ...(registro.error ? { error: registro.error } : {}),
  };
}
