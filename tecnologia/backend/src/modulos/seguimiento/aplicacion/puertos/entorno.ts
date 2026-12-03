// Puertos de Seguimiento hacia otros módulos distintos de Contrataciones, Solicitudes y Notificaciones (cuyas api-publica se importan directamente). Los implementa la composición.

export interface IdentidadDeSeguimiento { readonly cuentaId: string; readonly perfiles: readonly string[] }
/** Revalida la sesión con una conexión libre del pool, antes de abrir la transacción de escritura. */
export interface IdentidadesDeSeguimiento { exigir(token: string): Promise<IdentidadDeSeguimiento> }
/** Traduce las condiciones de base de datos esperadas dentro de la transacción de escritura. */
export type TraducirEscrituraDeSeguimiento = <T>(trabajo: () => Promise<T>) => Promise<T>;
