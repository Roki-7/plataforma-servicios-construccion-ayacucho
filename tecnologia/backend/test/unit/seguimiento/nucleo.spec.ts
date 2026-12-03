import { describe, expect, jest, test } from '@jest/globals';
import { ConflictoReintentable } from '../../../src/compartido/aplicacion/reintento-concurrencia.js';
import type { ResultadoIdempotente } from '../../../src/compartido/aplicacion/idempotencia.js';
import type { ContextoTransaccion } from '../../../src/compartido/aplicacion/transaccion.js';
import { ErrorAplicacion } from '../../../src/compartido/dominio/errores.js';
import type { ResumenDeContratacion } from '../../../src/modulos/contrataciones/api-publica.js';
import { NucleoSeguimiento, rolDe, versionValida, type DependenciasSeguimiento } from '../../../src/modulos/seguimiento/aplicacion/nucleo.js';

// T012 · Núcleo de Seguimiento con dobles: papel, versión, participación (404 frente a 403), idempotencia con reintento acotado y traducción dentro de la transacción.
const cliente = '44444444-4444-4444-8444-444444444444'; const prestador = '66666666-6666-4666-8666-666666666666'; const ajeno = '99999999-9999-4999-8999-999999999999';
const contratacionId = '11111111-1111-4111-8111-111111111111';
const resumen = { id: contratacionId, clienteCuentaId: cliente, prestadorCuentaId: prestador } as ResumenDeContratacion;
const tx = {} as ContextoTransaccion;
const codigoDe = async (f: () => Promise<unknown> | unknown) => { try { await f(); } catch (e) { return e instanceof ErrorAplicacion ? `${e.http}:${e.codigo}` : `otro:${String(e)}`; } return undefined; };

class Expuesto extends NucleoSeguimiento {
  participante(...a: Parameters<NucleoSeguimiento['exigirParticipante']>) { return this.exigirParticipante(...a); }
  escribirX(...a: Parameters<NucleoSeguimiento['escribir']>) { return this.escribir(...a); }
  revalidarX(...a: Parameters<NucleoSeguimiento['revalidar']>) { return this.revalidar(...a); }
  limite() { return this.limiteDeAbiertas; }
  reloj() { return this.ahora(); }
}
function crear(extra: Partial<DependenciasSeguimiento> = {}, referencia: ResumenDeContratacion | null = resumen) {
  const referenciaFn = jest.fn(async (id: string) => (referencia && id === contratacionId ? referencia : null));
  const ejecutar002 = jest.fn<DependenciasSeguimiento['idempotencia']['ejecutar002']>(async (s, trabajo) => { await s.autorizar(tx); return trabajo(tx); });
  const exigir = jest.fn(async (token: string) => { if (token === 'malo') throw new ErrorAplicacion(401, 'SESION_NO_VALIDA', 'x'); return { cuentaId: token === 'cliente' ? cliente : prestador, perfiles: [] }; });
  const d = { repositorio: {}, contrataciones: { referencia: referenciaFn }, solicitudes: {}, avisos: {}, idempotencia: { ejecutar002 }, identidades: { exigir }, traducirEscritura: <T>(t: () => Promise<T>) => t(), ...extra } as unknown as DependenciasSeguimiento;
  return { n: new Expuesto(d), referenciaFn, ejecutar002, exigir };
}
const ok: ResultadoIdempotente = { http: 200, cuerpo: { ok: true } };
const peticion = { cuentaId: cliente, ruta: '/contrataciones/{id}/cierre', clave: 'clave-1', ids: { id: contratacionId }, version: 3, cuerpo: { version: 3 } };

describe('papel y versión', () => {
  test('rolDe distingue cliente, prestador y ajeno', () => {
    expect(rolDe(resumen, cliente)).toBe('CLIENTE'); expect(rolDe(resumen, prestador)).toBe('PRESTADOR'); expect(rolDe(resumen, ajeno)).toBeNull();
  });
  test('versionValida acepta enteros de 1 a 2147483647 y rechaza el resto con DATOS_INVALIDOS', () => {
    expect(versionValida(1)).toBe(1); expect(versionValida(2147483647)).toBe(2147483647);
    for (const v of [0, -1, 1.5, 2147483648, '3', null, undefined, NaN, Infinity, {}]) expect([v, (() => { try { versionValida(v); } catch (e) { return (e as ErrorAplicacion).codigo; } return 'ok'; })()]).toEqual([v, 'DATOS_INVALIDOS']);
  });
});

