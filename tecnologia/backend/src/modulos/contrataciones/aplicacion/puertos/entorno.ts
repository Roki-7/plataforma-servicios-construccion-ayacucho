import type { ContextoTransaccion } from '../../../../compartido/aplicacion/transaccion.js';

// Puertos de Contrataciones hacia módulos distintos de Solicitudes y Cotizaciones (cuyas api-publica se importan directamente). Los implementa la composición.

export interface IdentidadDeContratante { readonly cuentaId: string; readonly perfiles: readonly string[] }
/** Revalida la sesión con una conexión libre del pool, antes de abrir la transacción de escritura. */
export interface IdentidadesDeContratacion { exigir(token: string): Promise<IdentidadDeContratante> }
/** Nombres públicos de prestadores en UNA consulta (hasta 50). Solo se pide a quien ya es participante de las contrataciones consultadas. */
/** Dentro de una transacción se pasa siempre `tx`: una lectura por otra conexión del pool la agota bajo concurrencia (503) y no ve lo escrito en la transacción. */
export interface NombresPublicosDePrestadores { nombresPublicos(prestadorIds: readonly string[], tx?: ContextoTransaccion): Promise<ReadonlyMap<string, string>> }
/** Traduce las condiciones de base de datos esperadas dentro de la transacción de escritura. */
export type TraducirEscrituraDeContratacion = <T>(trabajo: () => Promise<T>) => Promise<T>;
/** Ejecuta trabajo en una transacción propia (el proceso periódico de vencimiento no tiene solicitud ni clave de idempotencia). */
export interface EjecutorTransaccional { ejecutar<T>(trabajo: (tx: ContextoTransaccion) => Promise<T>): Promise<T> }
