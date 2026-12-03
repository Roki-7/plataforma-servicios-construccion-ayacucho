/** Política de entrega por correo de los avisos de negocio (FR-611). Es la misma de la 001: 8 intentos y espera máxima de 300 s. */
export const maximoDeIntentos = 8;
export const esperaMaximaSegundos = 300;
export const arrendamientoSegundos = 60;
export const fallosParaSuspender = 3;
export const suspensionMs = 30_000;
export const loteMaximo = 5;

/** Espera tras fallar el intento `n` (1 a 7): 4, 8, 16, 32, 64, 128 y 256 s. En el intento 8 no hay otra espera: el aviso queda `FALLIDO`. */
export const esperaTrasIntento = (intento: number): number => Math.min(esperaMaximaSegundos, 2 ** (intento + 1));

/** Recuperación automática de `FALLIDO` transitorios (H1, EQ-08). Acotada en frecuencia, en antigüedad y en repeticiones. */
export const recuperacion = {
  /** Una sonda (un solo envío) cada 240 s: el peor caso tras restablecerse el proveedor es menor que los 300 s de EQ-08. */
  sondaMs: 240_000,
  /** Con un envío exitoso reciente se libera una tanda cada 10 s. */
  liberacionMs: 10_000,
  tandaMaxima: 100,
  /** Un envío exitoso cuenta como «proveedor sano» durante este tiempo. */
  sanoMs: 60_000,
  ventanaHoras: 24,
  maximoPorAviso: 3,
  /** Intentos que ya consumió una sonda: queda uno solo. */
  intentosDeSonda: 7,
} as const;

export type MotivoDeEntrega = 'SMTP_NO_DISPONIBLE' | 'ENTREGA_NO_CONFIRMADA' | 'SIN_CORREO' | 'PLAZO_VENCIDO';
export const motivosTransitorios: readonly MotivoDeEntrega[] = ['SMTP_NO_DISPONIBLE', 'ENTREGA_NO_CONFIRMADA'];
