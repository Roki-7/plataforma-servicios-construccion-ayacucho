import { afterEach, expect, test, vi } from 'vitest';
import { ErrorApi } from '../../../src/features/usuarios-acceso/aplicacion/puertos.js';
import { anticiparFechaLimite, explicacionDeContratacion, falloDeContratacion, motivosParaNoElegir, plazoVencido, tiempoRestante } from '../../../src/features/contrataciones/aplicacion/contratacion.js';
import { crearApiContrataciones } from '../../../src/features/contrataciones/infraestructura/api-contrataciones.js';
import type { Contratacion } from '../../../src/features/contrataciones/modelos/contratacion.js';

const id = '12345678-1234-4321-8123-123456789123';
const ahora = new Date('2031-03-10T15:00:00.000Z');
const contratacion = (extra: Partial<Contratacion> = {}): Contratacion => ({
  contratacionId: id, solicitudId: id, cotizacionId: id, estado: 'EN_CONFIRMACION', rol: 'CLIENTE', prestadorId: 'p1', precioCentimos: 120000,
  fechaLimite: '2031-03-11T15:00:00.000Z', version: 1, acciones: [], creadaEn: '2031-03-10T15:00:00.000Z', actualizadaEn: '2031-03-10T15:00:00.000Z', ...extra,
});

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

test('el plazo anticipado es el menor entre 24 horas y la vigencia, y no existe si la vigencia ya pasó', () => {
  const largo = anticiparFechaLimite('2031-12-31T00:00:00.000Z', ahora)!;
  expect(largo.limite.toISOString()).toBe('2031-03-11T15:00:00.000Z'); expect(largo.porVigencia).toBe(false);
  const corto = anticiparFechaLimite('2031-03-10T18:00:00.000Z', ahora)!;
  expect(corto.limite.toISOString()).toBe('2031-03-10T18:00:00.000Z'); expect(corto.porVigencia).toBe(true);
  expect(anticiparFechaLimite('2031-03-10T15:00:00.000Z', ahora)).toBeUndefined();
  expect(anticiparFechaLimite('no es una fecha', ahora)).toBeUndefined();
});

test('el tiempo restante redondea los minutos hacia arriba y nunca promete más de lo real', () => {
  expect(tiempoRestante('2031-03-10T18:20:00.000Z', ahora)).toBe('3 h 20 min');
  expect(tiempoRestante('2031-03-10T16:00:00.000Z', ahora)).toBe('1 h');
  expect(tiempoRestante('2031-03-10T15:45:00.000Z', ahora)).toBe('45 min');
  expect(tiempoRestante('2031-03-10T15:00:10.000Z', ahora)).toBe('1 min');
  expect(tiempoRestante('2031-03-10T15:00:00.000Z', ahora)).toBe('vencido');
  expect(tiempoRestante('basura', ahora)).toBe('vencido');
});

test('el plazo vencido solo aplica a una contratación pendiente', () => {
  expect(plazoVencido(contratacion({ fechaLimite: '2031-03-10T14:59:00.000Z' }), ahora)).toBe(true);
  expect(plazoVencido(contratacion({ estado: 'CONFIRMADA', fechaLimite: '2031-03-10T14:59:00.000Z' }), ahora)).toBe(false);
  expect(plazoVencido(contratacion(), ahora)).toBe(false);
});

test('cada estado se explica a cada participante sin afirmar que se avisó a nadie', () => {
  const estados = ['EN_CONFIRMACION', 'CONFIRMADA', 'RECHAZADA', 'VENCIDA', 'CANCELADA'] as const;
  for (const estado of estados) for (const rol of ['CLIENTE', 'PRESTADOR'] as const) {
    const texto = explicacionDeContratacion({ estado, causa: estado === 'CANCELADA' ? 'SOLICITUD_EDITADA' : null, rol, fechaLimite: '2031-03-11T15:00:00.000Z' }, ahora);
    expect(texto.length).toBeGreaterThan(20);
    expect(texto).not.toMatch(/te avisamos|notificamos|enviamos un correo|recibirás un aviso/i);
  }
  expect(explicacionDeContratacion({ estado: 'EN_CONFIRMACION', causa: null, rol: 'PRESTADOR', fechaLimite: '2031-03-10T14:00:00.000Z' }, ahora)).toMatch(/terminó/);
  expect(explicacionDeContratacion({ estado: 'EN_CONFIRMACION', causa: null, rol: 'CLIENTE', fechaLimite: '2031-03-11T15:00:00.000Z' }, ahora)).toMatch(/retirar la selección/);
});

