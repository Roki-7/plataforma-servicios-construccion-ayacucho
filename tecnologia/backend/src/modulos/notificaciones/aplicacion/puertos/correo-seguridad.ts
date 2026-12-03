/** `messageId` y `cabeceras` son opcionales y los usa solo el correo de negocio (006); sin ellos, el comportamiento de los correos de seguridad de la 001 no cambia. */
export interface EnvioCorreo { readonly id: string; readonly destinatario: string; readonly asunto: string; readonly texto: string; readonly messageId?: string; readonly cabeceras?: Readonly<Record<string, string>> }
export interface TransporteCorreo { enviar(correo: EnvioCorreo): Promise<void> }
