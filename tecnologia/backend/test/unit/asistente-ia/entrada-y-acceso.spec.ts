import { describe, expect, it, jest } from '@jest/globals';
import { ErrorAplicacion } from '../../../src/compartido/dominio/errores.js';
import { configurarAsistencia007 } from '../../../src/composicion/configuracion-asistencia-007.js';
import { autorizarAsistencia } from '../../../src/modulos/catalogo/presentacion/autorizacion-asistencia.js';
import { validarDescripcionAsistida } from '../../../src/modulos/catalogo/aplicacion/validar-descripcion-asistida.js';
import { evaluarPrivacidad } from '../../../src/modulos/catalogo/infraestructura/privacidad-descripcion.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';

const token = 't'.repeat(43);

describe('autorización de la asistencia', () => {
  it('rechaza la falta de Bearer sin consultar 001', async () => {
    const exigir = jest.fn<Parameters<typeof autorizarAsistencia>[0]['exigir']>();
    await expect(autorizarAsistencia({ exigir }, undefined)).rejects.toMatchObject({ http: 401 });
    expect(exigir).not.toHaveBeenCalled();
  });

  it.each([401, 403])('conserva el rechazo %s de sesión o perfil', async (http) => {
    const exigir = jest.fn<Parameters<typeof autorizarAsistencia>[0]['exigir']>()
      .mockRejectedValue(new ErrorAplicacion(http, http === 401 ? 'SESION_NO_VALIDA' : 'SIN_PERMISO', 'Acceso rechazado.'));
    await expect(autorizarAsistencia({ exigir }, 'Bearer ' + token)).rejects.toMatchObject({ http });
    expect(exigir).toHaveBeenCalledWith(token, { perfilRequerido: 'cliente' });
  });

  it('obtiene la cuenta y el doble perfil de 001', async () => {
    const identidad = { cuentaId: 'cuenta007', sesionId: 'sesion007', perfiles: ['cliente', 'prestador'] } as const;
    const exigir = jest.fn<Parameters<typeof autorizarAsistencia>[0]['exigir']>().mockResolvedValue(identidad);
    await expect(autorizarAsistencia({ exigir }, 'Bearer ' + token)).resolves.toEqual({ token, identidad });
  });
});

describe('entrada, privacidad y cota local simulada', () => {
  const simulador = interpreteSimulado({ responder: () => ({ estado: 'SIN_CLASIFICACION' }) });
  const validar = (entrada: unknown, privacidad = evaluarPrivacidad, contar = simulador.cotaEntrada) =>
    validarDescripcionAsistida(entrada, privacidad, contar);

  it.each([{}, { descripcion: 1 }, { descripcion: '  ' }, { descripcion: '\ud800' }, { descripcion: '🔨'.repeat(501) },
    { descripcion: 'Pintar un muro', cuentaId: 'forjada' }, { descripcion: 'Pintar\u0000un muro' }, { descripcion: 'Pintar un muro\u007f' }])('rechaza forma inválida %#', entrada => {
    expect(() => validar(entrada)).toThrow(ErrorAplicacion);
    // D-706B: el 400 de la 007 siempre identifica el campo, a diferencia del 400 sin detalles de una ruta inexistente.
    try { validar(entrada); } catch (e) { expect(e).toMatchObject({ http: 400, codigo: 'DATOS_INVALIDOS', detalles: [{ campo: 'descripcion', motivo: expect.any(String) }] }); }
  });
  it.each([
    'Llamar al 900 000 001 para reparar el muro',
    'Mi correo es a007@example.invalid',
    'Dirección exacta: Jr. Ficción 123',
    'DNI 00000000, reparar una tubería',
    'Coordinar con Persona Ficticia',
    'Contacto parcial usuario arroba ejemplo',
  ])('bloquea datos ficticios detectables o dudosos %#', descripcion => {
    const contar = jest.fn(() => 10);
    expect(() => validar({ descripcion }, evaluarPrivacidad, contar)).toThrow('Retire');
    expect(contar).not.toHaveBeenCalled();
    expect(simulador.llamadas()).toBe(0);
  });
  it('bloquea cuando la comprobación falla', () => {
    expect(() => validar({ descripcion: 'Arreglar una fuga' }, () => { throw Error('interno'); })).toThrow('Retire');
  });
  it('admite medidas de obra y distrito sin tratar el dato como identidad', () => {
    expect(validar({ descripcion: '  Hacer un muro de 2 x 3 m en San Juan Bautista  ' }))
      .toBe('Hacer un muro de 2 x 3 m en San Juan Bautista');
  });
  it('cuenta la entrada validada y rechaza la cota superior a 2048', () => {
    const contar = jest.fn<(texto: string) => number>().mockReturnValue(2049);
    expect(() => validar({ descripcion: '  Reparar tubería  ' }, evaluarPrivacidad, contar)).toThrow('tokens');
    expect(contar).toHaveBeenCalledWith('Reparar tubería');
    expect(simulador.llamadas()).toBe(0);
  });
});

describe('composición e intérprete de prueba', () => {
  it('acepta únicamente el simulador inyectado y conserva el valor seguro', () => {
    expect(configurarAsistencia007(undefined)).toEqual({ modo: 'deshabilitada' });
    expect(() => configurarAsistencia007('gemini')).toThrow();
    expect(() => configurarAsistencia007('simulada')).toThrow();
    const interprete = interpreteSimulado({ responder: () => ({ estado: 'ACLARACION_NECESARIA' }) });
    expect(configurarAsistencia007('simulada', { interprete, demostracion: 'demo-prueba' }))
      .toMatchObject({ modo: 'simulada', interprete });
  });

  it('mide una llamada y admite reloj, cota y salida controlables', async () => {
    const signal = new AbortController().signal;
    const interprete = interpreteSimulado({ ahora: () => 0, contar: () => 90, responder: () => ({ estado: 'SIN_CLASIFICACION' }) });
    await expect(interprete.interpretar('Reparar tubería', { plazoMs: 5, signal })).resolves.toEqual({ estado: 'SIN_CLASIFICACION' });
    await expect(interprete.interpretar('Reparar tubería', { plazoMs: 0, signal })).rejects.toThrow();
    expect(interprete.cotaEntrada('Reparar tubería')).toBe(90);
    expect(interprete.llamadas()).toBe(1);
  });
});
