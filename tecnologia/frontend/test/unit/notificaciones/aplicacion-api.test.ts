import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ErrorApi } from '../../../src/features/usuarios-acceso/aplicacion/puertos.js';
import { anuncioDeNuevos, lineaDePlazo, mensajeDeFalloDeAvisos, mensajeDeVacio, nombreDeCampana, textoDeContador, unirPaginas } from '../../../src/features/notificaciones/aplicacion/avisos.js';
import { crearEstadoDeAvisos } from '../../../src/features/notificaciones/aplicacion/estado-avisos.js';
import { crearApiAvisos } from '../../../src/features/notificaciones/infraestructura/api-avisos.js';
import type { Aviso } from '../../../src/features/notificaciones/modelos/avisos.js';

const aviso = (n: number, extra: Partial<Aviso> = {}): Aviso => ({ avisoId: `aaaaaaaa-0000-4000-8000-00000000000${n}`, tipo: 'CIERRE_SOLICITADO', familia: 'SEGUIMIENTO', titulo: `Aviso ${n}`, mensaje: 'Mensaje', creadoEn: '2031-03-10T14:00:00.000Z',
  leido: false, leidoEn: null, enlace: '/contrataciones/x', requiereRespuesta: null, ...extra });

test.each([[0, ''], [-3, ''], [1, '1'], [99, '99'], [100, '99+'], [1000, '99+']])('el contador de la campana para %i es «%s»', (n, texto) => { expect(textoDeContador(n)).toBe(texto); });
test('el nombre accesible de la campana dice la cantidad con palabras', () => {
  expect(nombreDeCampana(0)).toBe('Avisos, ninguno sin leer'); expect(nombreDeCampana(1)).toBe('Avisos, 1 sin leer'); expect(nombreDeCampana(7)).toBe('Avisos, 7 sin leer'); expect(nombreDeCampana(100)).toBe('Avisos, más de 99 sin leer');
  expect(anuncioDeNuevos(1)).toBe('Tienes 1 aviso nuevo.'); expect(anuncioDeNuevos(3)).toBe('Tienes 3 avisos nuevos.');
});
test('el plazo se dice con la fecha y el tiempo restante; vencido, se dice sin ofrecer una acción', () => {
  const ahora = new Date('2031-03-10T12:00:00.000Z');
  expect(lineaDePlazo(aviso(1), ahora)).toBe('');
  expect(lineaDePlazo(aviso(1, { requiereRespuesta: { venceEn: '2031-03-10T20:00:00.000Z' } }), ahora)).toMatch(/^Responde antes del .* · quedan .*\.$/);
  expect(lineaDePlazo(aviso(1, { requiereRespuesta: { venceEn: '2031-03-10T11:00:00.000Z' } }), ahora)).toBe('El plazo para responder terminó.');
});
test('los mensajes de vacío y de error no reproducen datos del servidor', () => {
  expect(mensajeDeVacio('NO_LEIDOS')).toBe('No tienes avisos sin leer.'); expect(mensajeDeVacio('TODOS')).toMatch(/Aún no tienes avisos/);
  expect(mensajeDeFalloDeAvisos(new ErrorApi(404, 'RECURSO_NO_DISPONIBLE', 'detalle interno del servidor'))).toBe('Este aviso ya no está disponible.');
  expect(mensajeDeFalloDeAvisos(new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'pg: connection refused'))).not.toContain('pg');
  expect(mensajeDeFalloDeAvisos(new Error('boom'))).toBe('No se pudieron cargar tus avisos. Inténtalo de nuevo.');
});
test('unir páginas no repite avisos y conserva el orden', () => {
  expect(unirPaginas([aviso(1), aviso(2)], [aviso(2), aviso(3)]).map(a => a.titulo)).toEqual(['Aviso 1', 'Aviso 2', 'Aviso 3']);
});

