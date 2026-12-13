import { describe, expect, it, jest } from '@jest/globals';
import { InterpretarBusqueda, mensajes007, validarSalidaInterprete } from '../../../src/modulos/catalogo/aplicacion/interpretar-busqueda.js';
import { PlazoInterpretacion007 } from '../../../src/modulos/catalogo/aplicacion/plazos-interpretacion-007.js';
import type { AdmisionAsistencia007, ClasificacionVigente007, DecisionAdmision007, ResultadoIntento007, SenalCircuito007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { ResolverClasificacionesAsistidas } from '../../../src/modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import { evaluarPrivacidad } from '../../../src/modulos/catalogo/infraestructura/privacidad-descripcion.js';
import { proveedorControlable007, relojControlable007 } from '../../soporte/asistente-ia/control-proveedor.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const catalogo: ClasificacionVigente007[] = [
  { id: id(1), nombre: 'Construcción', categoriaPadreId: null, nombrePadre: null },
  { id: id(2), nombre: 'Mantenimiento', categoriaPadreId: null, nombrePadre: null },
  { id: id(3), nombre: 'Reparación', categoriaPadreId: id(1), nombrePadre: 'Construcción' },
  { id: id(4), nombre: 'Reparación', categoriaPadreId: id(2), nombrePadre: 'Mantenimiento' },
  { id: id(5), nombre: 'Plomería', categoriaPadreId: null, nombrePadre: null },
  { id: id(6), nombre: 'Pintura', categoriaPadreId: null, nombrePadre: null },
  { id: id(7), nombre: 'Electricidad', categoriaPadreId: null, nombrePadre: null },
];
const fuente = (filas: ClasificacionVigente007[] = catalogo) => ({ vigentes: jest.fn(async () => filas) });

describe('contrato estricto de salida del intérprete', () => {
  it.each([
    [{ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería' }] }],
    [{ estado: 'PROPUESTA', sugerencias: [{ filtro: 'especialidad', nombre: 'Reparación', padre: 'Construcción' }] }],
    [{ estado: 'ACLARACION_NECESARIA' }],
    [{ estado: 'SIN_CLASIFICACION' }],
  ])('admite la forma conforme %#', salida => { expect(validarSalidaInterprete(salida)).not.toBeNull(); });

  it.each([
    ['texto truncado', '{"estado":"PROPUESTA","sugerencias":[{"filtro":"categ'],
    ['nulo', null], ['lista', [{ estado: 'SIN_CLASIFICACION' }]],
    ['estado ajeno', { estado: 'BUSCAR' }],
    ['mensaje del proveedor', { estado: 'SIN_CLASIFICACION', mensaje: 'Texto libre del proveedor' }],
    ['acción', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería' }], accion: 'buscar' }],
    ['filtro ajeno', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'distrito', nombre: 'ayacucho' }] }],
    ['identificador inventado', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería', clasificacionId: id(5) }] }],
    ['datos de oferta', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería', precio: 50, prestador: 'Ficticio' }] }],
    ['enlace', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'https://ejemplo.invalid/plomeria' }] }],
    ['dominio', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'www.plomeria' }] }],
    ['marcado', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: '<b>Plomería</b>' }] }],
    ['vacía', { estado: 'PROPUESTA', sugerencias: [] }],
    ['más de tres', { estado: 'PROPUESTA', sugerencias: Array.from({ length: 4 }, () => ({ filtro: 'categoria', nombre: 'Plomería' })) }],
    ['nombre excesivo', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'x'.repeat(121) }] }],
    ['padre vacío', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Reparación', padre: ' ' }] }],
    ['tamaño excesivo', { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería', padre: 'Construcción' }], relleno: 'x'.repeat(3000) }],
  ])('descarta %s', (_caso, salida) => { expect(validarSalidaInterprete(salida)).toBeNull(); });
});

