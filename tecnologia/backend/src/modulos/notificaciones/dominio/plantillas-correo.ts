/** Dos plantillas fijas de texto plano (FR-608). Lo único variable es el enlace a la bandeja; ningún dato de negocio ni de las partes entra en el mensaje. */
export const asuntoAviso = 'WasiMaki: tienes un aviso nuevo';

export interface MensajeCorreo { readonly asunto: string; readonly texto: string }

const pie = ['', 'Este es un aviso automático de WasiMaki. No respondas a este mensaje.'];

/** El enlace usa exactamente el origen público configurado. */
export function enlaceDeBandeja(urlPublica: string): string {
  return new URL('/avisos', urlPublica).toString();
}

export function plantillaAviso(urlPublica: string, requiereRespuesta: boolean): MensajeCorreo {
  const enlace = enlaceDeBandeja(urlPublica);
  const cuerpo = requiereRespuesta
    ? ['Hola,', '', 'Tienes un aviso en WasiMaki que requiere tu respuesta antes de un plazo.', '', `Revísalo aquí: ${enlace}`]
    : ['Hola,', '', 'Tienes un aviso nuevo en WasiMaki sobre una de tus solicitudes, cotizaciones o contrataciones.', '', `Revísalo aquí: ${enlace}`];
  return { asunto: asuntoAviso, texto: [...cuerpo, ...pie].join('\n') };
}
