import { describe, expect, jest, test } from '@jest/globals';
import { SmtpNodemailer } from '../../../src/modulos/notificaciones/infraestructura/smtp.js';

// T024 · La ampliación de `EnvioCorreo` es aditiva: sin `messageId` ni cabeceras, los correos de seguridad de la 001 salen exactamente como antes.
function transporte() {
  const s = new SmtpNodemailer({ host: '127.0.0.1', port: 1, secure: false, from: 'pruebas@example.invalid', validacion: true });
  const sendMail = jest.fn(async (_m: Record<string, unknown>) => ({}));
  (s as unknown as { transporte: { sendMail: typeof sendMail } }).transporte = { sendMail };
  return { s, sendMail };
}
describe('SmtpNodemailer', () => {
  test('sin messageId ni cabeceras mantiene el comportamiento de la 001', async () => {
    const { s, sendMail } = transporte();
    await s.enviar({ id: 'abc', destinatario: 'a@example.invalid', asunto: 'Asunto', texto: 'Texto' });
    const m = sendMail.mock.calls[0]![0];
    expect(m['messageId']).toBe('<abc@seguridad.invalid>'); expect(Object.hasOwn(m, 'headers')).toBe(false);
    expect(m).toMatchObject({ from: 'pruebas@example.invalid', to: 'a@example.invalid', subject: 'Asunto', text: 'Texto' });
  });
  test('con messageId y cabeceras los usa tal cual', async () => {
    const { s, sendMail } = transporte();
    await s.enviar({ id: 'abc', destinatario: 'a@example.invalid', asunto: 'A', texto: 'T', messageId: '<x@wasimaki.example>', cabeceras: { 'Auto-Submitted': 'auto-generated' } });
    expect(sendMail.mock.calls[0]![0]).toMatchObject({ messageId: '<x@wasimaki.example>', headers: { 'Auto-Submitted': 'auto-generated' } });
  });
  test('un fallo del proveedor se traduce a DEPENDENCIA_NO_DISPONIBLE sin detalles internos', async () => {
    const { s, sendMail } = transporte(); sendMail.mockRejectedValue(new Error('ECONNREFUSED 10.0.0.1:25'));
    await expect(s.enviar({ id: 'abc', destinatario: 'a@example.invalid', asunto: 'A', texto: 'T' })).rejects.toMatchObject({ http: 503, codigo: 'DEPENDENCIA_NO_DISPONIBLE' });
    await expect(s.enviar({ id: 'abc', destinatario: 'a@example.invalid', asunto: 'A', texto: 'T' }).catch(e => String(e.message))).resolves.not.toContain('10.0.0.1');
  });
});