describe('T066 · filtro aplicable de una categoría principal propuesta como especialidad (decisión del PO del 2026-12-11)', () => {
  const instantanea = () => JSON.parse(JSON.stringify(catalogo)) as ClasificacionVigente007[];

  it('una categoría principal válida con filtro especialidad se aplica como categoria', async () => {
    const r = new ResolverClasificacionesAsistidas(fuente());
    expect(await r.resolver([{ filtro: 'especialidad', nombre: 'Mantenimiento' }]))
      .toEqual([{ filtro: 'categoria', clasificacionId: id(2), nombre: 'Mantenimiento', categoriaPadreId: null, nombrePadre: null }]);
  });

  it('una subcategoría válida conserva el filtro específico (y una propuesta como categoria también se conserva)', async () => {
    const r = new ResolverClasificacionesAsistidas(fuente());
    expect(await r.resolver([{ filtro: 'especialidad', nombre: 'Reparación', padre: 'Construcción' }]))
      .toEqual([{ filtro: 'especialidad', clasificacionId: id(3), nombre: 'Reparación', categoriaPadreId: id(1), nombrePadre: 'Construcción' }]);
    expect((await r.resolver([{ filtro: 'categoria', nombre: 'Reparación', padre: 'Mantenimiento' }]))[0]?.filtro).toBe('categoria');
  });

  it('una clasificación inexistente, ambigua o fuera del catálogo sigue rechazándose aunque venga como especialidad', async () => {
    const r = new ResolverClasificacionesAsistidas(fuente());
    expect(await r.resolver([{ filtro: 'especialidad', nombre: 'Carpintería metálica' }])).toEqual([]);
    expect(await r.resolver([{ filtro: 'especialidad', nombre: 'Reparación' }])).toEqual([]); // homónimo sin padre: ambiguo
    expect(await r.resolver([{ filtro: 'especialidad', nombre: 'Mantenimiento', padre: 'Construcción' }])).toEqual([]); // padre incorrecto
  });

  it('no altera el catálogo: identificadores, nombres y relaciones padre-hijo quedan idénticos', async () => {
    const antes = instantanea();
    const r = new ResolverClasificacionesAsistidas(fuente(catalogo));
    await r.resolver([{ filtro: 'especialidad', nombre: 'Construcción' }, { filtro: 'especialidad', nombre: 'Reparación', padre: 'Mantenimiento' }]);
    expect(catalogo).toEqual(antes);
  });

  it('la revalidación previa a la confirmación conserva el filtro normalizado y sigue comprobando la vigencia', async () => {
    const r = new ResolverClasificacionesAsistidas(fuente());
    const [a] = await r.resolver([{ filtro: 'especialidad', nombre: 'Pintura' }]);
    expect(await r.revalidar([a!])).toEqual([{ ...a, filtro: 'categoria' }]);
    expect(await new ResolverClasificacionesAsistidas(fuente(catalogo.filter(c => c.id !== id(6)))).revalidar([a!])).toBeNull();
  });
});

describe('resolución contra el catálogo vigente (D-702)', () => {
  it('usa la normalización de la 002, desambigua homónimos por el padre y deduplica por filtro y clasificación', async () => {
    const r = new ResolverClasificacionesAsistidas(fuente());
    expect(await r.resolver([{ filtro: 'categoria', nombre: 'Reparación' }])).toEqual([]);
    expect(await r.resolver([{ filtro: 'categoria', nombre: ' REPARACION ', padre: 'mantenimiento' }]))
      .toEqual([{ filtro: 'categoria', clasificacionId: id(4), nombre: 'Reparación', categoriaPadreId: id(2), nombrePadre: 'Mantenimiento' }]);
    expect((await r.resolver([{ filtro: 'categoria', nombre: 'Plomería' }, { filtro: 'categoria', nombre: 'PLOMERIA' }, { filtro: 'especialidad', nombre: 'plomería' }]))
      // T066: «Plomería» es una categoría principal; la propuesta con `especialidad` se normaliza a `categoria` y se deduplica con las demás.
      .map(a => `${a.filtro}:${a.clasificacionId}`)).toEqual([`categoria:${id(5)}`]);
    expect(await r.resolver([{ filtro: 'categoria', nombre: 'Inexistente' }, { filtro: 'categoria', nombre: 'Construcción', padre: 'Mantenimiento' }])).toEqual([]);
  });

  it('devuelve como máximo tres alternativas en el orden propuesto', async () => {
    const r = new ResolverClasificacionesAsistidas(fuente());
    const nombres = ['Plomería', 'Pintura', 'Electricidad', 'Construcción'].map(nombre => ({ filtro: 'categoria' as const, nombre }));
    expect((await r.resolver(nombres)).map(a => a.nombre)).toEqual(['Plomería', 'Pintura', 'Electricidad']);
  });

  it('revalida alternativas con nombres vigentes o pide revisión si una dejó de estar activa', async () => {
    const r = new ResolverClasificacionesAsistidas(fuente(catalogo.map(c => c.id === id(5) ? { ...c, nombre: 'Gasfitería' } : c)));
    const previa = { filtro: 'categoria' as const, clasificacionId: id(5), nombre: 'Plomería', categoriaPadreId: null, nombrePadre: null };
    expect(await r.revalidar([previa])).toEqual([{ ...previa, nombre: 'Gasfitería' }]);
    expect(await new ResolverClasificacionesAsistidas(fuente(catalogo.filter(c => c.id !== id(5)))).revalidar([previa])).toBeNull();
  });
});

