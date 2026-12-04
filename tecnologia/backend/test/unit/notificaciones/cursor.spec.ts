import { describe, expect, test } from '@jest/globals';
import { ErrorAplicacion } from '../../../src/compartido/dominio/errores.js';
import { codificarCursor, decodificarCursor } from '../../../src/modulos/notificaciones/aplicacion/cursor.js';

// T011 · El cursor es opaco, se valida de forma estricta y no refleja el valor recibido.
const fecha = '2026-12-03T10:15:30.123456Z'; const id = '11111111-1111-4111-8111-111111111111';
const codigo = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof ErrorAplicacion ? `${e.http}:${e.codigo}:${e.message}` : 'otro'; } return 'ok'; };

describe('cursor de avisos', () => {
  test('ida y vuelta conservando los microsegundos', () => {
    const c = codificarCursor(fecha, id);
    expect(c).toMatch(/^[A-Za-z0-9_-]+$/); expect(c).not.toContain(id);
    expect(decodificarCursor(c)).toEqual({ creadoEnMicros: fecha, id });
  });
  test.each([
    ['vacío', ''], ['caracteres no admitidos', 'abc!def'], ['demasiado largo', 'A'.repeat(201)], ['relleno', codificarCursor(fecha, id) + '='],
    ['sin separador', Buffer.from('sin-separador').toString('base64url')], ['fecha inválida', Buffer.from(`2026-13-45T99:99:99.000000Z|${id}`).toString('base64url')],
    ['sin microsegundos', Buffer.from(`2026-12-03T10:15:30Z|${id}`).toString('base64url')], ['id inválido', Buffer.from(`${fecha}|no-es-uuid`).toString('base64url')],
    ['partes de más', Buffer.from(`${fecha}|${id}|x`).toString('base64url')], ['id en mayúsculas', Buffer.from(`${fecha}|aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`.toUpperCase().replace('Z|', 'Z|')).toString('base64url')],
  ])('rechaza %s con 400 sin reflejar el valor', (_n, valor) => {
    const r = codigo(() => decodificarCursor(valor));
    expect(r).toBe('400:DATOS_INVALIDOS:Parámetro de consulta no válido.');
  });
});
