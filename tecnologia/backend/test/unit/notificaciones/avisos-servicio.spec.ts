import { describe, expect, jest, test } from '@jest/globals';
import { ConflictoReintentable } from '../../../src/compartido/aplicacion/reintento-concurrencia.js';
import type { ResultadoIdempotente } from '../../../src/compartido/aplicacion/idempotencia.js';
import type { ContextoTransaccion } from '../../../src/compartido/aplicacion/transaccion.js';
import { ErrorAplicacion } from '../../../src/compartido/dominio/errores.js';
import { AvisosServicio, type DependenciasDeAvisos } from '../../../src/modulos/notificaciones/aplicacion/avisos-servicio.js';
import { codificarCursor } from '../../../src/modulos/notificaciones/aplicacion/cursor.js';
import type { FilaDeAviso } from '../../../src/modulos/notificaciones/aplicacion/puertos/avisos.js';

// T016 a T018 · Casos de uso de la bandeja con dobles: validaciones, enriquecimiento con plazo, 404 idéntico, idempotencia y traducción.
const cuenta = '44444444-4444-4444-8444-444444444444'; const avisoId = '11111111-1111-4111-8111-111111111111'; const contratacionId = '22222222-2222-4222-8222-222222222222';
const tx = {} as ContextoTransaccion;
const fila = (extra: Partial<FilaDeAviso> = {}): FilaDeAviso => ({ id: avisoId, tipo: 'SELECCION_RECIBIDA', solicitudId: '33333333-3333-4333-8333-333333333333', contratacionId,
  creadoEn: new Date('2026-12-03T10:00:00.000Z'), creadoEnMicros: '2026-12-03T10:00:00.000000Z', leidoEn: null, ...extra });
const codigoDe = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { return e instanceof ErrorAplicacion ? `${e.http}:${e.codigo}` : `otro:${String(e)}`; } return 'ok'; };

function crear(extra: Partial<DependenciasDeAvisos> = {}) {
  const repositorio = { listar: jest.fn(async (..._a: unknown[]) => ({ filas: [fila()], hayMas: false })), contarNoLeidos: jest.fn(async (..._a: unknown[]) => 3), prioritarios: jest.fn(async (..._a: unknown[]) => [fila()]),
    marcarLeido: jest.fn(async (_c: string, _a: string, ahora: Date, ..._t: unknown[]) => fila({ leidoEn: ahora })) };
  const plazos = { abiertosPara: jest.fn(async (..._a: unknown[]) => new Map([[contratacionId, new Date('2026-12-04T10:00:00.000Z')]])) };
  const ejecutar002 = jest.fn<DependenciasDeAvisos['idempotencia']['ejecutar002']>(async (s, trabajo) => { await s.autorizar(tx); return trabajo(tx); });
  const exigir = jest.fn(async (..._a: unknown[]) => ({ cuentaId: cuenta }));
  const d = { repositorio, plazos, idempotencia: { ejecutar002 }, identidades: { exigir }, traducirEscritura: <T>(t: () => Promise<T>) => t(), ahora: () => new Date('2026-12-03T12:00:00.000Z'), ...extra } as unknown as DependenciasDeAvisos;
  return { s: new AvisosServicio(d), repositorio, plazos, ejecutar002, exigir };
}
const actor = { token: 't', cuentaId: cuenta };

describe('listar', () => {
  test('valores por omisión, vista sin estado de entrega y con el plazo del aviso prioritario', async () => {
    const { s, repositorio } = crear();
    const r = await s.listar(actor, {});
    expect(repositorio.listar).toHaveBeenCalledWith(cuenta, { filtro: 'TODOS', limite: 20 });
    expect(r.siguienteCursor).toBeNull();
    expect(r.avisos[0]).toEqual({ avisoId, tipo: 'SELECCION_RECIBIDA', familia: 'CONTRATACION', titulo: expect.any(String), mensaje: expect.any(String), creadoEn: '2026-12-03T10:00:00.000Z', leido: false, leidoEn: null,
      enlace: `/contrataciones/${contratacionId}`, requiereRespuesta: { venceEn: '2026-12-04T10:00:00.000Z' } });
    expect(JSON.stringify(r)).not.toMatch(/entrega_correo|intentos|lease|motivo|cuenta/);
  });
  test('sin plazo abierto, el aviso prioritario no trae requiereRespuesta; los demás tipos nunca consultan plazos', async () => {
    const a = crear({ plazos: { abiertosPara: jest.fn(async (..._a: unknown[]) => new Map()) } });
    expect((await a.s.listar(actor, {})).avisos[0]!.requiereRespuesta).toBeNull();
    const b = crear(); b.repositorio.listar.mockResolvedValueOnce({ filas: [fila({ tipo: 'CIERRE_SOLICITADO' })], hayMas: false });
    expect((await b.s.listar(actor, {})).avisos[0]!.requiereRespuesta).toBeNull(); expect(b.plazos.abiertosPara).not.toHaveBeenCalled();
  });
  test('devuelve el cursor de la última fila solo si hay más', async () => {
    const { s, repositorio } = crear(); repositorio.listar.mockResolvedValueOnce({ filas: [fila()], hayMas: true });
    const r = await s.listar(actor, { limite: 1 });
    expect(r.siguienteCursor).toBe(codificarCursor('2026-12-03T10:00:00.000000Z', avisoId));
  });
  test.each([[{ filtro: 'OTRO' }], [{ limite: 0 }], [{ limite: 51 }], [{ limite: 1.5 }], [{ cursor: '***' }]])('rechaza %j con 400', async (consulta) => {
    expect(await codigoDe(() => crear().s.listar(actor, consulta))).toBe('400:DATOS_INVALIDOS');
  });
});

