import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { elegirDe, escenario004 } from '../../soporte/contratacion/escenarios.js';
import { avisosDe, comoEntorno005, confirmada, montar006, type Entorno006 } from '../../soporte/notificaciones/escenarios.js';

// T015 a T023 · Bandeja con la aplicación real: lista y cursor, resumen, marcado de lectura, permisos (404 idéntico), privacidad con datos centinela, concurrencia e independencia de la entrega.
let e: Entorno006;
beforeAll(async () => { e = await montar006(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const cuenta2 = () => e.datos.clientes.clienteDos;

/** Inserta `n` avisos para una cuenta con fechas consecutivas y un grupo con la misma fecha exacta (para el desempate del cursor). */
async function sembrar(cuentaId: string, n: number, mismaFecha = 0, desplazamiento = 0) {
  await filas(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id, creado_en)
    SELECT $1::uuid, 'CIERRE_SOLICITADO', gen_random_uuid(), 'CIERRE_SOLICITADO:' || c.id::text || ':' || $1::uuid::text, c.id,
      CASE WHEN g <= $3::int THEN timestamptz '2026-06-01T00:00:00.000000Z' ELSE timestamptz '2026-06-01T00:00:00Z' + ((g + $4::int) * interval '1 second') END
    FROM (SELECT g, gen_random_uuid() AS id FROM generate_series(1, $2::int) g) c(g, id)`, cuentaId, n, mismaFecha, desplazamiento);
}

describe('lista y cursor (US1)', () => {
  test('sin avisos: lista vacía y contador 0', async () => {
    const tk = await e.token(e.datos.clientes.clienteDos);
    const lista = await e.avisos(tk).expect(200);
    expect(lista.body).toEqual({ avisos: [], siguienteCursor: null }); expect(lista.headers['cache-control']).toBe('no-store');
    expect((await e.resumen(tk).expect(200)).body).toEqual({ noLeidos: 0, requierenRespuesta: [] });
  });

  test('una página completa de 55 avisos con fechas repetidas: sin repetir ni omitir, recientes primero, estable ante avisos nuevos', async () => {
    const dueno = e.datos.ambosPerfiles; const tk = await e.token(dueno);
    await sembrar(dueno.cuentaId, 55, 12);
    const vistos: string[] = []; let cursor: string | null = null; let paginas = 0;
    do {
      const r = await e.avisos(tk, `?limite=20${cursor ? `&cursor=${cursor}` : ''}`).expect(200) as { body: { avisos: { avisoId: string }[]; siguienteCursor: string | null } };
      vistos.push(...r.body.avisos.map((a: { avisoId: string }) => a.avisoId)); cursor = r.body.siguienteCursor; paginas += 1;
      if (paginas === 1) await sembrar(dueno.cuentaId, 3, 0, 1000); // llegan avisos más recientes entre páginas: no alteran la continuidad
      expect(r.body.avisos.length).toBeLessThanOrEqual(20);
    } while (cursor);
    expect(paginas).toBe(3); expect(vistos).toHaveLength(55); expect(new Set(vistos).size).toBe(55);
    const esperado = (await filas('SELECT id FROM avisos_negocio WHERE cuenta_destinatario_id = $1 ORDER BY creado_en DESC, id DESC', dueno.cuentaId)).map(f => f.id as string);
    const originales = esperado.filter(id => vistos.includes(id)); expect(vistos).toEqual(originales);
  });

  test('el filtro NO_LEIDOS y el contador reflejan la lectura; límites del contrato', async () => {
    const dueno = e.datos.prestadores.dario; const tk = await e.token(dueno);
    await sembrar(dueno.cuentaId, 4);
    const todos = (await e.avisos(tk).expect(200)).body.avisos as { avisoId: string; leido: boolean }[];
    expect(todos).toHaveLength(4); expect(todos.every(a => !a.leido)).toBe(true);
    await e.leer(tk, todos[0]!.avisoId).expect(200); await e.leer(tk, todos[2]!.avisoId).expect(200);
    const noLeidos = (await e.avisos(tk, '?filtro=NO_LEIDOS').expect(200)).body.avisos as { avisoId: string }[];
    expect(noLeidos.map(a => a.avisoId).sort()).toEqual([todos[1]!.avisoId, todos[3]!.avisoId].sort());
    expect((await e.resumen(tk).expect(200)).body.noLeidos).toBe(2);
    expect((await e.avisos(tk, '?limite=1').expect(200)).body.avisos).toHaveLength(1);
  });

  test.each([['?limite=0'], ['?limite=51'], ['?limite=abc'], ['?filtro=OTRO'], ['?cursor=***'], ['?cursor=' + 'A'.repeat(201)], ['?otro=1'], ['?limite=1&limite=2'], ['?cursor=' + Buffer.from('x|y').toString('base64url')]])('consulta inválida %s: 400 sin reflejar el valor', async (consulta) => {
    const tk = await e.token(cuenta2());
    const r = await e.avisos(tk, consulta).expect(400);
    expect(r.body.codigo).toBe('DATOS_INVALIDOS'); expect(JSON.stringify(r.body)).not.toContain(decodeURIComponent(consulta.split('=')[1] ?? '###'));
  });
});

describe('avisos reales de los flujos de 003 a 005 (US1, US5)', () => {
  test('cada parte ve solo sus avisos, sin datos de la contraparte; el prestador ve el plazo mientras la selección esté en confirmación', async () => {
    const esc = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' }, cliente: 'clienteUno' });
    const elegida = await elegirDe(e, esc, 'ana').expect(201);
    const ana = esc.cotizaciones.ana!; const beto = esc.cotizaciones.beto!;
    const deAna = (await e.avisos(ana.token).expect(200)).body.avisos as { tipo: string; requiereRespuesta: { venceEn: string } | null; enlace: string }[];
    const sel = deAna.find(a => a.tipo === 'SELECCION_RECIBIDA')!; expect(sel).toBeDefined();
    expect(sel.requiereRespuesta?.venceEn).toMatch(/^\d{4}-\d{2}-\d{2}T/); expect(sel.enlace).toBe(`/contrataciones/${elegida.body.contratacionId}`);
    const resumenAna = (await e.resumen(ana.token).expect(200)).body; expect(resumenAna.requierenRespuesta).toHaveLength(1); expect(resumenAna.requierenRespuesta[0].tipo).toBe('SELECCION_RECIBIDA');
    const deBeto = (await e.avisos(beto.token).expect(200)).body.avisos as { tipo: string }[];
    expect(deBeto.some(a => a.tipo === 'SELECCION_RECIBIDA')).toBe(false); expect((await e.resumen(beto.token).expect(200)).body.requierenRespuesta).toEqual([]);
    expect((await e.resumen(esc.clienteToken).expect(200)).body.requierenRespuesta).toEqual([]);
    expect((await e.avisos(esc.clienteToken).expect(200)).body.avisos.some((a: { tipo: string }) => a.tipo === 'SELECCION_RECIBIDA')).toBe(false);
    // Al confirmar, el plazo deja de existir y el aviso lo refleja.
    await e.confirmar(ana.token, elegida.body.contratacionId, { version: elegida.body.version }).expect(200);
    const despues = (await e.avisos(ana.token).expect(200)).body.avisos as { tipo: string; requiereRespuesta: unknown }[];
    expect(despues.find(a => a.tipo === 'SELECCION_RECIBIDA')!.requiereRespuesta).toBeNull();
    expect((await e.resumen(ana.token).expect(200)).body.requierenRespuesta).toEqual([]);
    expect((await e.avisos(esc.clienteToken).expect(200)).body.avisos.map((a: { tipo: string }) => a.tipo)).toContain('CONTRATACION_CONFIRMADA');
    expect((await e.avisos(beto.token).expect(200)).body.avisos.map((a: { tipo: string }) => a.tipo)).toContain('COTIZACION_NO_SELECCIONADA');
  });

  test('el plazo vencido (reloj de la aplicación) deja de destacar el aviso', async () => {
    const reloj = (await import('../../soporte/notificaciones/escenarios.js')).relojControlable(new Date());
    const otro = await montar006({ reloj, plazoHoras: 24 });
    try {
      const esc = await escenario004(otro, { cotizan: { ana: 'DEFINITIVA' } });
      await elegirDe(otro, esc, 'ana').expect(201);
      const tk = esc.cotizaciones.ana!.token;
      expect((await otro.resumen(tk).expect(200)).body.requierenRespuesta).toHaveLength(1);
      reloj.avanzar(25 * 3_600_000);
      expect((await otro.resumen(tk).expect(200)).body.requierenRespuesta).toEqual([]);
      expect((await otro.avisos(tk).expect(200)).body.avisos.find((a: { tipo: string }) => a.tipo === 'SELECCION_RECIBIDA').requiereRespuesta).toBeNull();
    } finally { await otro.cerrar(); }
  }, 240000);

  test('los textos y los registros no contienen correos, teléfonos, nombres ni identificadores de cuentas ajenas (datos centinela)', async () => {
    const c = await confirmada(comoEntorno005(e));
    for (const tk of [c.clienteToken, c.prestadorToken]) {
      const cuerpo = JSON.stringify((await e.avisos(tk).expect(200)).body) + JSON.stringify((await e.resumen(tk).expect(200)).body);
      expect(cuerpo).not.toMatch(/@/);
      for (const cuenta of [c.escenario.cliente, c.escenario.cotizaciones.ana!.prestador]) { expect(cuerpo).not.toContain(cuenta.correo); expect(cuerpo).not.toContain(cuenta.cuentaId); }
      expect(Object.keys((JSON.parse(cuerpo.slice(0, cuerpo.indexOf('}{"noLeidos"') + 1)) as { avisos: object[] }).avisos[0]!).sort()).toEqual(['avisoId', 'creadoEn', 'enlace', 'familia', 'leido', 'leidoEn', 'mensaje', 'requiereRespuesta', 'tipo', 'titulo']);
    }
    expect(Number((await filas("SELECT count(*) AS n FROM avisos_negocio a WHERE a::text LIKE '%@%'"))[0]!.n)).toBe(0);
  });
});

describe('marcar como leído (US2)', () => {
  test('marca con fecha, repetirlo conserva la fecha original, una clave repetida devuelve el mismo resultado y la entrega no cambia', async () => {
    const dueno = e.datos.prestadores.carla; const tk = await e.token(dueno); await sembrar(dueno.cuentaId, 1);
    const [a] = (await e.avisos(tk).expect(200)).body.avisos as { avisoId: string }[];
    const entregaAntes = (await avisosDe(e.db, dueno.cuentaId))[0]!['entrega_correo'];
    const clave = randomUUID();
    const r1 = await e.leer(tk, a!.avisoId, { leido: true }, clave).expect(200);
    expect(r1.body.leido).toBe(true); expect(r1.body.leidoEn).toMatch(/^\d{4}-/); expect(r1.headers['cache-control']).toBe('no-store');
    const r2 = await e.leer(tk, a!.avisoId, { leido: true }, clave).expect(200); expect(r2.body).toEqual(r1.body);
    const r3 = await e.leer(tk, a!.avisoId, { leido: true }, randomUUID()).expect(200); expect(r3.body.leidoEn).toBe(r1.body.leidoEn);
    expect((await avisosDe(e.db, dueno.cuentaId))[0]!['entrega_correo']).toBe(entregaAntes);
    expect((await e.resumen(tk).expect(200)).body.noLeidos).toBe(0);
  });

  test('un aviso ajeno y uno inexistente devuelven el mismo 404; un tercero no lo lee ni lo marca', async () => {
    const dueno = e.datos.prestadores.elena; const duenoTk = await e.token(dueno); await sembrar(dueno.cuentaId, 1);
    const [a] = (await e.avisos(duenoTk).expect(200)).body.avisos as { avisoId: string }[];
    const ajeno = await e.token(cuenta2());
    const ajenoR = await e.leer(ajeno, a!.avisoId).expect(404); const inexistente = await e.leer(ajeno, randomUUID()).expect(404);
    expect(ajenoR.body).toEqual(inexistente.body); expect(ajenoR.body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    expect((await e.avisos(ajeno).expect(200)).body.avisos.some((x: { avisoId: string }) => x.avisoId === a!.avisoId)).toBe(false);
    expect((await filas('SELECT leido_en FROM avisos_negocio WHERE id = $1', a!.avisoId))[0]!['leido_en']).toBeNull();
  });

  test.each([
    ['leido=false', { leido: false }, 400, 'DATOS_INVALIDOS'], ['cuerpo vacío', {}, 400, 'DATOS_INVALIDOS'], ['campo extra', { leido: true, otro: 1 }, 400, 'PROPIEDAD_NO_ADMITIDA'],
    ['tipo erróneo', { leido: 'true' }, 400, 'DATOS_INVALIDOS'],
  ])('cuerpo %s: %i', async (_n, cuerpo, http, codigo) => {
    const tk = await e.token(cuenta2());
    const r = await e.leer(tk, randomUUID(), cuerpo).expect(http); expect(r.body.codigo).toBe(codigo);
  });
  test('sin Origin 400, con otro Origin 403, sin Idempotency-Key 400, sin sesión 401 y con identificador mal formado 400', async () => {
    const tk = await e.token(cuenta2()); const id = randomUUID();
    expect((await e.sinOrigen(tk, id).expect(400)).body.codigo).toBe('CABECERA_REQUERIDA');
    expect((await e.http.patch(`/api/v1/avisos/${id}`).set('Authorization', `Bearer ${tk}`).set('Origin', 'https://otro.example').set('Idempotency-Key', randomUUID()).send({ leido: true }).expect(403)).body.codigo).toBe('ORIGEN_NO_ADMITIDO');
    expect((await e.http.patch(`/api/v1/avisos/${id}`).set('Authorization', `Bearer ${tk}`).set('Origin', e.config.origen).send({ leido: true }).expect(400)).body.codigo).toBe('CABECERA_REQUERIDA');
    await e.leer(undefined, id).expect(401); await e.leer(tk, 'no-es-uuid').expect(400);
  });
  test('sin sesión las tres operaciones devuelven 401', async () => {
    await e.avisos(undefined).expect(401); await e.resumen(undefined).expect(401);
  });
  test('diez marcados simultáneos del mismo aviso terminan bien y conservan la fecha del primero', async () => {
    const dueno = e.datos.ambosPerfiles; const tk = await e.token(dueno);
    const [a] = (await e.avisos(tk, '?limite=1').expect(200)).body.avisos as { avisoId: string }[];
    const rs = await Promise.all(Array.from({ length: 10 }, () => e.leer(tk, a!.avisoId)));
    expect(rs.map(r => r.status)).toEqual(Array(10).fill(200));
    expect(new Set(rs.map(r => r.body.leidoEn)).size).toBe(1);
    expect((await filas('SELECT leido_en FROM avisos_negocio WHERE id = $1', a!.avisoId))).toHaveLength(1);
  });
});