test('los motivos para no elegir salen de lo que ya muestra la cotización, sin duplicados', () => {
  const base = { estado: 'ACTIVA', seleccionPendiente: false, solicitudCerrada: false, motivosNoAceptable: [] as never[], versionVigente: { tipo: 'DEFINITIVA' } };
  expect(motivosParaNoElegir(base as never)).toEqual([]);
  expect(motivosParaNoElegir({ ...base, versionVigente: { tipo: 'ESTIMADA' } } as never)).toEqual(['ESTIMADA']);
  expect(motivosParaNoElegir({ ...base, seleccionPendiente: true, motivosNoAceptable: ['SELECCION_PENDIENTE', 'VENCIDA'] } as never)).toEqual(['SELECCION_PENDIENTE', 'VENCIDA']);
});

test('los fallos del servidor se traducen y los obsoletos piden recargar; los de red no revelan detalles', () => {
  expect(falloDeContratacion(new ErrorApi(409, 'VERSION_DESACTUALIZADA', 'x'))).toMatchObject({ recargar: true });
  expect(falloDeContratacion(new ErrorApi(409, 'SELECCION_VENCIDA', 'x')).mensaje).toMatch(/plazo/);
  expect(falloDeContratacion(new ErrorApi(403, 'COTIZACION_PROPIA', 'x'))).toMatchObject({ recargar: false });
  expect(falloDeContratacion(new ErrorApi(422, 'COTIZACION_NO_ACEPTABLE', 'x', [{ motivo: 'VENCIDA' }]))).toMatchObject({ recargar: true, motivos: ['VENCIDA'] });
  expect(falloDeContratacion(new ErrorApi(500, 'DESCONOCIDO', 'Texto del servidor')).mensaje).toBe('Texto del servidor');
  expect(falloDeContratacion('algo raro').mensaje).toBe('No se pudo completar la operación.');
});

test('el cliente HTTP usa las rutas del contrato, la clave de idempotencia y la versión de control', async () => {
  const fetchSimulado = vi.fn(async () => Response.json(contratacion()));
  vi.stubGlobal('fetch', fetchSimulado);
  const api = crearApiContrataciones(() => 'token-de-prueba', vi.fn());
  await api.elegir(id, 3, 'clave-1'); await api.confirmar(id, 4, 'clave-2'); await api.rechazar(id, 5, 'clave-3'); await api.retirar(id, 6, 'clave-4');
  await api.listar({ rol: 'PRESTADOR', estado: 'EN_CONFIRMACION', pagina: 2 }); await api.obtener(id); await api.historial(id, 2);
  const llamadas = fetchSimulado.mock.calls as unknown as [string, RequestInit][];
  expect(llamadas.map(([url, o]) => `${o.method} ${url}`)).toEqual([
    'POST /api/v1/contrataciones/aceptaciones', `POST /api/v1/contrataciones/${id}/confirmacion`, `POST /api/v1/contrataciones/${id}/rechazo`, `POST /api/v1/contrataciones/${id}/retiro`,
    'GET /api/v1/contrataciones?rol=PRESTADOR&estado=EN_CONFIRMACION&pagina=2', `GET /api/v1/contrataciones/${id}`, `GET /api/v1/contrataciones/${id}/historial?pagina=2`]);
  expect(JSON.parse(String(llamadas[0]![1].body))).toEqual({ cotizacionId: id, versionCotizacion: 3 });
  expect(JSON.parse(String(llamadas[1]![1].body))).toEqual({ version: 4 });
  expect(llamadas.slice(0, 4).map(([, o]) => (o.headers as Headers).get('Idempotency-Key'))).toEqual(['clave-1', 'clave-2', 'clave-3', 'clave-4']);
  expect(llamadas.every(([, o]) => (o.headers as Headers).get('Authorization') === 'Bearer token-de-prueba' && o.cache === 'no-store' && o.credentials === 'same-origin')).toBe(true);
  expect(llamadas.slice(4).every(([, o]) => !(o.headers as Headers).has('Idempotency-Key'))).toBe(true);
});

test('un 401 invalida la sesión y un corte de red se informa sin detalles', async () => {
  const invalidar = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ codigo: 'NO_AUTENTICADA', mensaje: 'x' }, { status: 401 })));
  await expect(crearApiContrataciones(() => 't', invalidar).obtener(id)).rejects.toMatchObject({ http: 401 });
  expect(invalidar).toHaveBeenCalledTimes(1);
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('socket interno 10.0.0.5'); }));
  const e = await crearApiContrataciones(() => 't', invalidar).obtener(id).catch((x: unknown) => x) as ErrorApi;
  expect(e.codigo).toBe('DEPENDENCIA_NO_DISPONIBLE'); expect(e.message).not.toMatch(/10\.0\.0\.5|socket/);
});