describe('orquestación de la interpretación', () => {
  const admision = (decision: DecisionAdmision007) => {
    const finalizados: ResultadoIntento007[] = [];
    const senales: SenalCircuito007[] = [];
    const a: AdmisionAsistencia007 & { finalizados: ResultadoIntento007[]; senales: SenalCircuito007[]; despachos: number; abandonados: number } = {
      finalizados, senales, despachos: 0, abandonados: 0,
      admitir: jest.fn(async () => decision),
      async despachar<T>(_id: string, iniciar: () => Promise<T>) { a.despachos++; return { enviado: true as const, resultado: iniciar() }; },
      finalizar: jest.fn(async (_id: string, r: ResultadoIntento007, senal: SenalCircuito007) => { finalizados.push(r); senales.push(senal); }),
      abandonar: jest.fn(async () => { a.abandonados++; }),
    };
    return a;
  };
  const crear = (responder: (t: string) => unknown, decision: DecisionAdmision007 = { tipo: 'reservada', id: 'intento' }, demoraMs?: number) => {
    const interprete = interpreteSimulado({ responder, ...(demoraMs === undefined ? {} : { demoraMs }) });
    const a = admision(decision);
    return { interprete, admision: a, caso: new InterpretarBusqueda({ interprete, admision: a, resolver: new ResolverClasificacionesAsistidas(fuente()), privacidad: evaluarPrivacidad, esperaExternaMs: 50 }) };
  };

  it('rechaza privacidad antes de admitir: cero reservas y cero llamadas', async () => {
    const { caso, interprete, admision: a } = crear(() => ({ estado: 'SIN_CLASIFICACION' }));
    await expect(caso.ejecutar('cuenta', 'clave-0000000000000', { descripcion: 'Llamar al 900 000 001 para la tubería' })).rejects.toMatchObject({ http: 422 });
    expect(a.admitir).not.toHaveBeenCalled(); expect(interprete.llamadas()).toBe(0);
  });

  it('resuelve una propuesta conforme y la registra como resultado canónico', async () => {
    const { caso, admision: a } = crear(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería' }] }));
    const p = await caso.ejecutar('cuenta', 'clave', { descripcion: 'Reparar una tubería' });
    expect(p).toEqual({ estado: 'PROPUESTA', alternativas: [{ filtro: 'categoria', clasificacionId: id(5), nombre: 'Plomería', categoriaPadreId: null, nombrePadre: null }] });
    expect(a.finalizados).toEqual([{ tipo: 'propuesta', propuesta: p }]);
  });

  it('una propuesta sin alternativas válidas se informa como SIN_CLASIFICACION con el mensaje de WasiMaki', async () => {
    const { caso } = crear(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Reparación' }] }));
    expect(await caso.ejecutar('cuenta', 'clave', { descripcion: 'Reparar algo de la casa' })).toEqual({ estado: 'SIN_CLASIFICACION', mensaje: mensajes007.sinClasificacion });
  });

  it('una salida inválida se descarta con 503 y queda cerrada como inválida, sin reintento', async () => {
    const { caso, interprete, admision: a } = crear(() => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería' }], enlace: 'https://x.invalid' }));
    await expect(caso.ejecutar('cuenta', 'clave', { descripcion: 'Reparar una tubería' })).rejects.toMatchObject({ http: 503, codigo: 'RESPUESTA_INTERPRETACION_INVALIDA' });
    expect(a.finalizados).toEqual([{ tipo: 'invalida' }]); expect(interprete.llamadas()).toBe(1); expect(a.despachos).toBe(1);
  });

  it('un intérprete que excede el plazo se cierra como indisponible con una sola llamada', async () => {
    const { caso, interprete, admision: a } = crear(() => ({ estado: 'SIN_CLASIFICACION' }), undefined, 1000);
    await expect(caso.ejecutar('cuenta', 'clave', { descripcion: 'Reparar una tubería' })).rejects.toMatchObject({ http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE' });
    expect(a.finalizados).toEqual([{ tipo: 'indisponible' }]); expect(interprete.llamadas()).toBe(1);
  });

  it.each([
    [{ tipo: 'conflicto' }, 409, 'CLAVE_IDEMPOTENCIA_REUTILIZADA'], [{ tipo: 'en_curso' }, 409, 'INTERPRETACION_EN_CURSO'], [{ tipo: 'vencida' }, 409, 'PROPUESTA_NO_VIGENTE'],
    [{ tipo: 'limite' }, 429, 'LIMITE_ASISTENCIA_ALCANZADO'], [{ tipo: 'presupuesto' }, 429, 'PRESUPUESTO_ASISTENCIA_AGOTADO'], [{ tipo: 'indisponible' }, 503, 'ASISTENCIA_NO_DISPONIBLE'],
    [{ tipo: 'replay', resultado: { tipo: 'invalida' } }, 503, 'RESPUESTA_INTERPRETACION_INVALIDA'],
  ] as [DecisionAdmision007, number, string][])('traduce la decisión de admisión %j sin llamar al intérprete', async (decision, http, codigo) => {
    const { caso, interprete } = crear(() => ({ estado: 'SIN_CLASIFICACION' }), decision);
    await expect(caso.ejecutar('cuenta', 'clave', { descripcion: 'Reparar una tubería' })).rejects.toMatchObject({ http, codigo });
    expect(interprete.llamadas()).toBe(0);
  });
});

describe('plazos y señales del circuito (US2, T027)', () => {
  const decisionReservada: DecisionAdmision007 = { tipo: 'reservada', id: 'intento' };
  const montar = (opciones: { reloj?: ReturnType<typeof relojControlable007>; decision?: DecisionAdmision007; esperaExternaMs?: number } = {}) => {
    const proveedor = proveedorControlable007({ responder: () => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería' }] }) });
    const decision = opciones.decision ?? decisionReservada;
    const senales: SenalCircuito007[] = [];
    const resultados: ResultadoIntento007[] = [];
    const a = {
      despachos: 0, abandonados: 0,
      admitir: jest.fn(async () => decision),
      async despachar<T>(_id: string, iniciar: () => Promise<T>) { a.despachos++; return { enviado: true as const, resultado: iniciar() }; },
      async finalizar(_id: string, r: ResultadoIntento007, senal: SenalCircuito007) { resultados.push(r); senales.push(senal); },
      async abandonar() { a.abandonados++; },
    };
    const reloj = opciones.reloj;
    const caso = new InterpretarBusqueda({
      interprete: proveedor.interprete, admision: a, resolver: new ResolverClasificacionesAsistidas(fuente()), privacidad: evaluarPrivacidad,
      ...(opciones.esperaExternaMs ? { esperaExternaMs: opciones.esperaExternaMs } : {}),
      ...(reloj ? { nuevoPlazo: () => new PlazoInterpretacion007(reloj.ahora) } : {}),
    });
    return { proveedor, a, caso, senales, resultados };
  };
  const pedir = (caso: InterpretarBusqueda, plazo?: PlazoInterpretacion007) => caso.ejecutar('cuenta', 'clave', { descripcion: 'Reparar una tubería' }, plazo);

  it('PlazoInterpretacion007: 7 s de presupuesto, espera externa ≤ 5 s dentro del restante y null sin tiempo útil', () => {
    const reloj = relojControlable007(1000);
    const plazo = new PlazoInterpretacion007(reloj.ahora);
    expect(plazo.restanteMs()).toBe(7000);
    expect(plazo.esperaExternaMs()).toBe(5000);
    reloj.avanzar(2000); expect(plazo.esperaExternaMs()).toBe(4250);
    reloj.avanzar(3700); expect(plazo.esperaExternaMs()).toBe(550);
    reloj.avanzar(100); expect(plazo.esperaExternaMs()).toBeNull();
    reloj.avanzar(10_000); expect(plazo.restanteMs()).toBe(0);
    expect(() => new PlazoInterpretacion007(reloj.ahora, 7001)).toThrow('Presupuesto backend');
  });

  it('sin tiempo útil abandona la reserva: cero despachos y cero llamadas', async () => {
    const reloj = relojControlable007();
    const { caso, a, proveedor } = montar({ reloj });
    const plazo = caso.iniciarPlazo();
    reloj.avanzar(6600);
    await expect(pedir(caso, plazo)).rejects.toMatchObject({ http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE' });
    expect([a.despachos, a.abandonados, proveedor.llamadas()]).toEqual([0, 1, 0]);
  });

  it('la espera externa entregada al proveedor es el menor entre 5 s y el restante con margen', async () => {
    const reloj = relojControlable007();
    const { caso, proveedor } = montar({ reloj });
    const plazo = caso.iniciarPlazo();
    reloj.avanzar(3000);
    await pedir(caso, plazo);
    expect(proveedor.registro().map(l => l.plazoMs)).toEqual([3250]);
  });

  it('corta a un adaptador que ignora la cancelación: una llamada, señal de fallo y cero reintentos', async () => {
    const { caso, proveedor, senales, resultados } = montar({ esperaExternaMs: 60 });
    proveedor.programar({ tipo: 'ignorar' });
    const inicio = performance.now();
    await expect(pedir(caso)).rejects.toMatchObject({ http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE' });
    expect(performance.now() - inicio).toBeLessThan(1000);
    expect([proveedor.llamadas(), senales, resultados]).toEqual([1, ['fallo'], [{ tipo: 'indisponible' }]]);
  });

  it.each([
    [{ tipo: 'fallo' } as const, 'fallo', 'ASISTENCIA_NO_DISPONIBLE'],
    [{ tipo: 'invalida' } as const, 'fallo', 'RESPUESTA_INTERPRETACION_INVALIDA'],
    [{ tipo: 'saturacion', esperaMs: 90_000 } as const, { saturacion: 90_000 }, 'ASISTENCIA_NO_DISPONIBLE'],
    [{ tipo: 'saturacion', esperaMs: null } as const, { saturacion: null }, 'ASISTENCIA_NO_DISPONIBLE'],
  ])('clasifica %j para el circuito sin reintentar', async (modo, senal, codigo) => {
    const { caso, proveedor, senales } = montar();
    proveedor.programar(modo);
    await expect(pedir(caso)).rejects.toMatchObject({ http: 503, codigo });
    expect([proveedor.llamadas(), senales]).toEqual([1, [senal]]);
  });

  it('una salida conforme cuenta como éxito aunque pida aclaración', async () => {
    const { caso, proveedor, senales } = montar();
    proveedor.programar({ tipo: 'responder', salida: { estado: 'ACLARACION_NECESARIA' } });
    expect(await pedir(caso)).toMatchObject({ estado: 'ACLARACION_NECESARIA' });
    expect(senales).toEqual(['exito']);
  });

  it('el límite temporal calculable responde 429 con Retry-After redondeado hacia arriba; sin espera calculable, sin Retry-After', async () => {
    await expect(pedir(montar({ decision: { tipo: 'limite', reintentarEnMs: 41_200 } }).caso))
      .rejects.toMatchObject({ http: 429, codigo: 'LIMITE_ASISTENCIA_ALCANZADO', reintentarEnSegundos: 42 });
    await expect(pedir(montar({ decision: { tipo: 'limite', reintentarEnMs: 10 } }).caso)).rejects.toMatchObject({ reintentarEnSegundos: 1 });
    await expect(pedir(montar({ decision: { tipo: 'limite' } }).caso)).rejects.toMatchObject({ http: 429, reintentarEnSegundos: undefined });
    await expect(pedir(montar({ decision: { tipo: 'presupuesto' } }).caso)).rejects.toMatchObject({ http: 429, reintentarEnSegundos: undefined });
  });
});
