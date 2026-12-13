import { expect, test } from '@jest/globals';
import sharp from 'sharp';
import type { S3Client } from '@aws-sdk/client-s3';
import type { DataSource } from 'typeorm';
import { conDiagnostico, trazarEtapa } from '../../../src/compartido/infraestructura/diagnostico-fallos.js';
import type { UnidadDeTrabajoPostgres } from '../../../src/compartido/infraestructura/postgres/unidad-de-trabajo.js';
import type { Idempotencia } from '../../../src/compartido/aplicacion/idempotencia.js';
import { ErrorAplicacion } from '../../../src/modulos/usuarios-acceso/dominio/errores.js';
import { PRIVACIDAD_VERSION } from '../../../src/modulos/usuarios-acceso/dominio/cuenta.js';
import { RegistrarCuenta } from '../../../src/modulos/usuarios-acceso/aplicacion/registrar-cuenta.js';
import type { RepositorioRegistro } from '../../../src/modulos/usuarios-acceso/aplicacion/puertos/puertos.js';
import { FotografiasS3 } from '../../../src/modulos/usuarios-acceso/infraestructura/almacenamiento/fotografias-s3.js';

const privado = 'secreto-persona@example.invalid';
const contrasena = 'valor completo de prueba sin mezclar';
const entrada = (fotografia?: { contenidoBase64: string; tipoContenido: 'image/png' }) => ({
  nombreMostrar: 'Constructora de prueba', correo: 'persona@example.invalid', contrasena, confirmacionContrasena: contrasena,
  perfiles: ['cliente' as const], politicaPrivacidadAceptada: true as const, politicaPrivacidadVersion: PRIVACIDAD_VERSION, ...(fotografia ? { fotografia } : {}),
});
const idempotencia: Idempotencia = { ejecutar: async (_s, trabajo) => trabajo({ id: 'tx-ficticia' }) };
const hash = { crear: async () => '$argon2id$ficticio', verificar: async () => false };
const catalogo = { preparada: async () => true, rechazada: async () => false };
const reloj = { ahora: () => new Date('2026-12-08T00:00:00Z') };
const secretos = { uuid: () => '550e8400-e29b-41d4-a716-446655440000', secreto: () => { throw new Error('No debe emitir credenciales.'); }, digest: () => new Uint8Array() };
const sinFotos = { almacenar: async () => { throw new Error('No debe almacenar.'); }, leerPropia: async () => { throw new Error(); }, eliminarObjeto: async () => undefined };

test('registro: un fallo SQL de persistencia se anota como registro.persistencia con SQLSTATE y sin datos de la petición', async () => {
  const eventos: string[] = [];
  const fallo = Object.assign(new Error(privado), { name: 'QueryFailedError', driverError: { code: '42501', detail: privado }, query: privado, parameters: [privado] });
  const repositorio = { crear: async () => { throw fallo; } } as unknown as RepositorioRegistro;
  const registrar = new RegistrarCuenta(trazarEtapa(repositorio, 'registro.persistencia'), idempotencia, trazarEtapa(hash, 'registro.hash'), trazarEtapa(catalogo, 'registro.politica'), reloj, secretos, trazarEtapa(sinFotos, 'registro.fotografia'));
  await expect(conDiagnostico('POST', '/cuentas', v => eventos.push(v), () => registrar.ejecutar(entrada(), 'clave-ficticia-128-bits'))).rejects.toBe(fallo);
  expect(eventos).toHaveLength(1);
  expect(JSON.parse(eventos[0]!)).toMatchObject({ ruta: '/cuentas', etapa: 'registro.persistencia', excepcion: { clase: 'QueryFailedError', codigo: '42501' } });
  expect(eventos.join('').includes(privado)).toBe(false); expect(eventos.join('').includes(contrasena)).toBe(false);
});

test('registro: el rechazo S3 de la fotografía conserva la causa del SDK y la etapa registro.fotografia, sin bucket, clave ni mensaje', async () => {
  const eventos: string[] = [];
  const png = (await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer()).toString('base64');
  const cliente = { send: async () => { throw Object.assign(new Error(privado), { name: 'InvalidAccessKeyId', $metadata: { httpStatusCode: 403, requestId: privado }, $response: privado }); } } as unknown as S3Client;
  const fotos = new FotografiasS3(cliente, `bucket-${privado}`, {} as DataSource, {} as UnidadDeTrabajoPostgres);
  const escrituras: unknown[] = [];
  const repositorio = { crear: async (...a: unknown[]) => { escrituras.push(a); } } as unknown as RepositorioRegistro;
  const registrar = new RegistrarCuenta(trazarEtapa(repositorio, 'registro.persistencia'), idempotencia, trazarEtapa(hash, 'registro.hash'), trazarEtapa(catalogo, 'registro.politica'), reloj, secretos, trazarEtapa(fotos, 'registro.fotografia'));
  await expect(conDiagnostico('POST', '/cuentas', v => eventos.push(v), () => registrar.ejecutar(entrada({ contenidoBase64: png, tipoContenido: 'image/png' }), 'clave-ficticia-128-bits'))).rejects.toMatchObject({ http: 503, codigo: 'DEPENDENCIA_NO_DISPONIBLE' });
  expect(escrituras).toHaveLength(0);
  const [causa, etapa] = eventos.map(v => JSON.parse(v));
  expect(eventos).toHaveLength(2);
  expect(causa).toMatchObject({ etapa: 'almacenamiento.objeto', excepcion: { clase: 'InvalidAccessKeyId', estadoHttp: 403 } });
  expect(causa.excepcion.origenes.map((o: { archivo: string }) => o.archivo)).toContain('fotografias-s3.ts');
  expect(etapa).toMatchObject({ etapa: 'registro.fotografia', excepcion: { clase: 'ErrorAplicacion', codigo: 'DEPENDENCIA_NO_DISPONIBLE', estadoHttp: 503 } });
  expect(causa.peticionId).toBe(etapa.peticionId);
  expect(eventos.join('').includes(privado)).toBe(false); expect(eventos.join('').includes(png)).toBe(false);
});

test('trazarEtapa no anota rechazos contractuales < 500 y conserva valores y this del puerto', async () => {
  const eventos: string[] = [];
  class Puerto { private n = 1; async sumar(x: number) { return this.n + x; } async rechazar() { throw new ErrorAplicacion(409, 'CORREO_EN_USO', 'Ese correo ya está registrado.'); } }
  const puerto = trazarEtapa(new Puerto(), 'registro.persistencia');
  await conDiagnostico('POST', '/cuentas', v => eventos.push(v), async () => {
    await expect(puerto.sumar(2)).resolves.toBe(3);
    await expect(puerto.rechazar()).rejects.toMatchObject({ http: 409 });
  });
  expect(eventos).toHaveLength(0);
});
