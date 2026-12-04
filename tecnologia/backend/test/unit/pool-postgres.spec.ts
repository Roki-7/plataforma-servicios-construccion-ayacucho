import { describe, expect, test } from '@jest/globals';
import { limitesDePool } from '../../src/compartido/infraestructura/postgres/data-source.js';

// Límites del pool de PostgreSQL: los valores por defecto no cambian y los configurados se validan al arrancar.
describe('limitesDePool', () => {
  test('sin variables conserva los valores de siempre: 6 conexiones y 1500 ms', () => {
    expect(limitesDePool({})).toEqual({ max: 6, connectionTimeoutMillis: 1500 });
    expect(limitesDePool({ DB_POOL_MAX: '', DB_CONNECT_TIMEOUT_MS: '' })).toEqual({ max: 6, connectionTimeoutMillis: 1500 });
  });
  test('admite valores dentro de rango', () => {
    expect(limitesDePool({ DB_POOL_MAX: '20', DB_CONNECT_TIMEOUT_MS: '3000' })).toEqual({ max: 20, connectionTimeoutMillis: 3000 });
    expect(limitesDePool({ DB_POOL_MAX: '2' }).max).toBe(2);
    expect(limitesDePool({ DB_POOL_MAX: '50' }).max).toBe(50);
  });
  test.each([['DB_POOL_MAX', '1'], ['DB_POOL_MAX', '51'], ['DB_POOL_MAX', '0'], ['DB_POOL_MAX', '-3'], ['DB_POOL_MAX', '6.5'], ['DB_POOL_MAX', 'seis'], ['DB_POOL_MAX', '1e1'],
    ['DB_CONNECT_TIMEOUT_MS', '499'], ['DB_CONNECT_TIMEOUT_MS', '10001'], ['DB_CONNECT_TIMEOUT_MS', 'mucho']])('rechaza %s=%s al arrancar', (nombre, valor) => {
    expect(() => limitesDePool({ [nombre]: valor })).toThrow(new RegExp(nombre));
  });
});
