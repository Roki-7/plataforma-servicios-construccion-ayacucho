import { InterpretarBusqueda } from '../modulos/catalogo/aplicacion/interpretar-busqueda.js';
import type {
  AdmisionAsistencia007, ClasificacionVigente007, DecisionAdmision007, InterpreteNecesidad007, ResultadoIntento007, SenalCircuito007,
} from '../modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { ResolverClasificacionesAsistidas } from '../modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import type { CalibracionVocabulario007 } from '../modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import { GeminiInteractions007, type ModeloGemini007, type Transporte007 } from '../modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { evaluarPrivacidad } from '../modulos/catalogo/infraestructura/privacidad-descripcion.js';

/**
 * T051 limitada (preparada el 2026-12-12) · Conexión de Gemini **solo** para la evaluación académica D-705 en un entorno aislado.
 *
 * - **No** forma parte de la aplicación: `main`, `app.module`, `aplicacion-007`, `oferta-007` y `configurarAsistencia007` no la importan, y el modo real
 *   sigue sin ser seleccionable para el público (lo comprueba `evaluacion-d705-aislada.spec.ts`).
 * - Compone el **mismo caso de uso** que la aplicación (`InterpretarBusqueda`: validación, privacidad D-703, cota D-704a, vocabulario cerrado I-4, un único
 *   envío sin reintentos, contrato estricto y resolución contra el catálogo) con el adaptador real `GeminiInteractions007`.
 * - Solo admite **cuentas ficticias** de la evaluación (D2/T067: ninguna persona real, ni mayor ni menor de edad, usa Gemini) y el catálogo de referencia en
 *   memoria. No abre puertos, no usa base de datos y no toca Azure.
 * - Admisión en memoria con los topes globales de D-704: 10 envíos por minuto en ventana deslizante, reserva de 1 254 400 nanodólares por intento y un
 *   cupo fijo de envíos. Los límites por cuenta del producto (3/min y 15/día) no aplican: la evaluación usa una sola cuenta ficticia y mide la calidad de la
 *   interpretación; esos límites siguen cubiertos por las suites simuladas (`cuotas-y-circuito`).
 */

/** D-704a: 2 048 × US$0,30/M + 256 × US$2,50/M, en nanodólares de referencia por intento. */
export const reservaNanoEvaluacion007 = 1_254_400;
/** Precios de `gemini-3.5-flash-lite` (T059), en nanodólares por token: entrada 300 y salida (pensamiento incluido) 2 500. */
export const precioNanoPorToken007 = { entrada: 300, salida: 2_500 } as const;
/** Tope global de D-704 (T044): 10 envíos en cualquier ventana de 60 s. */
export const minutoGlobalEvaluacion007 = 10;
export const ventanaMinutoMs007 = 60_000;

/** Prefijo obligatorio de las cuentas de la evaluación: identificadores sintéticos sin relación con cuentas de la 001. */
export const prefijoCuentaFicticia007 = 'cuenta-ficticia-d705-';

/**
 * Marcadores de entornos que **no** son el entorno aislado de evaluación: Azure App Service / Container Apps / identidad administrada y CI.
 * Su presencia bloquea la composición antes de leer ninguna clave.
 */
export const marcadoresEntornoNoAislado007 = [
  'WEBSITE_SITE_NAME', 'WEBSITE_INSTANCE_ID', 'WEBSITE_HOSTNAME', 'CONTAINER_APP_NAME', 'IDENTITY_ENDPOINT', 'MSI_ENDPOINT', 'CI', 'GITHUB_ACTIONS',
] as const;

/** Comprueba que el proceso corre en el entorno aislado de la 007 y fuera de producción, Azure y CI. Lanza un error con la primera condición incumplida. */
export function comprobarEntornoAislado007(env: Readonly<Record<string, string | undefined>>): void {
  if (env['WASIMAKI_ESPECIFICACION'] !== '007') throw new Error('La evaluación aislada exige WASIMAKI_ESPECIFICACION=007.');
  if (env['NODE_ENV'] === 'production') throw new Error('La evaluación aislada no se ejecuta con NODE_ENV=production.');
  const presente = marcadoresEntornoNoAislado007.find(m => env[m] !== undefined && env[m] !== '');
  if (presente) throw new Error(`Entorno no aislado: está definida ${presente} (Azure, identidad administrada o CI). La evaluación se ejecuta solo en local.`);
}

