import { describe, expect, test } from '@jest/globals';
import { arrendamientoSegundos, esperaMaximaSegundos, esperaTrasIntento, maximoDeIntentos, motivosTransitorios, recuperacion } from '../../../src/modulos/notificaciones/dominio/reglas-entrega.js';

// T010 · Política de entrega (FR-611) y recuperación automática acotada (H1, EQ-08).
describe('reintentos', () => {
  test('esperas de 4, 8, 16, 32, 64, 128 y 256 s con tope de 300 s y 8 intentos', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(esperaTrasIntento)).toEqual([4, 8, 16, 32, 64, 128, 256]);
    expect(esperaTrasIntento(8)).toBe(300); expect(esperaTrasIntento(20)).toBe(300);
    expect(maximoDeIntentos).toBe(8); expect(esperaMaximaSegundos).toBe(300);
  });
  test('el arrendamiento cubre tres fases SMTP de 8 s con holgura', () => { expect(arrendamientoSegundos).toBeGreaterThan(3 * 8 + 10); });
});
describe('recuperación automática', () => {
  test('la sonda y su sondeo caben en los 5 minutos de EQ-08, y la liberación es más frecuente que la sonda', () => {
    expect(recuperacion.sondaMs + 1000 + 8000).toBeLessThan(300_000);
    expect(recuperacion.liberacionMs).toBeLessThan(recuperacion.sondaMs);
  });
  test('está acotada: ventana de 24 h, tope por aviso, tandas limitadas y un solo intento restante en la sonda', () => {
    expect(recuperacion.ventanaHoras).toBe(24); expect(recuperacion.maximoPorAviso).toBe(3); expect(recuperacion.tandaMaxima).toBeLessThanOrEqual(100);
    expect(recuperacion.intentosDeSonda).toBe(maximoDeIntentos - 1);
  });
  test('solo los motivos transitorios se recuperan; SIN_CORREO y PLAZO_VENCIDO son permanentes', () => {
    expect([...motivosTransitorios].sort()).toEqual(['ENTREGA_NO_CONFIRMADA', 'SMTP_NO_DISPONIBLE']);
  });
});
