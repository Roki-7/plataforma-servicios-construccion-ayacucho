import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, montar004, relojControlable, type Entorno004 } from '../../soporte/contratacion/escenarios.js';
import { validarRespuesta004 } from '../../soporte/contratacion/contrato-004.js';
import { ContadorSentencias, exigirConteoConstante } from '../../soporte/solicitudes-cotizaciones/contador-sentencias.js';

// Lecturas de la 004 (US4, FR-414 a FR-416): lista, detalle e historial, solo para los participantes, conformes al contrato y con un número fijo de sentencias.
const reloj = relojControlable();
let e: Entorno004; let contador: ContadorSentencias;
beforeAll(async () => { e = await montar004({ reloj }); contador = new ContadorSentencias().instalar(e.db); }, 240000);
afterAll(async () => { contador?.liberar(); await e?.cerrar(); }, 120000);

describe('detalle', () => {
  test('conforme al contrato para el cliente y para el prestador, con los términos aceptados y sin datos de contacto', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await validarRespuesta004('C004Contratacion', elegida.body);
    const cliente = await e.contratacion(s.clienteToken, elegida.body.contratacionId).expect(200);
    const prestador = await e.contratacion(s.cotizaciones.ana!.token, elegida.body.contratacionId).expect(200);
    await validarRespuesta004('C004ContratacionDetalle', cliente.body);
    await validarRespuesta004('C004ContratacionDetalle', prestador.body);
    expect(cliente.headers['cache-control']).toBe('no-store');
    expect(cliente.body).toMatchObject({ estado: 'EN_CONFIRMACION', rol: 'CLIENTE', acciones: ['RETIRAR'], precioCentimos: 250000, prestadorNombrePublico: expect.any(String) });
    expect(prestador.body).toMatchObject({ estado: 'EN_CONFIRMACION', rol: 'PRESTADOR', acciones: ['CONFIRMAR', 'RECHAZAR'] });
    expect(prestador.body.prestadorNombrePublico).toBeUndefined();
    expect(cliente.body.terminos).toMatchObject({ cotizacionId: s.cotizaciones.ana!.cotizacionId, precioCentimos: 250000 });
    expect(JSON.stringify([cliente.body, prestador.body])).not.toMatch(/@|cuentaId|correo|telefono|password/i);
  });

  test('los términos son una instantánea: no cambian si la cotización se edita después de rechazar y volver a cotizar', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const antes = (await e.contratacion(s.clienteToken, elegida.body.contratacionId).expect(200)).body.terminos;
    await e.rechazar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(200);
    await e.actualizarCotizacion(s.cotizaciones.ana!.token, s.cotizaciones.ana!.cotizacionId, { ...s.cotizaciones.ana!.cuerpo, precioCentimos: 999999, versionCotizacion: 1 }).expect(201);
    expect((await e.contratacion(s.clienteToken, elegida.body.contratacionId).expect(200)).body.terminos).toEqual(antes);
  });

  test('responde 404 igual para un recurso inexistente que para uno ajeno, y 400 para un identificador mal formado', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const ajeno = await e.token(e.datos.clientes.clienteDos);
    const sinPermiso = await e.contratacion(ajeno, elegida.body.contratacionId).expect(404);
    const inexistente = await e.contratacion(s.clienteToken, '00000000-0000-4000-8000-0000000000ff').expect(404);
    expect(sinPermiso.body).toEqual(inexistente.body);
    await e.contratacion(s.clienteToken, 'no-es-uuid').expect(400);
    await e.contratacion(undefined, elegida.body.contratacionId).expect(401);
    await e.historial(ajeno, elegida.body.contratacionId).expect(404);
    const otroPrestador = await e.token(e.datos.prestadores.beto);
    await e.contratacion(otroPrestador, elegida.body.contratacionId).expect(404);
  });
});

describe('lista', () => {
  test('cada participante ve solo las suyas, filtra por rol y estado, y pagina con orden estable', async () => {
    const s1 = await escenario004(e, { cliente: 'clienteDos' });
    const s2 = await escenario004(e, { cliente: 'clienteDos' });
    const s3 = await escenario004(e, { cliente: 'clienteDos' });
    const a = await elegirDe(e, s1, 'ana').expect(201);
    const b = await elegirDe(e, s2, 'ana').expect(201);
    const c = await elegirDe(e, s3, 'ana').expect(201);
    await e.rechazar(s2.cotizaciones.ana!.token, b.body.contratacionId, { version: 1 }).expect(200);
    await e.confirmar(s3.cotizaciones.ana!.token, c.body.contratacionId, { version: 1 }).expect(200);

    const todas = await e.contrataciones(s1.clienteToken).expect(200);
    await validarRespuesta004('C004PaginaContrataciones', todas.body);
    const ids = (todas.body.elementos as { contratacionId: string }[]).map(x => x.contratacionId);
    expect(ids).toEqual(expect.arrayContaining([a.body.contratacionId, b.body.contratacionId, c.body.contratacionId]));
    expect(new Set(ids).size).toBe(ids.length);
    expect(todas.body.elementos.every((x: { rol: string }) => x.rol === 'CLIENTE')).toBe(true);

    const rechazadas = await e.contrataciones(s1.clienteToken, '?estado=RECHAZADA').expect(200);
    expect(rechazadas.body.elementos.map((x: { contratacionId: string }) => x.contratacionId)).toEqual([b.body.contratacionId]);
    expect((await e.contrataciones(s1.clienteToken, '?rol=PRESTADOR').expect(200)).body.total).toBe(0);
    const delPrestador = await e.contrataciones(s1.cotizaciones.ana!.token, '?rol=PRESTADOR&estado=CONFIRMADA').expect(200);
    expect(delPrestador.body.elementos.every((x: { rol: string; estado: string }) => x.rol === 'PRESTADOR' && x.estado === 'CONFIRMADA')).toBe(true);
    expect(delPrestador.body.elementos.map((x: { contratacionId: string }) => x.contratacionId)).toContain(c.body.contratacionId);

    const paginas: string[] = [];
    for (let pagina = 1; pagina <= todas.body.total; pagina += 1) {
      const r = await e.contrataciones(s1.clienteToken, `?pagina=${pagina}&tamano=1`).expect(200);
      expect(r.body).toMatchObject({ pagina, tamano: 1, total: todas.body.total });
      paginas.push(...r.body.elementos.map((x: { contratacionId: string }) => x.contratacionId));
    }
    expect(paginas).toEqual(ids);
  });

  test('rechaza filtros, páginas y tamaños no válidos y consultas desconocidas con 400', async () => {
    const s = await escenario004(e);
    for (const consulta of ['?estado=INVENTADO', '?rol=OTRO', '?pagina=0', '?tamano=0', '?tamano=51', '?pagina=x', '?desconocido=1', '?estado=RECHAZADA&estado=VENCIDA'])
      expect([consulta, (await e.contrataciones(s.clienteToken, consulta)).status]).toEqual([consulta, 400]);
    await e.contrataciones(undefined).expect(401);
  });
});

