import 'reflect-metadata';
import { DataSource } from 'typeorm';
import type { DataSourceOptions } from 'typeorm';

/**
 * Límites del pool de PostgreSQL. Los valores por defecto (6 conexiones y 1,5 s de espera) son los de siempre; `DB_POOL_MAX` y `DB_CONNECT_TIMEOUT_MS` permiten dimensionarlos
 * al desplegar (cada proceso de la API usa su propio pool y el proceso de avisos comparte el de su API). Un valor fuera de rango o no entero se rechaza al arrancar: un pool mal
 * configurado no debe degradarse en silencio.
 */
export function limitesDePool(env: NodeJS.ProcessEnv = process.env): { readonly max: number; readonly connectionTimeoutMillis: number } {
  const leer = (nombre: string, porDefecto: number, minimo: number, maximo: number): number => {
    const bruto = env[nombre];
    if (bruto === undefined || bruto === '') return porDefecto;
    const valor = Number(bruto);
    if (!/^[0-9]+$/.test(bruto) || !Number.isSafeInteger(valor) || valor < minimo || valor > maximo) throw new Error(`${nombre} debe ser un entero entre ${minimo} y ${maximo}.`);
    return valor;
  };
  return { max: leer('DB_POOL_MAX', 6, 2, 50), connectionTimeoutMillis: leer('DB_CONNECT_TIMEOUT_MS', 1500, 500, 10000) };
}

export function crearDataSource(url: string, opciones: { migrations?: DataSourceOptions['migrations']; entities?: DataSourceOptions['entities'] } = {}): DataSource {
  const parsed = new URL(url);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) throw new Error('Se requiere PostgreSQL.');
  const { max, connectionTimeoutMillis } = limitesDePool();
  return new DataSource({ type: 'postgres', url, synchronize: false, logging: false, migrationsTransactionMode: 'each', migrations: opciones.migrations ?? [], entities: opciones.entities ?? [], extra: { connectionTimeoutMillis, statement_timeout: 15000, idleTimeoutMillis: 10000, max } });
}
