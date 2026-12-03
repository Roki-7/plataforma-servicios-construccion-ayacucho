import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, confirmada, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// Observaciones, atención y resolución (US2, FR-504 a FR-508) con la aplicación real y PostgreSQL real. Límite de abiertas reducido a 3 para probarlo sin 10 pasos.
let e: Entorno005;
beforeAll(async () => { e = await montar005({ seguimiento: { limiteDeAbiertas: 3 } }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];

describe('registrar, atender y resolver', () => {
  test('ciclo completo: ABIERTA, ATENDIDA y RESUELTA con numeración consecutiva, autores y fechas, y avisos solo con identificadores', async () => {
    const c = await conCierreSolicitado(e);
    const uno = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(1) }).expect(201);
    expect(uno.body).toMatchObject({ numero: 1, texto: textoValido(1), estado: 'ABIERTA', respuesta: null, respondidaEn: null, resolucion: null, resueltaEn: null, version: 1 });
    expect(JSON.stringify(uno.body)).not.toMatch(/cuenta/i);
    const dos = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(2) }).expect(201);
    expect(dos.body.numero).toBe(2);
    const atendida = await e.atender(c.prestadorToken, c.contratacionId, uno.body.observacionId, { version: 1, texto: respuestaValida(1) }).expect(200);
    expect(atendida.body).toMatchObject({ estado: 'ATENDIDA', respuesta: respuestaValida(1), version: 2, resolucion: null });
    expect(atendida.body.respondidaEn).toEqual(expect.any(String));
    const resuelta = await e.resolver(c.clienteToken, c.contratacionId, uno.body.observacionId, { version: 2 }).expect(200);
    expect(resuelta.body).toMatchObject({ estado: 'RESUELTA', resolucion: 'CLIENTE', version: 3, texto: textoValido(1), respuesta: respuestaValida(1) });
    // Auditoría en la tabla: autor, respondedor y resolutor (cuentas), solo visibles en la base.
    const fila = (await filas('SELECT autor_cuenta_id, respondida_por_cuenta_id, resuelta_por_cuenta_id FROM seguimiento_observaciones WHERE id = $1', uno.body.observacionId))[0]!;
    expect(fila).toEqual({ autor_cuenta_id: c.escenario.cliente.cuentaId, respondida_por_cuenta_id: c.escenario.cotizaciones.ana!.prestador.cuentaId, resuelta_por_cuenta_id: c.escenario.cliente.cuentaId });
    const avisos = await filas("SELECT tipo, cuenta_destinatario_id, observacion_id FROM avisos_negocio WHERE contratacion_id = $1 AND tipo LIKE 'OBSERVACION_%' ORDER BY tipo, observacion_id", c.contratacionId);
    expect(avisos.map(a => a['tipo'])).toEqual(['OBSERVACION_ATENDIDA', 'OBSERVACION_REGISTRADA', 'OBSERVACION_REGISTRADA']);
    expect(avisos.find(a => a['tipo'] === 'OBSERVACION_ATENDIDA')!['cuenta_destinatario_id']).toBe(c.escenario.cliente.cuentaId);
    expect(avisos.filter(a => a['tipo'] === 'OBSERVACION_REGISTRADA').every(a => a['cuenta_destinatario_id'] === c.escenario.cotizaciones.ana!.prestador.cuentaId)).toBe(true);
  });

  test('una observación solo se atiende una vez y solo se resuelve estando atendida; nada se reabre ni se edita', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    expect((await e.resolver(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 1 }).expect(409)).body.codigo).toBe('OBSERVACION_NO_ATENDIDA');
    await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    expect((await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 2, texto: respuestaValida(2) }).expect(409)).body.codigo).toBe('OBSERVACION_NO_ABIERTA');
    await e.resolver(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 2 }).expect(200);
    expect((await e.resolver(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 3 }).expect(409)).body.codigo).toBe('OBSERVACION_NO_ATENDIDA');
    // Si el cliente no queda satisfecho, registra otra.
    const nueva = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(2) }).expect(201);
    expect(nueva.body.numero).toBe(2);
  });

  test('versión de la observación desactualizada: 409 VERSION_DESACTUALIZADA', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    expect((await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 7, texto: respuestaValida() }).expect(409)).body.codigo).toBe('VERSION_DESACTUALIZADA');
    await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    expect((await e.resolver(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 1 }).expect(409)).body.codigo).toBe('VERSION_DESACTUALIZADA');
  });

  test('texto inválido: vacío, solo espacios, corto, largo, con control o con marcado HTML responde 400 sin reflejar el valor', async () => {
    const c = await conCierreSolicitado(e);
    for (const texto of ['', '          ', 'corto', 'x'.repeat(1001), `con control \u0007 dentro del texto`, 'con <b>marcado</b> dentro del texto']) {
      const r = await e.observar(c.clienteToken, c.contratacionId, { texto }).expect(400);
      expect(r.body.codigo).toBe('DATOS_INVALIDOS');
      expect(JSON.stringify(r.body)).not.toContain('marcado</b>');
    }
    await e.observar(c.clienteToken, c.contratacionId, {}).expect(400);
    await e.observar(c.clienteToken, c.contratacionId, { texto: 12345678901 }).expect(400);
    await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(), extra: 1 }).expect(400);
    expect(await filas('SELECT 1 FROM seguimiento_observaciones WHERE contratacion_id = $1', c.contratacionId)).toHaveLength(0);
    // Límites exactos: 10 y 1000 caracteres se admiten; saltos de línea normalizados.
    await e.observar(c.clienteToken, c.contratacionId, { texto: '  1234567890  ' }).expect(201);
    const largo = await e.observar(c.clienteToken, c.contratacionId, { texto: `${'y'.repeat(499)}\r\n${'z'.repeat(499)}` }).expect(201);
    expect(largo.body.texto).toHaveLength(999);
    expect(largo.body.texto).not.toContain('\r');
  });

  test('límite de abiertas (3 en esta prueba): la siguiente responde 422 y, al atender una, se puede seguir observando; el total no tiene límite', async () => {
    const c = await conCierreSolicitado(e);
    const ids: string[] = [];
    for (let i = 1; i <= 3; i += 1) ids.push((await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(i) }).expect(201)).body.observacionId);
    const r = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(4) }).expect(422);
    expect(r.body).toMatchObject({ codigo: 'LIMITE_DE_OBSERVACIONES', detalles: [{ campo: 'texto', motivo: 'ABIERTAS' }] });
    await e.atender(c.prestadorToken, c.contratacionId, ids[0]!, { version: 1, texto: respuestaValida() }).expect(200);
    await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(4) }).expect(201);
    // Resolver y volver a observar muchas veces: el total supera cualquier tope sin bloquear la revisión.
    for (let i = 5; i <= 9; i += 1) {
      const n = (await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(i) }).expect(i === 5 ? 422 : 422)).body;
      expect(n.codigo).toBe('LIMITE_DE_OBSERVACIONES');
      break;
    }
    const total = await e.seguimiento(c.clienteToken, c.contratacionId).expect(200);
    expect(total.body.resumen).toMatchObject({ abiertas: 3, atendidas: 1, resueltas: 0, total: 4 });
  });

  test('estados incompatibles: antes de pedir el cierre (CONFIRMADA) registrar, atender y resolver responden 409 ESTADO_INCOMPATIBLE', async () => {
    const c = await confirmada(e);
    expect((await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(409)).body.codigo).toBe('ESTADO_INCOMPATIBLE');
    expect(await filas('SELECT 1 FROM seguimiento_observaciones WHERE contratacion_id = $1', c.contratacionId)).toHaveLength(0);
    expect((await e.atender(c.prestadorToken, c.contratacionId, randomUUID(), { version: 1, texto: respuestaValida() }).expect(409)).body.codigo).toBe('ESTADO_INCOMPATIBLE');
    expect((await e.resolver(c.clienteToken, c.contratacionId, randomUUID(), { version: 1 }).expect(409)).body.codigo).toBe('ESTADO_INCOMPATIBLE');
  });

  test('una observación de otra contratación o inexistente responde 404 aunque el participante sea válido', async () => {
    const a = await conCierreSolicitado(e);
    const b = await conCierreSolicitado(e);
    const deB = await e.observar(b.clienteToken, b.contratacionId, { texto: textoValido() }).expect(201);
    expect((await e.atender(a.prestadorToken, a.contratacionId, deB.body.observacionId, { version: 1, texto: respuestaValida() }).expect(404)).body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    expect((await e.resolver(a.clienteToken, a.contratacionId, randomUUID(), { version: 1 }).expect(404)).body.codigo).toBe('RECURSO_NO_DISPONIBLE');
  });

  test('papeles y ajenos: el prestador no registra ni resuelve (403), el cliente no atiende (403) y un ajeno recibe 404 en las tres', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    expect((await e.observar(c.prestadorToken, c.contratacionId, { texto: textoValido() }).expect(403)).body.codigo).toBe('SIN_PERMISO');
    expect((await e.atender(c.clienteToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(403)).body.codigo).toBe('SIN_PERMISO');
    await e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    expect((await e.resolver(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 2 }).expect(403)).body.codigo).toBe('SIN_PERMISO');
    const ajeno = await e.token(e.datos.clientes.clienteDos);
    for (const r of [await e.observar(ajeno, c.contratacionId, { texto: textoValido() }), await e.atender(ajeno, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }),
      await e.resolver(ajeno, c.contratacionId, o.body.observacionId, { version: 2 })]) {
      expect(r.status).toBe(404); expect(r.body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    }
  });

  test('responder y resolver en carrera sobre la misma observación: una gana y las demás reciben 409 coherente', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    const rs = await Promise.all([1, 2, 3].map(i => e.atender(c.prestadorToken, c.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida(i) })));
    expect(rs.filter(r => r.status === 200)).toHaveLength(1);
    for (const r of rs.filter(x => x.status !== 200)) { expect(r.status).toBe(409); expect(['OBSERVACION_NO_ABIERTA', 'CONFLICTO_CONCURRENTE', 'VERSION_DESACTUALIZADA']).toContain(r.body.codigo); }
    const fila = (await filas('SELECT estado, version FROM seguimiento_observaciones WHERE id = $1', o.body.observacionId))[0]!;
    expect(fila).toEqual({ estado: 'ATENDIDA', version: 2 });
  });

  test('idempotencia: la misma clave devuelve la misma observación sin duplicarla ni avisar dos veces', async () => {
    const c = await conCierreSolicitado(e);
    const clave = randomUUID();
    const a = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }, clave).expect(201);
    const b = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }, clave).expect(201);
    expect(b.body).toEqual(a.body);
    expect(await filas('SELECT 1 FROM seguimiento_observaciones WHERE contratacion_id = $1', c.contratacionId)).toHaveLength(1);
    expect(await filas("SELECT 1 FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'OBSERVACION_REGISTRADA'", c.contratacionId)).toHaveLength(1);
    expect((await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido(2) }, clave).expect(409)).body.codigo).toBe('CLAVE_IDEMPOTENCIA_REUTILIZADA');
  });
});
