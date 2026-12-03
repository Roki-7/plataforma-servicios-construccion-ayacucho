import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// PR04 · matriz de permisos de las seis operaciones (FR-517): cliente, prestador, ajeno, inexistente, sin sesión y sin origen.
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

type Papel = 'CLIENTE' | 'PRESTADOR';
interface Operacion { readonly nombre: string; readonly permitido: Papel | 'AMBOS'; readonly lectura: boolean; readonly enviar: (tk: string | undefined, contratacionId: string, ctx: { observacionId: string }) => ReturnType<Entorno005['solicitarCierre']> }
const operaciones: Operacion[] = [
  { nombre: 'solicitar cierre', permitido: 'PRESTADOR', lectura: false, enviar: (t, id) => e.solicitarCierre(t, id, { version: 3 }) },
  { nombre: 'registrar observación', permitido: 'CLIENTE', lectura: false, enviar: (t, id) => e.observar(t, id, { texto: textoValido() }) },
  { nombre: 'atender observación', permitido: 'PRESTADOR', lectura: false, enviar: (t, id, c) => e.atender(t, id, c.observacionId, { version: 1, texto: respuestaValida() }) },
  { nombre: 'resolver observación', permitido: 'CLIENTE', lectura: false, enviar: (t, id, c) => e.resolver(t, id, c.observacionId, { version: 2 }) },
  { nombre: 'dar conformidad', permitido: 'CLIENTE', lectura: false, enviar: (t, id) => e.conformidad(t, id, { version: 3 }) },
  { nombre: 'consultar seguimiento', permitido: 'AMBOS', lectura: true, enviar: (t, id) => e.seguimiento(t, id) as never },
];

describe('matriz de permisos (6 operaciones × 6 identidades)', () => {
  for (const op of operaciones) {
    test(op.nombre, async () => {
      const c = await conCierreSolicitado(e);
      const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
      const ctx = { observacionId: o.body.observacionId as string };
      const ajeno = await e.token(e.datos.clientes.clienteDos);
      const otroPrestador = await e.token(e.datos.prestadores.beto);
      const participantes: [Papel, string][] = [['CLIENTE', c.clienteToken], ['PRESTADOR', c.prestadorToken]];
      for (const [papel, token] of participantes) {
        const r = await op.enviar(token, c.contratacionId, ctx);
        if (op.permitido === 'AMBOS' || op.permitido === papel) expect([op.nombre, papel, [200, 201, 409, 422].includes(r.status)]).toEqual([op.nombre, papel, true]);
        else expect([op.nombre, papel, r.status, r.body.codigo]).toEqual([op.nombre, papel, 403, 'SIN_PERMISO']);
      }
      for (const [quien, token] of [['ajeno', ajeno], ['prestador de otra contratación', otroPrestador]] as const) {
        const r = await op.enviar(token, c.contratacionId, ctx);
        expect([op.nombre, quien, r.status, r.body.codigo]).toEqual([op.nombre, quien, 404, 'RECURSO_NO_DISPONIBLE']);
      }
      const inexistente = await op.enviar(c.prestadorToken, randomUUID(), ctx);
      const ajenoOtraVez = await op.enviar(ajeno, c.contratacionId, ctx);
      expect([inexistente.status, inexistente.body]).toEqual([ajenoOtraVez.status, ajenoOtraVez.body]);
      expect((await op.enviar(undefined, c.contratacionId, ctx)).status).toBe(401);
      expect((await op.enviar('token-invalido', c.contratacionId, ctx)).status).toBe(401);
    });
  }

  test('las mutaciones exigen Origin e Idempotency-Key; la lectura no exige ninguno y responde sin caché', async () => {
    const c = await conCierreSolicitado(e);
    const base = (ruta: string) => e.http.post(`/api/v1/contrataciones/${c.contratacionId}/${ruta}`).set('Authorization', `Bearer ${c.clienteToken}`);
    expect((await base('observaciones').set('Idempotency-Key', randomUUID()).send({ texto: textoValido() })).status).toBe(400);
    expect((await base('observaciones').set('Origin', e.config.origen).send({ texto: textoValido() })).status).toBe(400);
    expect((await base('observaciones').set('Origin', 'https://otro.example.invalid').set('Idempotency-Key', randomUUID()).send({ texto: textoValido() })).status).toBe(403);
    const lectura = await e.seguimiento(c.clienteToken, c.contratacionId).expect(200);
    expect(lectura.headers['cache-control']).toBe('no-store');
  });
});
