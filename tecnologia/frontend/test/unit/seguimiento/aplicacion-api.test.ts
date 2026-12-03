import { afterEach, expect, test, vi } from 'vitest';
import { ErrorApi } from '../../../src/features/usuarios-acceso/aplicacion/puertos.js';
import { crearApiSeguimiento } from '../../../src/features/seguimiento/infraestructura/api-seguimiento.js';
import {
  LONGITUD_MAXIMA, etiquetasEstadoObservacion, explicacionDeSeguimiento, falloDeSeguimiento, longitudDeTexto, ordenarObservaciones, validarTexto,
} from '../../../src/features/seguimiento/aplicacion/seguimiento.js';
import { explicacionDeContratacion, etiquetasEstadoContratacion } from '../../../src/features/contrataciones/aplicacion/contratacion.js';
import type { Observacion, ResumenDeSeguimiento } from '../../../src/features/seguimiento/modelos/seguimiento.js';

const id = '12345678-1234-4321-8123-123456789123';
const resumen = (extra: Partial<ResumenDeSeguimiento> = {}): ResumenDeSeguimiento => ({ abiertas: 0, atendidas: 0, resueltas: 0, total: 0, cierreSolicitadoEn: null, finalizadaEn: null, ...extra });
afterEach(() => vi.unstubAllGlobals());

test('validarTexto exige de 10 a 1000 caracteres, cuenta caracteres reales y rechaza marcado y caracteres de control', () => {
  expect(validarTexto('', 'observación')).toMatch(/Escribe la observación/);
  expect(validarTexto('   corto  ', 'respuesta')).toMatch(/al menos 10.*llevas 5/);
  expect(validarTexto('1234567890', 'observación')).toBeUndefined();
  expect(validarTexto('a'.repeat(LONGITUD_MAXIMA), 'observación')).toBeUndefined();
  expect(validarTexto('a'.repeat(LONGITUD_MAXIMA + 1), 'respuesta')).toMatch(/hasta 1000.*llevas 1001/);
  expect(validarTexto('<b>negrita larga</b>', 'observación')).toMatch(/HTML/);
  expect(validarTexto('texto con control \u0007 dentro', 'observación')).toMatch(/no permitidos/);
  expect(validarTexto('línea uno\nlínea dos\ttabulada', 'observación')).toBeUndefined();
  expect(longitudDeTexto('😀'.repeat(9))).toBe(9); expect(validarTexto('😀'.repeat(9), 'observación')).toMatch(/al menos 10/);
  expect(longitudDeTexto('a\r\nb')).toBe(3);
});

test('las etiquetas cubren los tres estados de observación y los dos de contratación nuevos', () => {
  expect(Object.keys(etiquetasEstadoObservacion)).toEqual(['ABIERTA', 'ATENDIDA', 'RESUELTA']);
  expect(etiquetasEstadoContratacion.CIERRE_SOLICITADO).toBe('Cierre solicitado'); expect(etiquetasEstadoContratacion.FINALIZADA).toBe('Finalizada');
});

test('la explicación de la contratación y la del seguimiento cubren cada estado nuevo y cada papel, sin prometer avisos ni cierres automáticos', () => {
  for (const rol of ['CLIENTE', 'PRESTADOR'] as const) for (const estado of ['CIERRE_SOLICITADO', 'FINALIZADA'] as const) {
    const texto = explicacionDeContratacion({ estado, causa: null, rol, fechaLimite: '2031-03-11T15:00:00.000Z' });
    expect(texto.length).toBeGreaterThan(20); expect(texto).not.toMatch(/te avis|se avisó|notific|autom[aá]tic/i);
  }
  expect(explicacionDeSeguimiento('CIERRE_SOLICITADO', 'CLIENTE', resumen({ abiertas: 2 }))).toMatch(/2 observaciones abiertas.*espera/);
  expect(explicacionDeSeguimiento('CIERRE_SOLICITADO', 'CLIENTE', resumen({ atendidas: 1 }))).toMatch(/1 observación.*resueltas.*conformidad/);
  expect(explicacionDeSeguimiento('CIERRE_SOLICITADO', 'CLIENTE', resumen())).toMatch(/da tu conformidad/);
  expect(explicacionDeSeguimiento('CIERRE_SOLICITADO', 'PRESTADOR', resumen({ abiertas: 1 }))).toMatch(/debes atender/);
  expect(explicacionDeSeguimiento('CIERRE_SOLICITADO', 'PRESTADOR', resumen())).toMatch(/no hay cierre automático/);
  expect(explicacionDeSeguimiento('CONFIRMADA', 'PRESTADOR', resumen())).toMatch(/solicita el cierre/);
  expect(explicacionDeSeguimiento('FINALIZADA', 'CLIENTE', resumen())).toMatch(/finalizada/);
  expect(explicacionDeSeguimiento('RECHAZADA', 'CLIENTE', resumen())).toBe('');
});

