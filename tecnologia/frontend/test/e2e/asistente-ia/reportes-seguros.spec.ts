/**
 * T036 · Verificación del reporte seguro con un fallo real y esperado (`test.fail()`): la prueba escribe una descripción ficticia sensible en la página y
 * falla con un mensaje que contiene esa descripción y la credencial ficticia. Playwright genera `error-context.md` (instantánea ARIA con el valor del campo) y
 * el JUnit guarda el mensaje; el reporte seguro debe redactarlos. El escaneo posterior de la evidencia lo hace el propio reporte (fase `fin`) y el informe T037.
 * Solo se ejecuta en un proyecto: la redacción no depende del navegador.
 */
import { expect, test } from '@playwright/test';
import { registrarSensible007, sentinelaCredencial007 } from '../../soporte/asistente-ia/reportes-seguros.js';

const cuentas = JSON.parse(process.env['E2E_007_CUENTAS'] ?? '{}') as { cliente: string };
const contrasena = process.env['E2E_007_CONTRASENA'] ?? '';
const sentinelaTexto007 = 'Coordinar con Rosa Centinela Ficticia la obra';

test('T036 · un fallo con texto y credencial ficticios no deja sentinelas en las evidencias', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-1366', 'La redacción es independiente del navegador.');
  test.fail(true, 'Fallo intencionado para generar error-context.md y mensaje de error con sentinelas.');
  registrarSensible007(sentinelaTexto007);
  await page.goto('/acceso');
  await page.getByLabel('Correo').fill(cuentas.cliente);
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL('**/cuenta');
  await page.goto('/buscar');
  const campo = page.getByRole('region', { name: 'Describa lo que necesita' }).getByLabel('Descripción del trabajo');
  await campo.fill(sentinelaTexto007);
  await expect(campo, `${sentinelaTexto007} ${sentinelaCredencial007}`).toHaveValue('otro valor', { timeout: 1000 });
});