describe('participación', () => {
  test('un ajeno y una contratación inexistente son indistinguibles: 404 RECURSO_NO_DISPONIBLE', async () => {
    const { n } = crear();
    const ajenoR = await codigoDe(() => n.participante(contratacionId, ajeno, null));
    const inexistente = await codigoDe(() => n.participante('22222222-2222-4222-8222-222222222222', cliente, null));
    expect(ajenoR).toBe('404:RECURSO_NO_DISPONIBLE'); expect(inexistente).toBe(ajenoR);
  });
  test('un participante con el papel equivocado recibe 403 SIN_PERMISO y con el correcto, la contratación', async () => {
    const { n } = crear();
    expect(await codigoDe(() => n.participante(contratacionId, cliente, 'PRESTADOR'))).toBe('403:SIN_PERMISO');
    expect(await codigoDe(() => n.participante(contratacionId, prestador, 'CLIENTE'))).toBe('403:SIN_PERMISO');
    await expect(n.participante(contratacionId, prestador, 'PRESTADOR')).resolves.toBe(resumen);
    await expect(n.participante(contratacionId, cliente, null)).resolves.toBe(resumen);
  });
  test('el identificador se normaliza a minúsculas antes de buscar y un valor mal formado no llega a la base', async () => {
    const { n, referenciaFn } = crear();
    await n.participante(contratacionId.toUpperCase(), cliente, null);
    expect(referenciaFn.mock.calls[0]![0]).toBe(contratacionId);
    expect(await codigoDe(() => n.participante('no-es-un-uuid', cliente, null))).toMatch(/^(400|404):/);
  });
});

describe('sesión, reloj y límite', () => {
  test('revalidar devuelve la cuenta de la sesión y propaga el rechazo', async () => {
    const { n, exigir } = crear();
    await expect(n.revalidarX({ token: 'cliente', identidad: { cuentaId: 'x', perfiles: [] } })).resolves.toBe(cliente);
    expect(await codigoDe(() => n.revalidarX({ token: 'malo', identidad: { cuentaId: 'x', perfiles: [] } }))).toBe('401:SESION_NO_VALIDA');
    expect(exigir).toHaveBeenCalledTimes(2);
  });
  test('el límite por omisión es 10, se respeta el configurado y el reloj puede inyectarse', () => {
    expect(crear().n.limite()).toBe(10); expect(crear({ limiteDeAbiertas: 3 }).n.limite()).toBe(3);
    const fijo = new Date('2031-03-01T10:00:00.000Z'); expect(crear({ ahora: () => fijo }).n.reloj()).toBe(fijo);
  });
});

describe('escritura idempotente', () => {
  test('pasa a la idempotencia el actor, el método, la ruta lógica, la clave, los ids, la versión y el cuerpo, y devuelve su resultado', async () => {
    const { n, ejecutar002 } = crear();
    await expect(n.escribirX(peticion, async () => ok)).resolves.toBe(ok);
    expect(ejecutar002.mock.calls[0]![0]).toMatchObject({ actor: cliente, metodo: 'POST', rutaLogica: peticion.ruta, clave: 'clave-1', ids: peticion.ids, version: 3, cuerpo: { version: 3 } });
    await expect(ejecutar002.mock.calls[0]![0].autorizar(tx)).resolves.toBe(cliente);
  });
  test('sin versión no la envía (el alta de una observación no lleva versión)', async () => {
    const { n, ejecutar002 } = crear();
    const sinVersion = { cuentaId: peticion.cuentaId, ruta: peticion.ruta, clave: peticion.clave, ids: peticion.ids, cuerpo: peticion.cuerpo };
    await n.escribirX(sinVersion, async () => ok);
    expect(Object.hasOwn(ejecutar002.mock.calls[0]![0], 'version')).toBe(false);
  });
  test('un conflicto reintentable se repite y, si persiste, termina en 409 CONFLICTO_CONCURRENTE tras tres intentos', async () => {
    const { n, ejecutar002 } = crear();
    ejecutar002.mockImplementation(async () => { throw new ConflictoReintentable(); });
    expect(await codigoDe(() => n.escribirX(peticion, async () => ok))).toBe('409:CONFLICTO_CONCURRENTE');
    expect(ejecutar002).toHaveBeenCalledTimes(3);
  });
  test('un conflicto que se resuelve al segundo intento devuelve el resultado; un error de negocio no se reintenta', async () => {
    const a = crear(); let veces = 0;
    a.ejecutar002.mockImplementation(async (_s, trabajo) => { veces += 1; if (veces === 1) throw new ConflictoReintentable(); return trabajo(tx); });
    await expect(a.n.escribirX(peticion, async () => ok)).resolves.toBe(ok); expect(veces).toBe(2);
    const b = crear(); b.ejecutar002.mockImplementation(async () => { throw new ErrorAplicacion(409, 'ESTADO_INCOMPATIBLE', 'x'); });
    expect(await codigoDe(() => b.n.escribirX(peticion, async () => ok))).toBe('409:ESTADO_INCOMPATIBLE'); expect(b.ejecutar002).toHaveBeenCalledTimes(1);
  });
  test('el trabajo se ejecuta a través de la traducción de condiciones de base de datos', async () => {
    const traducirEscritura = jest.fn(async <T,>(t: () => Promise<T>) => { try { return await t(); } catch (e) { throw new ErrorAplicacion(409, 'CONFLICTO_CONCURRENTE', String((e as Error).message)); } }) as unknown as DependenciasSeguimiento['traducirEscritura'];
    const { n } = crear({ traducirEscritura });
    expect(await codigoDe(() => n.escribirX(peticion, async () => { throw new Error('23505'); }))).toBe('409:CONFLICTO_CONCURRENTE');
  });
});