test('los códigos del contrato se explican, indican si conviene recargar y nunca repiten datos del servidor', () => {
  const f = (codigo: string, detalles: { motivo: string }[] = []) => falloDeSeguimiento(new ErrorApi(409, codigo, 'Texto interno del servidor', detalles));
  expect(f('OBSERVACIONES_ABIERTAS')).toMatchObject({ recargar: true }); expect(f('OBSERVACIONES_ABIERTAS').mensaje).toMatch(/observaciones abiertas/);
  expect(f('OBSERVACION_NO_ABIERTA').mensaje).toMatch(/ya fue atendida/);
  expect(f('OBSERVACION_NO_ATENDIDA').mensaje).toMatch(/todavía no tiene respuesta|ya está resuelta/);
  expect(f('ESTADO_INCOMPATIBLE')).toMatchObject({ recargar: true });
  expect(f('LIMITE_DE_OBSERVACIONES').mensaje).toMatch(/demasiadas observaciones abiertas/);
  expect(f('VERSION_DESACTUALIZADA')).toMatchObject({ recargar: true });
  expect(f('SIN_PERMISO')).toMatchObject({ recargar: false });
  expect(f('DATOS_INVALIDOS', [{ motivo: 'Escriba al menos 10 caracteres.' }]).mensaje).toMatch(/Escriba al menos 10/);
  expect(f('CODIGO_NUEVO').mensaje).toBe('Texto interno del servidor');
  expect(falloDeSeguimiento('algo raro').mensaje).toBe('No se pudo completar la operación.');
  for (const c of ['RECURSO_NO_DISPONIBLE', 'CONFLICTO_CONCURRENTE', 'CLAVE_IDEMPOTENCIA_REUTILIZADA']) expect(f(c).mensaje).not.toMatch(/interno/);
});

test('ordenarObservaciones ordena por número sin mutar la lista recibida', () => {
  const o = (numero: number) => ({ numero } as Observacion);
  const lista = [o(3), o(1), o(2)];
  expect(ordenarObservaciones(lista).map(x => x.numero)).toEqual([1, 2, 3]); expect(lista.map(x => x.numero)).toEqual([3, 1, 2]);
});

test('el cliente HTTP usa las rutas del contrato, la clave de idempotencia solo en mutaciones y la versión de control', async () => {
  const fetchSimulado = vi.fn(async () => Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetchSimulado);
  const api = crearApiSeguimiento(() => 'token-de-prueba', vi.fn());
  const o = 'aaaaaaaa-1234-4321-8123-123456789123';
  await api.solicitarCierre(id, 3, 'c1'); await api.darConformidad(id, 4, 'c2'); await api.observar(id, 'Texto de la observación', 'c3');
  await api.atender(id, o, 5, 'Texto de la respuesta', 'c4'); await api.resolver(id, o, 6, 'c5'); await api.consultar(id); await api.consultar(id, 2, 5);
  const llamadas = fetchSimulado.mock.calls as unknown as [string, RequestInit][];
  expect(llamadas.map(([url, init]) => `${init.method} ${url}`)).toEqual([
    `POST /api/v1/contrataciones/${id}/cierre`, `POST /api/v1/contrataciones/${id}/conformidad`, `POST /api/v1/contrataciones/${id}/observaciones`,
    `POST /api/v1/contrataciones/${id}/observaciones/${o}/respuesta`, `POST /api/v1/contrataciones/${id}/observaciones/${o}/resolucion`,
    `GET /api/v1/contrataciones/${id}/observaciones?pagina=1&tamano=10`, `GET /api/v1/contrataciones/${id}/observaciones?pagina=2&tamano=5`]);
  expect(llamadas.slice(0, 5).map(([, init]) => JSON.parse(String(init.body)))).toEqual([{ version: 3 }, { version: 4 }, { texto: 'Texto de la observación' }, { version: 5, texto: 'Texto de la respuesta' }, { version: 6 }]);
  expect(llamadas.slice(0, 5).map(([, init]) => (init.headers as Headers).get('Idempotency-Key'))).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
  expect(llamadas.slice(5).every(([, init]) => !(init.headers as Headers).has('Idempotency-Key'))).toBe(true);
  expect(llamadas.every(([, init]) => (init.headers as Headers).get('Authorization') === 'Bearer token-de-prueba' && init.cache === 'no-store' && init.credentials === 'same-origin')).toBe(true);
});

test('un 401 invalida la sesión y un corte de red se informa sin detalles internos', async () => {
  const invalidar = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ codigo: 'NO_AUTENTICADA', mensaje: 'x' }, { status: 401 })));
  await expect(crearApiSeguimiento(() => 't', invalidar).consultar(id)).rejects.toMatchObject({ http: 401 });
  expect(invalidar).toHaveBeenCalledTimes(1);
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('socket interno 10.0.0.5'); }));
  const e = await crearApiSeguimiento(() => 't', invalidar).consultar(id).catch((x: unknown) => x) as ErrorApi;
  expect(e.codigo).toBe('DEPENDENCIA_NO_DISPONIBLE'); expect(e.message).not.toMatch(/10\.0\.0\.5/);
});