export interface EnvioEvaluacion007 { readonly instante: number }

/**
 * Admisión de la evaluación. Cada `admitir` reserva un intento si quedan cupo, presupuesto y ventana por minuto; si no, responde `limite` o
 * `presupuesto` sin enviar nada. Cada despacho cuenta como envío. No hay idempotencia entre casos: cada caso usa su propia clave.
 */
export class AdmisionEvaluacion007 implements AdmisionAsistencia007 {
  readonly envios: EnvioEvaluacion007[] = [];
  readonly senales: { readonly id: string; readonly senal: SenalCircuito007; readonly tipo: ResultadoIntento007['tipo'] }[] = [];
  #reservados = 0;
  #secuencia = 0;

  constructor(private readonly cupo: number, private readonly ahora: () => number = Date.now) {
    if (!Number.isSafeInteger(cupo) || cupo < 1) throw new Error('Cupo de evaluación no válido.');
  }

  get reservaNano(): number { return this.#reservados * reservaNanoEvaluacion007; }
  get presupuestoNano(): number { return this.cupo * reservaNanoEvaluacion007; }

  /** Envíos en la ventana deslizante de 60 s que termina ahora. */
  enVentana(instante = this.ahora()): number {
    return this.envios.filter(e => instante - e.instante < ventanaMinutoMs007).length;
  }

  async admitir(cuenta: string, _clave: string, _descripcion: string): Promise<DecisionAdmision007> {
    if (!cuenta.startsWith(prefijoCuentaFicticia007)) return { tipo: 'indisponible' };
    if (this.#reservados >= this.cupo) return { tipo: 'presupuesto' };
    const instante = this.ahora();
    if (this.enVentana(instante) >= minutoGlobalEvaluacion007) {
      const primero = this.envios.filter(e => instante - e.instante < ventanaMinutoMs007)[0]!;
      return { tipo: 'limite', reintentarEnMs: ventanaMinutoMs007 - (instante - primero.instante) };
    }
    this.#reservados += 1;
    return { tipo: 'reservada', id: `evaluacion-${++this.#secuencia}` };
  }

  async despachar<T>(_id: string, iniciar: () => Promise<T>): Promise<{ enviado: true; resultado: Promise<T> }> {
    this.envios.push({ instante: this.ahora() });
    return { enviado: true, resultado: iniciar() };
  }

  async finalizar(id: string, resultado: ResultadoIntento007, senal: SenalCircuito007): Promise<void> {
    this.senales.push({ id, senal, tipo: resultado.tipo });
  }

  async abandonar(): Promise<void> { this.#reservados = Math.max(0, this.#reservados - 1); }
}

export interface OpcionesEvaluacionAislada007 {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly claveApi: string;
  readonly modelo: ModeloGemini007;
  readonly calibracion: CalibracionVocabulario007;
  /** Catálogo de referencia del corpus D-705, en memoria. */
  readonly vigentes: readonly ClasificacionVigente007[];
  readonly transporte: Transporte007;
  /** Envíos máximos de esta composición (una ejecución D-705: 30). */
  readonly cupo: number;
  readonly ahora?: () => number;
}

/**
 * Compone el caso de uso real con Gemini para la evaluación aislada. Exige el entorno aislado y una calibración que acredite la cota del catálogo de
 * referencia completo (T047); sin ella no compone nada.
 */
export function componerEvaluacionAislada007(o: OpcionesEvaluacionAislada007): {
  readonly caso: InterpretarBusqueda; readonly admision: AdmisionEvaluacion007; readonly interprete: InterpreteNecesidad007;
} {
  comprobarEntornoAislado007(o.env);
  const interprete = new GeminiInteractions007({ claveApi: o.claveApi, modelo: o.modelo, calibracion: o.calibracion, transporte: o.transporte });
  const vocabulario = o.vigentes.map(v => ({ nombre: v.nombre, padre: v.nombrePadre }));
  if (!interprete.cotaAcreditada(vocabulario)) throw new Error('La cota de tokens no está acreditada para el catálogo de referencia: no se compone la evaluación.');
  const admision = new AdmisionEvaluacion007(o.cupo, o.ahora);
  const vigentes = async () => o.vigentes;
  const caso = new InterpretarBusqueda({
    interprete, admision, privacidad: evaluarPrivacidad,
    resolver: new ResolverClasificacionesAsistidas({ vigentes }),
    vocabulario: { vigentes },
  });
  return { caso, admision, interprete };
}