let pedidos: { url: string; init: RequestInit }[];
beforeEach(() => {
  pedidos = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { pedidos.push({ url, init }); return new Response(JSON.stringify({ avisos: [], siguienteCursor: null, noLeidos: 0, requierenRespuesta: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

test('el cliente HTTP usa las tres operaciones del contrato con Bearer, sin caché y con Idempotency-Key solo al marcar', async () => {
  const api = crearApiAvisos(() => 'token-ficticio', () => undefined);
  await api.listar({ filtro: 'NO_LEIDOS', cursor: 'abc_-', limite: 20 }); await api.listar({ filtro: 'TODOS' }); await api.resumir(); await api.marcarLeido('id/raro', 'clave-1234567890123');
  expect(pedidos.map(p => `${p.init.method} ${p.url}`)).toEqual(['GET /api/v1/avisos?filtro=NO_LEIDOS&limite=20&cursor=abc_-', 'GET /api/v1/avisos?filtro=TODOS', 'GET /api/v1/avisos/resumen', 'PATCH /api/v1/avisos/id%2Fraro']);
  for (const p of pedidos) { const h = new Headers(p.init.headers); expect(h.get('Authorization')).toBe('Bearer token-ficticio'); expect(p.init.cache).toBe('no-store'); expect(p.init.credentials).toBe('same-origin'); }
  expect(new Headers(pedidos[0]!.init.headers).get('Idempotency-Key')).toBeNull();
  expect(new Headers(pedidos[3]!.init.headers).get('Idempotency-Key')).toBe('clave-1234567890123'); expect(JSON.parse(String(pedidos[3]!.init.body))).toEqual({ leido: true });
});
test('un 401 invalida la sesión y un error del contrato se convierte en ErrorApi', async () => {
  const invalidar = vi.fn(); vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ codigo: 'NO_AUTENTICADO', mensaje: 'x' }), { status: 401 })));
  await expect(crearApiAvisos(() => undefined, invalidar).resumir()).rejects.toMatchObject({ codigo: 'NO_AUTENTICADO' }); expect(invalidar).toHaveBeenCalledOnce();
});

test('el estado compartido consulta al iniciar, cada minuto con la pestaña visible, descarta consultas antiguas y se borra al detener', async () => {
  vi.useFakeTimers(); const resumir = vi.fn(async () => ({ noLeidos: 3, requierenRespuesta: [] as Aviso[] }));
  const estado = crearEstadoDeAvisos({ resumir }, 60_000); const oyente = vi.fn(); estado.suscribir(oyente);
  estado.iniciar(); await vi.advanceTimersByTimeAsync(0);
  expect(estado.obtener()).toMatchObject({ cargado: true, noLeidos: 3, error: false }); expect(resumir).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(60_000); expect(resumir).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(180_000); expect(resumir).toHaveBeenCalledTimes(5);
  estado.alMarcarLeido(aviso(1)); expect(estado.obtener().noLeidos).toBe(2); estado.alMarcarLeido(aviso(2, { leido: true })); expect(estado.obtener().noLeidos).toBe(2);
  estado.detener(); expect(estado.obtener()).toEqual({ cargado: false, noLeidos: 0, requierenRespuesta: [], error: false });
  await vi.advanceTimersByTimeAsync(120_000); expect(resumir).toHaveBeenCalledTimes(5);
});
test('un fallo conserva el último valor conocido, lo marca y se recupera en la siguiente consulta', async () => {
  vi.useFakeTimers(); let falla = false;
  const estado = crearEstadoDeAvisos({ resumir: async () => { if (falla) throw new Error('red'); return { noLeidos: 4, requierenRespuesta: [] }; } }, 60_000);
  estado.iniciar(); await vi.advanceTimersByTimeAsync(0); falla = true; await vi.advanceTimersByTimeAsync(60_000);
  expect(estado.obtener()).toMatchObject({ cargado: true, noLeidos: 4, error: true }); falla = false; await vi.advanceTimersByTimeAsync(60_000);
  expect(estado.obtener()).toMatchObject({ noLeidos: 4, error: false }); estado.detener();
});
test('una consulta lenta que termina después de detener no revive el estado', async () => {
  let soltar!: (v: { noLeidos: number; requierenRespuesta: Aviso[] }) => void;
  const estado = crearEstadoDeAvisos({ resumir: () => new Promise(r => { soltar = r; }) }); estado.iniciar(); estado.detener(); soltar({ noLeidos: 9, requierenRespuesta: [] });
  await Promise.resolve(); expect(estado.obtener().cargado).toBe(false);
});
test('el contador no baja de cero ni se descuenta dos veces', () => {
  const estado = crearEstadoDeAvisos({ resumir: async () => ({ noLeidos: 0, requierenRespuesta: [] }) }); estado.alMarcarLeido(aviso(1)); expect(estado.obtener().noLeidos).toBe(0);
});
