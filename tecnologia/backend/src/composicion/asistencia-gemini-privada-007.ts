import { readFileSync } from 'node:fs';
import type {
  AdmisionAsistencia007, DecisionAdmision007, InterpreteNecesidad007, ResultadoIntento007, SenalCircuito007,
} from '../modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import type { CalibracionVocabulario007 } from '../modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import {
  GeminiInteractions007, type ModeloGemini007, type OpcionesGemini007, partesFijas007,
} from '../modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import type { LimitesAsistencia007 } from '../modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { configurarAsistencia007, type ConfiguracionAsistencia007 } from './configuracion-asistencia-007.js';

/**
 * Demostración académica **privada** de la 007 con Gemini real, conectada a la aplicación (preparada el 2026-12-13, sin llamadas reales).
 *
 * - Deshabilitada por omisión: solo se activa con `ASISTENCIA_IA_MODO=gemini-demo-privada`. El modo público `gemini` sigue rechazado por
 *   `configurarAsistencia007`, y el dictamen de uso real (NO HABILITABLE) no cambia.
 * - Acceso restringido: solo las cuentas de `ASISTENCIA_IA_CUENTAS_PERMITIDAS` (cuentas ficticias de la demostración, perfil cliente) llegan al proveedor.
 *   Cualquier otra cuenta recibe la indisponibilidad permanente y sigue con la búsqueda manual.
 * - Mismo caso de uso que la aplicación (validación, privacidad D-703, cota D-704a, vocabulario cerrado I-4, un único envío sin reintentos, contrato estricto
 *   y resolución contra el catálogo vigente) y la misma admisión duradera en PostgreSQL: 3/min y 15/día por cuenta, 10/min global, circuito compartido.
 * - Presupuesto acotado por `ASISTENCIA_IA_MAX_INTENTOS` (1–150): la demostración no admite más intentos ni reserva más de intentos × 1 254 400
 *   nanodólares de referencia (150 intentos ≈ US$0,19).
 * - La clave se lee de `GEMINI_API_KEY` y solo vive dentro del adaptador. Los errores de configuración son mensajes fijos: nunca incluyen valores.
 * - Se niega a componerse en CI.
 * - Calibración opcional (`ASISTENCIA_IA_CALIBRACION`, ruta a un JSON sin secretos con la calibración de T047/D-705): sin ella rige la cota superior por
 *   bytes, muy conservadora, y solo cabe un vocabulario reducido. Con ella la base medida sustituye a la cota y las etiquetas medidas usan su coste real.
 *   Debe corresponder al modelo y a las instrucciones y al esquema vigentes; si no, no se compone.
 */
export const modoDemoPrivada007 = 'gemini-demo-privada';
export const modeloDemoPrivada007: ModeloGemini007 = 'gemini-3.5-flash-lite';
export const maximoCuentasDemo007 = 10;
export const maximoIntentosDemo007 = 150;
/** D-704a: reserva por intento en nanodólares de referencia (la misma de la admisión duradera). */
export const reservaNanoDemo007 = 1_254_400;
/** Marcadores de CI: en ellos la demostración real no se compone. */
const marcadoresCi = ['CI', 'GITHUB_ACTIONS'] as const;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type Entorno = Readonly<Record<string, string | undefined>>;
export type FabricaInterprete007 = (opciones: OpcionesGemini007) => InterpreteNecesidad007;
export type LectorArchivo007 = (ruta: string) => string;

const fallo = (mensaje: string) => new Error(`Demostración privada 007: ${mensaje}`);

/** Lista cerrada de cuentas permitidas: UUID en minúsculas, sin repetir, de 1 a `maximoCuentasDemo007`. */
export function leerCuentasPermitidas007(valor: string | undefined): ReadonlySet<string> {
  const cuentas = (valor ?? '').split(',').map(c => c.trim().toLowerCase()).filter(c => c !== '');
  if (cuentas.length === 0) throw fallo('ASISTENCIA_IA_CUENTAS_PERMITIDAS debe indicar al menos una cuenta.');
  if (cuentas.some(c => !uuid.test(c))) throw fallo('ASISTENCIA_IA_CUENTAS_PERMITIDAS solo admite identificadores UUID separados por comas.');
  const unicas = new Set(cuentas);
  if (unicas.size > maximoCuentasDemo007) throw fallo(`ASISTENCIA_IA_CUENTAS_PERMITIDAS admite como máximo ${maximoCuentasDemo007} cuentas.`);
  return unicas;
}

/** Límites de la demostración: los del producto por cuenta y por minuto, con el total de intentos y el presupuesto acotados por el tope indicado. */
export function limitesDemoPrivada007(intentos: number): LimitesAsistencia007 {
  return { intentos, presupuestoNano: intentos * reservaNanoDemo007, diaGlobal: Math.min(150, intentos) };
}

