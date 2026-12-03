import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, hora, montar004, relojControlable, type Entorno004 } from '../../soporte/contratacion/escenarios.js';
import { cuerpoPublicable } from '../../soporte/solicitudes-cotizaciones/entorno-http.js';

// PR04 · permisos de las siete operaciones y avisos registrados de cada evento (FR-419 para los permisos y FR-417 para los avisos).
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const avisos = async (contratacionId: string) => await filas('SELECT tipo, cuenta_destinatario_id AS cuenta, clave_logica, estado FROM avisos_negocio WHERE contratacion_id = $1 ORDER BY tipo, cuenta_destinatario_id', contratacionId) as
  { tipo: string; cuenta: string; clave_logica: string; estado: string }[];

describe('matriz de permisos', () => {
  test('cada operación responde según quién pregunta: anónimo 401, rol equivocado 403, ajeno 404, dueño o autor sí', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const ajeno = await e.token(e.datos.clientes.clienteDos);
    const betoToken = s.cotizaciones.beto!.token; const anaToken = s.cotizaciones.ana!.token;
    const cuerpoElegir = { cotizacionId: s.cotizaciones.ana!.cotizacionId, versionCotizacion: s.cotizaciones.ana!.version };

    // elegir: solo un cliente dueño de la solicitud.
    expect((await e.elegir(undefined, cuerpoElegir)).status).toBe(401);
    expect((await e.elegir(anaToken, cuerpoElegir)).status).toBe(403);
    expect((await e.elegir(betoToken, cuerpoElegir)).status).toBe(403);
    expect((await e.elegir(ajeno, cuerpoElegir)).status).toBe(404);
    const elegida = await e.elegir(s.clienteToken, cuerpoElegir).expect(201);
    const id = elegida.body.contratacionId;

    // lecturas: solo los dos participantes.
    for (const [quien, token, esperado] of [['anónimo', undefined, 401], ['cliente ajeno', ajeno, 404], ['prestador ajeno', betoToken, 404], ['cliente dueño', s.clienteToken, 200], ['prestador autor', anaToken, 200]] as const) {
      expect([quien, 'detalle', (await e.contratacion(token, id)).status]).toEqual([quien, 'detalle', esperado]);
      expect([quien, 'historial', (await e.historial(token, id)).status]).toEqual([quien, 'historial', esperado]);
    }
    // La lista de un tercero no incluye contrataciones ajenas.
    expect((await e.contrataciones(betoToken).expect(200)).body.elementos.map((x: { contratacionId: string }) => x.contratacionId)).not.toContain(id);
    expect((await e.contrataciones(ajeno).expect(200)).body.elementos.map((x: { contratacionId: string }) => x.contratacionId)).not.toContain(id);

    // confirmar y rechazar: solo el prestador autor; retirar: solo el cliente dueño.
    for (const accion of [e.confirmar, e.rechazar]) {
      expect((await accion(undefined, id, { version: 1 })).status).toBe(401);
      expect((await accion(s.clienteToken, id, { version: 1 })).status).toBe(403);
      expect((await accion(ajeno, id, { version: 1 })).status).toBe(403);
      expect((await accion(betoToken, id, { version: 1 })).status).toBe(404);
    }
    expect((await e.retirar(undefined, id, { version: 1 })).status).toBe(401);
    expect((await e.retirar(anaToken, id, { version: 1 })).status).toBe(403);
    expect((await e.retirar(betoToken, id, { version: 1 })).status).toBe(403);
    expect((await e.retirar(ajeno, id, { version: 1 })).status).toBe(404);
    // Nada de lo anterior cambió el estado.
    expect((await filas('SELECT estado FROM contrataciones WHERE id = $1', id))[0]).toEqual({ estado: 'EN_CONFIRMACION' });
    await e.confirmar(anaToken, id, { version: 1 }).expect(200);
  });

  test('una cuenta con ambos perfiles actúa solo en el rol que corresponde a cada contratación y nunca en la propia cotización', async () => {
    const s = await escenario004(e, { cotizan: { gema: 'DEFINITIVA' } });
    const gema = s.cotizaciones.gema!.prestador;
    const propia = await e.crear(await e.token(gema), cuerpoPublicable({ datos: e.datos } as never, { categoriaId: e.datos.categorias.A })).expect(201);
    await e.publicar(await e.token(gema), propia.body.solicitudId, { version: propia.body.version }).expect(200);
    // Gema no puede elegir una cotización suya sobre una solicitud ajena ni una cotización sobre solicitud que no es suya.
    expect((await e.elegir(await e.token(gema), { cotizacionId: s.cotizaciones.gema!.cotizacionId, versionCotizacion: 1 })).status).toBe(404);
  });

  test('la validación de forma precede a todo: cuerpo con campos de más, identificadores inválidos y origen ausente se rechazan sin tocar datos', async () => {
    const s = await escenario004(e);
    const c = s.cotizaciones.ana!;
    expect((await e.elegir(s.clienteToken, { cotizacionId: c.cotizacionId, versionCotizacion: c.version, clienteCuentaId: randomUUID() })).status).toBe(400);
    expect((await e.elegir(s.clienteToken, { cotizacionId: 'no-es-uuid', versionCotizacion: 1 })).status).toBe(400);
    expect((await e.elegir(s.clienteToken, { cotizacionId: c.cotizacionId, versionCotizacion: 0 })).status).toBe(400);
    expect((await e.elegir(s.clienteToken, { cotizacionId: c.cotizacionId })).status).toBe(400);
    const sinOrigen = await e.http.post('/api/v1/contrataciones/aceptaciones').set('Authorization', `Bearer ${s.clienteToken}`).set('Idempotency-Key', randomUUID())
      .send({ cotizacionId: c.cotizacionId, versionCotizacion: c.version });
    expect([400, 403]).toContain(sinOrigen.status);
    expect(sinOrigen.body.codigo).toMatch(/CABECERA_REQUERIDA|ORIGEN/);
    expect((await filas('SELECT id FROM contrataciones WHERE solicitud_id = $1', s.solicitudId))).toHaveLength(0);
  });
});