describe('historial', () => {
  test('conforme al contrato, ordenado y paginado, y con el actor de cada transición', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await e.rechazar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }).expect(200);
    const h = await e.historial(s.clienteToken, elegida.body.contratacionId).expect(200);
    await validarRespuesta004('C004PaginaTransiciones', h.body);
    expect(h.body.elementos.map((t: { desde: string | null; hacia: string; actor: string }) => `${t.desde}>${t.hacia}:${t.actor}`)).toEqual(['null>EN_CONFIRMACION:CLIENTE', 'EN_CONFIRMACION>RECHAZADA:PRESTADOR']);
    const p2 = await e.historial(s.clienteToken, elegida.body.contratacionId, '?pagina=2&tamano=1').expect(200);
    expect(p2.body).toMatchObject({ total: 2, pagina: 2, tamano: 1 });
    expect(p2.body.elementos).toHaveLength(1);
    await e.historial(s.clienteToken, elegida.body.contratacionId, '?tamano=99').expect(400);
  });
});

describe('presupuesto de consultas (CP-306)', () => {
  test('el número de sentencias de la lista y del historial no depende del tamaño de página ni del número de contrataciones', async () => {
    const s = await escenario004(e, { cliente: 'clienteDos' });
    const primera = await elegirDe(e, s, 'ana').expect(201);
    await e.rechazar(s.cotizaciones.ana!.token, primera.body.contratacionId, { version: 1 }).expect(200);
    await elegirDe(e, s, 'ana').expect(201);
    const medir = async (consulta: string) => (await contador.contar(async () => { await e.contrataciones(s.clienteToken, consulta).expect(200); })).total;
    const conteos = [await medir('?tamano=1'), await medir('?tamano=2'), await medir('?tamano=50'), await medir('?estado=RECHAZADA')];
    exigirConteoConstante(conteos);
    const historia = [await contador.contar(async () => { await e.historial(s.clienteToken, primera.body.contratacionId, '?tamano=1').expect(200); }),
      await contador.contar(async () => { await e.historial(s.clienteToken, primera.body.contratacionId, '?tamano=50').expect(200); })].map(r => r.total);
    exigirConteoConstante(historia);
    expect(Math.max(...conteos)).toBeLessThanOrEqual(6);
    expect(Math.max(...historia)).toBeLessThanOrEqual(6);
  });
});

describe('errores conformes al contrato', () => {
  test('cada error observado se ajusta al esquema declarado para su código HTTP (400, 401, 403, 404, 409 y 422)', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'ESTIMADA' } });
    const ana = s.cotizaciones.ana!; const beto = s.cotizaciones.beto!;
    const casos: [string, { status: number; body: unknown }][] = [
      ['C004Error400', await e.elegir(s.clienteToken, { cotizacionId: 'no-es-uuid', versionCotizacion: 1 })],
      ['C004Error401', await e.contrataciones(undefined)],
      ['C004Error403', await e.elegir(ana.token, { cotizacionId: ana.cotizacionId, versionCotizacion: ana.version })],
      ['C004Error404', await e.contratacion(s.clienteToken, '00000000-0000-4000-8000-0000000000ff')],
      ['C004Error422', await e.elegir(s.clienteToken, { cotizacionId: beto.cotizacionId, versionCotizacion: beto.version })],
      ['C004Error409', await e.elegir(s.clienteToken, { cotizacionId: ana.cotizacionId, versionCotizacion: ana.version + 7 })],
    ];
    for (const [esquema, r] of casos) { await validarRespuesta004(esquema, r.body); expect([esquema, r.status]).toEqual([esquema, Number(esquema.slice(-3))]); }
    // La solicitud cerrada responde 409 SOLICITUD_NO_ABIERTA, declarado en el contrato.
    await e.cerrarSolicitud(s.clienteToken, s.solicitudId, { version: s.version }).expect(200);
    const cerrada = await e.elegir(s.clienteToken, { cotizacionId: ana.cotizacionId, versionCotizacion: ana.version });
    expect([cerrada.status, cerrada.body.codigo]).toEqual([409, 'SOLICITUD_NO_ABIERTA']);
    await validarRespuesta004('C004Error409', cerrada.body);
  });
});