/** Calibración opcional de la cota de tokens. Mensajes fijos: nunca incluyen la ruta ni el contenido. */
export function leerCalibracion007(ruta: string | undefined, leer: LectorArchivo007): CalibracionVocabulario007 | undefined {
  if (ruta === undefined || ruta.trim() === '') return undefined;
  let datos: unknown;
  try { datos = JSON.parse(leer(ruta.trim())); } catch { throw fallo('no se pudo leer ASISTENCIA_IA_CALIBRACION.'); }
  const c = (typeof datos === 'object' && datos !== null && 'calibracion' in datos ? (datos as { calibracion: unknown }).calibracion : datos) as CalibracionVocabulario007;
  if (typeof c !== 'object' || c === null || c.modelo !== modeloDemoPrivada007) throw fallo('ASISTENCIA_IA_CALIBRACION corresponde a otro modelo.');
  if (c.huellaBase !== partesFijas007().huella) throw fallo('ASISTENCIA_IA_CALIBRACION no corresponde a las instrucciones y al esquema vigentes.');
  return c;
}

function leerIntentos(valor: string | undefined): number {
  if (valor === undefined || !/^\d{1,3}$/.test(valor.trim())) throw fallo(`ASISTENCIA_IA_MAX_INTENTOS debe ser un entero entre 1 y ${maximoIntentosDemo007}.`);
  const n = Number(valor.trim());
  if (n < 1 || n > maximoIntentosDemo007) throw fallo(`ASISTENCIA_IA_MAX_INTENTOS debe ser un entero entre 1 y ${maximoIntentosDemo007}.`);
  return n;
}

/**
 * Configuración de la asistencia a partir del entorno del proceso. Sin `ASISTENCIA_IA_MODO=gemini-demo-privada` delega en `configurarAsistencia007`
 * (deshabilitada por omisión; `gemini` y `simulada` sin simulador se rechazan). La fábrica del intérprete solo la sustituyen las pruebas.
 */
export function configurarAsistenciaDesdeEntorno007(
  env: Entorno, crearInterprete: FabricaInterprete007 = o => new GeminiInteractions007(o), leer: LectorArchivo007 = r => readFileSync(r, 'utf8'),
): ConfiguracionAsistencia007 {
  const modo = env['ASISTENCIA_IA_MODO'];
  if (modo !== modoDemoPrivada007) return configurarAsistencia007(modo);
  const ci = marcadoresCi.find(m => env[m] !== undefined && env[m] !== '');
  if (ci) throw fallo(`no se compone en CI (está definida ${ci}).`);
  const demostracion = (env['ASISTENCIA_IA_DEMOSTRACION'] ?? '').trim().toLowerCase();
  if (!uuid.test(demostracion)) throw fallo('ASISTENCIA_IA_DEMOSTRACION debe ser un UUID.');
  const cuentasPermitidas = leerCuentasPermitidas007(env['ASISTENCIA_IA_CUENTAS_PERMITIDAS']);
  const intentos = leerIntentos(env['ASISTENCIA_IA_MAX_INTENTOS']);
  const calibracion = leerCalibracion007(env['ASISTENCIA_IA_CALIBRACION'], leer);
  const claveApi = env['GEMINI_API_KEY'];
  if (claveApi === undefined || claveApi === '') throw fallo('falta GEMINI_API_KEY.');
  let interprete: InterpreteNecesidad007;
  // El mensaje del adaptador es fijo, pero se sustituye igualmente: ningún error de arranque debe poder arrastrar la clave.
  try { interprete = crearInterprete({ claveApi, modelo: modeloDemoPrivada007, ...(calibracion ? { calibracion } : {}) }); }
  catch { throw fallo(calibracion ? 'GEMINI_API_KEY o ASISTENCIA_IA_CALIBRACION no tienen un formato admitido.' : 'GEMINI_API_KEY no tiene un formato admitido.'); }
  return { modo: modoDemoPrivada007, demostracion, interprete, limites: limitesDemoPrivada007(intentos), cuentasPermitidas };
}

/** `true` si la cuenta de la sesión puede usar la asistencia de esta composición. Sin lista (modos deshabilitado y simulado) no restringe. */
export function cuentaAdmitida007(config: ConfiguracionAsistencia007, cuentaId: string): boolean {
  return config.modo !== modoDemoPrivada007 || config.cuentasPermitidas.has(cuentaId.toLowerCase());
}

/**
 * Defensa en profundidad: aunque el controlador ya rechaza las cuentas no permitidas, la admisión tampoco reserva cuota ni despacha para ellas.
 */
export class AdmisionRestringida007 implements AdmisionAsistencia007 {
  constructor(private readonly interna: AdmisionAsistencia007, private readonly permitidas: ReadonlySet<string>) {}
  async admitir(cuenta: string, clave: string, descripcion: string): Promise<DecisionAdmision007> {
    if (!this.permitidas.has(cuenta.toLowerCase())) return { tipo: 'indisponible' };
    return this.interna.admitir(cuenta, clave, descripcion);
  }
  despachar<T>(id: string, iniciar: () => Promise<T>) { return this.interna.despachar(id, iniciar); }
  finalizar(id: string, resultado: ResultadoIntento007, senal: SenalCircuito007) { return this.interna.finalizar(id, resultado, senal); }
  abandonar(id: string) { return this.interna.abandonar(id); }
}
