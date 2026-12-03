import type { ContratacionesServicio } from '../modulos/contrataciones/aplicacion/contrataciones.js';

/** Intervalo por omisión del proceso periódico de vencimiento, en segundos (`CONTRATACION_VENCIMIENTO_SEGUNDOS`). */
export const vencimientoPorOmision004 = 60;

/** Lee `CONTRATACION_VENCIMIENTO_SEGUNDOS` (entero entre 1 y 3600). Un valor no válido es un error de configuración, no se ignora. */
export function leerIntervaloDeVencimiento004(entorno: NodeJS.ProcessEnv = process.env): number {
  const bruto = entorno['CONTRATACION_VENCIMIENTO_SEGUNDOS'];
  if (bruto === undefined || bruto === '') return vencimientoPorOmision004;
  const valor = Number(bruto);
  if (!/^\d+$/.test(bruto) || !Number.isSafeInteger(valor) || valor < 1 || valor > 3600) throw new Error('CONTRATACION_VENCIMIENTO_SEGUNDOS debe ser un entero entre 1 y 3600.');
  return valor;
}

/** Lee `CONTRATACION_PLAZO_CONFIRMACION_HORAS` (entero entre 1 y 24). Por omisión, 24. */
export function leerPlazoDeConfirmacion004(entorno: NodeJS.ProcessEnv = process.env): number {
  const bruto = entorno['CONTRATACION_PLAZO_CONFIRMACION_HORAS'];
  if (bruto === undefined || bruto === '') return 24;
  const valor = Number(bruto);
  if (!/^\d+$/.test(bruto) || valor < 1 || valor > 24) throw new Error('CONTRATACION_PLAZO_CONFIRMACION_HORAS debe ser un entero entre 1 y 24.');
  return valor;
}

/**
 * Proceso periódico de vencimiento de selecciones (FR-408), dentro del monolito. Una pasada no se solapa con la siguiente; el temporizador no mantiene vivo el proceso;
 * varias instancias no duplican el efecto porque cada vencimiento vuelve a comprobar el estado con la cadena completa de bloqueos. Devuelve la función que lo detiene
 * y espera a que termine la pasada en curso. Además, cada operación comprueba la hora de la fecha límite por sí misma: el proceso solo hace visible el vencimiento.
 */
export function iniciarVencimientoPeriodico004(servicio: Pick<ContratacionesServicio, 'vencerPendientes'>, intervaloSegundos: number, registrar: (conteos: object) => void = () => undefined): () => Promise<void> {
  let pasada: Promise<void> | undefined;
  const temporizador = setInterval(() => {
    if (pasada) return;
    pasada = servicio.vencerPendientes().then(c => { if (c.vencidas || c.fallidas) registrar(c); }).catch(() => undefined).finally(() => { pasada = undefined; });
  }, intervaloSegundos * 1000);
  temporizador.unref();
  return async () => { clearInterval(temporizador); await pasada; };
}