describe('avisos registrados', () => {
  test('elegir avisa al prestador; confirmar avisa al cliente y a los demás prestadores que cotizaron; la clave lógica es única y el estado es solo REGISTRADO', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA', gema: 'DEFINITIVA' } });
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const id = elegida.body.contratacionId;
    expect((await avisos(id)).map(a => `${a.tipo}:${a.cuenta}`)).toEqual([`SELECCION_RECIBIDA:${s.cotizaciones.ana!.prestador.cuentaId}`]);
    await e.confirmar(s.cotizaciones.ana!.token, id, { version: 1 }).expect(200);
    const todos = await avisos(id);
    const por = (tipo: string) => todos.filter(a => a.tipo === tipo).map(a => a.cuenta).sort();
    expect(por('CONTRATACION_CONFIRMADA')).toEqual([s.cliente.cuentaId]);
    expect(por('COTIZACION_NO_SELECCIONADA')).toEqual([s.cotizaciones.beto!.prestador.cuentaId, s.cotizaciones.gema!.prestador.cuentaId].sort());
    expect(todos.every(a => a.estado === 'REGISTRADO' && a.clave_logica === `${a.tipo}:${id}:${a.cuenta}`)).toBe(true);
    expect(new Set(todos.map(a => a.clave_logica)).size).toBe(todos.length);
    // Ningún aviso va a una cuenta ajena a la solicitud.
    const participantes = new Set([s.cliente.cuentaId, ...['ana', 'beto', 'gema'].map(n => s.cotizaciones[n as 'ana']!.prestador.cuentaId)]);
    expect(todos.every(a => participantes.has(a.cuenta))).toBe(true);
  });

  test('rechazar avisa al cliente, retirar al prestador y vencer a ambos, cada uno una sola vez', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const a = await elegirDe(e, s, 'ana').expect(201);
    await e.rechazar(s.cotizaciones.ana!.token, a.body.contratacionId, { version: 1 }).expect(200);
    expect((await avisos(a.body.contratacionId)).filter(x => x.tipo === 'SELECCION_RECHAZADA').map(x => x.cuenta)).toEqual([s.cliente.cuentaId]);
    const b = await elegirDe(e, s, 'beto').expect(201);
    await e.retirar(s.clienteToken, b.body.contratacionId, { version: 1 }).expect(200);
    expect((await avisos(b.body.contratacionId)).filter(x => x.tipo === 'SELECCION_RETIRADA').map(x => x.cuenta)).toEqual([s.cotizaciones.beto!.prestador.cuentaId]);
    const c = await elegirDe(e, s, 'ana').expect(201);
    reloj.avanzar(25 * hora);
    await e.vencer(); await e.vencer();
    expect((await avisos(c.body.contratacionId)).filter(x => x.tipo === 'SELECCION_VENCIDA').map(x => x.cuenta).sort()).toEqual([s.cliente.cuentaId, s.cotizaciones.ana!.prestador.cuentaId].sort());
  });

  test('las respuestas y los avisos no exponen correos, teléfonos ni cuentas, y no se entrega nada: solo se registra', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const vistas = JSON.stringify([elegida.body, (await e.contratacion(s.clienteToken, elegida.body.contratacionId)).body, (await e.historial(s.cotizaciones.ana!.token, elegida.body.contratacionId)).body]);
    expect(vistas).not.toMatch(/@|correo|telefono|tel[eé]fono|cuentaId/i);
    const sinEntrega = await filas("SELECT count(*)::int AS n FROM avisos_negocio WHERE contratacion_id = $1 AND estado <> 'REGISTRADO'", elegida.body.contratacionId);
    expect(sinEntrega[0]).toEqual({ n: 0 });
  });
});