describe('resumir', () => {
  test('contador acotado y avisos con plazo abierto', async () => {
    const { s, repositorio, plazos } = crear();
    const r = await s.resumir(actor);
    expect(repositorio.contarNoLeidos).toHaveBeenCalledWith(cuenta, 1000); expect(repositorio.prioritarios).toHaveBeenCalledWith(cuenta, 100); expect(plazos.abiertosPara).toHaveBeenCalledWith(cuenta, [contratacionId]);
    expect(r.noLeidos).toBe(3); expect(r.requierenRespuesta).toHaveLength(1);
  });
  test('con más de 20 candidatos abiertos devuelve solo los 20 más recientes y en su orden, y consulta el plazo únicamente de los candidatos', async () => {
    const ids = Array.from({ length: 25 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
    const candidatos = ids.map((c, i) => fila({ id: `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`, contratacionId: c }));
    const abiertos = jest.fn(async (..._a: unknown[]) => new Map(ids.map(c => [c, new Date('2026-12-04T10:00:00.000Z')])));
    const { s, repositorio } = crear({ plazos: { abiertosPara: abiertos } });
    repositorio.prioritarios.mockImplementation(async (..._a: unknown[]) => candidatos);
    const r = await s.resumir(actor);
    expect(r.requierenRespuesta.map(a => a.avisoId)).toEqual(candidatos.slice(0, 20).map(f => f.id));
    expect(abiertos).toHaveBeenCalledWith(cuenta, ids);
  });
  test('sin plazos abiertos no hay avisos que requieran respuesta', async () => {
    const { s } = crear({ plazos: { abiertosPara: jest.fn(async (..._a: unknown[]) => new Map()) } });
    expect((await s.resumir(actor)).requierenRespuesta).toEqual([]);
  });
});

describe('marcarLeido', () => {
  test('pasa a la idempotencia el actor, PATCH, la ruta lógica, la clave y el cuerpo; devuelve el aviso leído', async () => {
    const { s, ejecutar002, repositorio } = crear();
    const r = await s.marcarLeido(actor, 'clave-123456789012', avisoId.toUpperCase(), { leido: true });
    expect(ejecutar002.mock.calls[0]![0]).toMatchObject({ actor: cuenta, metodo: 'PATCH', rutaLogica: '/avisos/{avisoId}', clave: 'clave-123456789012', ids: { avisoId }, cuerpo: { leido: true } });
    expect(repositorio.marcarLeido).toHaveBeenCalledWith(cuenta, avisoId, new Date('2026-12-03T12:00:00.000Z'), tx);
    expect(r.http).toBe(200); expect((r.cuerpo as { leido: boolean }).leido).toBe(true);
  });
  test('ajeno o inexistente: 404 RECURSO_NO_DISPONIBLE idéntico; identificador mal formado, el mismo 404', async () => {
    const { s, repositorio } = crear(); repositorio.marcarLeido.mockResolvedValueOnce(null as never);
    expect(await codigoDe(() => s.marcarLeido(actor, 'clave-123456789012', avisoId, { leido: true }))).toBe('404:RECURSO_NO_DISPONIBLE');
    expect(await codigoDe(() => crear().s.marcarLeido(actor, 'clave-123456789012', 'no-es-uuid', { leido: true }))).toBe('404:RECURSO_NO_DISPONIBLE');
  });
  test.each([[{ leido: false }], [{}], [{ leido: true, extra: 1 }], [null], ['x'], [{ leido: 'true' }]])('cuerpo %j: 400 DATOS_INVALIDOS y no toca nada', async (cuerpo) => {
    const { s, ejecutar002 } = crear();
    expect(await codigoDe(() => s.marcarLeido(actor, 'clave-123456789012', avisoId, cuerpo))).toBe('400:DATOS_INVALIDOS'); expect(ejecutar002).not.toHaveBeenCalled();
  });
  test('un conflicto reintentable se repite y termina en 409 CONFLICTO_CONCURRENTE tras tres intentos', async () => {
    const { s, ejecutar002 } = crear(); ejecutar002.mockImplementation(async () => { throw new ConflictoReintentable(); });
    expect(await codigoDe(() => s.marcarLeido(actor, 'clave-123456789012', avisoId, { leido: true }))).toBe('409:CONFLICTO_CONCURRENTE'); expect(ejecutar002).toHaveBeenCalledTimes(3);
  });
  test('la sesión se revalida antes de abrir la transacción', async () => {
    const { s, exigir } = crear(); await s.marcarLeido(actor, 'clave-123456789012', avisoId, { leido: true }); expect(exigir).toHaveBeenCalledWith('t');
  });
  test('un replay devuelve el resultado almacenado sin volver a escribir', async () => {
    const guardado: ResultadoIdempotente = { http: 200, cuerpo: { replay: true } };
    const { s, repositorio } = crear({ idempotencia: { ejecutar002: async () => guardado } });
    expect(await s.marcarLeido(actor, 'clave-123456789012', avisoId, { leido: true })).toBe(guardado); expect(repositorio.marcarLeido).not.toHaveBeenCalled();
  });
});
