import pg from 'pg';

export interface PuertaRestauracion003 { readonly estado: 'CERRADO' | 'ABIERTO'; readonly espacioRedis: string | null }

/** Las bases creadas por una restauración de la 003 tienen este nombre. Para ellas la puerta es OBLIGATORIA. */
export const esBaseDeRestauracion003 = (url: string): boolean => /^\/ayacucho_003_restauracion_/.test(new URL(url).pathname);

/** Lee la puerta que crea una restauración. `null` si la base no tiene la tabla. Un error de consulta se propaga. */
export async function leerPuerta003(url: string): Promise<PuertaRestauracion003 | null> {
  const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 }); await c.connect();
  try {
    if (!(await c.query("SELECT to_regclass('public.restauracion_003') AS t")).rows[0].t) return null;
    const fila = (await c.query('SELECT estado, espacio_redis FROM restauracion_003 WHERE unica')).rows[0] as { estado: string; espacio_redis: string | null } | undefined;
    if (!fila || (fila.estado !== 'CERRADO' && fila.estado !== 'ABIERTO')) return { estado: 'CERRADO', espacioRedis: null };
    return { estado: fila.estado, espacioRedis: fila.espacio_redis };
  } finally { await c.end(); }
}

const cerrado = () => new Error('La base proviene de una restauración sin completar: el tráfico permanece cerrado.');

/**
 * Condiciona el arranque de la 003 (OP-303: no se abre tráfico) y fija el espacio Redis de una base restaurada. Una base de restauración (`ayacucho_003_restauracion_*`) solo
 * arranca si su puerta existe, puede consultarse y está ABIERTA con un espacio Redis nuevo y válido; para el resto de las bases, sin puerta el entorno no cambia, una puerta
 * CERRADA rechaza el arranque y una ABIERTA impone su espacio Redis en todas las réplicas (la caché de lectura se indexa por revisión: el espacio del origen no puede reutilizarse).
 */
export async function entornoTrasRestauracion003(url: string, env: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
  const obligatoria = esBaseDeRestauracion003(url);
  let puerta: PuertaRestauracion003 | null;
  try { puerta = await leerPuerta003(url); } catch { throw obligatoria ? cerrado() : new Error('No se pudo consultar el estado de restauración de la base.'); }
  if (!puerta) { if (obligatoria) throw cerrado(); return env; }
  if (puerta.estado !== 'ABIERTO' || !puerta.espacioRedis || !/^ayacucho:003:[a-z0-9_:-]{1,100}$/.test(puerta.espacioRedis)) throw cerrado();
  return { ...env, REDIS_NAMESPACE: puerta.espacioRedis };
}

/** Comprobación sin efectos (para pruebas y diagnóstico): rechaza si el arranque no se permitiría. */
export async function exigirPuertaAbierta003(url: string): Promise<void> { await entornoTrasRestauracion003(url, {}); }
