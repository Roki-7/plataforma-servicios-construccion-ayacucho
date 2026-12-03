import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, montar004, relojControlable, type Entorno004 } from '../../soporte/contratacion/escenarios.js';

// PR10 · idempotencia (FR-418) y atomicidad de cada operación (FR-420) con fallas inyectadas en PostgreSQL real.
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const una = async (sql: string, ...p: unknown[]) => (await filas(sql, ...p))[0]!;
/** Rastro completo de una solicitud: lo que ninguna operación repetida o fallida puede alterar. */
const rastro = async (solicitudId: string) => ({
  contrataciones: await filas('SELECT id, estado, version FROM contrataciones WHERE solicitud_id = $1 ORDER BY creada_en, id', solicitudId),
  transiciones: (await una('SELECT count(*)::int AS n FROM contrataciones_transiciones t JOIN contrataciones c ON c.id = t.contratacion_id WHERE c.solicitud_id = $1', solicitudId)).n,
  avisos: (await una('SELECT count(*)::int AS n FROM avisos_negocio a JOIN contrataciones c ON c.id = a.contratacion_id WHERE c.solicitud_id = $1', solicitudId)).n,
  cotizaciones: await filas('SELECT id, estado, seleccion_pendiente, version FROM cotizaciones WHERE solicitud_id = $1 ORDER BY id', solicitudId),
  solicitud: await una('SELECT estado, version FROM solicitudes WHERE id = $1', solicitudId),
  bitacora: (await una('SELECT count(*)::int AS n FROM solicitudes_bitacora WHERE solicitud_id = $1', solicitudId)).n,
});

describe('idempotencia', () => {
  test('repetir con la misma clave devuelve lo mismo y no crea registros, transiciones ni avisos: elegir, confirmar, rechazar y retirar', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    // Elegir.
    const claveElegir = randomUUID();
    const a = await elegirDe(e, s, 'ana', claveElegir).expect(201);
    const despuesDeElegir = await rastro(s.solicitudId);
    const a2 = await elegirDe(e, s, 'ana', claveElegir).expect(201);
    expect(a2.body).toEqual(a.body);
    expect(await rastro(s.solicitudId)).toEqual(despuesDeElegir);
    // Rechazar, luego elegir otra y retirarla, luego elegir otra y confirmarla: cada paso repetido con su clave.
    const id = a.body.contratacionId;
    const claveRechazo = randomUUID();
    const r = await e.rechazar(s.cotizaciones.ana!.token, id, { version: 1 }, claveRechazo).expect(200);
    const trasRechazo = await rastro(s.solicitudId);
    expect((await e.rechazar(s.cotizaciones.ana!.token, id, { version: 1 }, claveRechazo).expect(200)).body).toEqual(r.body);
    expect(await rastro(s.solicitudId)).toEqual(trasRechazo);

    const b = await elegirDe(e, s, 'beto').expect(201);
    const claveRetiro = randomUUID();
    const t = await e.retirar(s.clienteToken, b.body.contratacionId, { version: 1 }, claveRetiro).expect(200);
    const trasRetiro = await rastro(s.solicitudId);
    expect((await e.retirar(s.clienteToken, b.body.contratacionId, { version: 1 }, claveRetiro).expect(200)).body).toEqual(t.body);
    expect(await rastro(s.solicitudId)).toEqual(trasRetiro);

    const c = await elegirDe(e, s, 'ana').expect(201);
    const claveConfirmar = randomUUID();
    const k = await e.confirmar(s.cotizaciones.ana!.token, c.body.contratacionId, { version: 1 }, claveConfirmar).expect(200);
    const trasConfirmar = await rastro(s.solicitudId);
    expect((await e.confirmar(s.cotizaciones.ana!.token, c.body.contratacionId, { version: 1 }, claveConfirmar).expect(200)).body).toEqual(k.body);
    expect(await rastro(s.solicitudId)).toEqual(trasConfirmar);
  });

  test('la misma clave con otro contenido es 409 CLAVE_IDEMPOTENCIA_REUTILIZADA y no cambia nada', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const clave = randomUUID();
    await elegirDe(e, s, 'ana', clave).expect(201);
    const antes = await rastro(s.solicitudId);
    const otra = await elegirDe(e, s, 'beto', clave).expect(409);
    expect(otra.body.codigo).toBe('CLAVE_IDEMPOTENCIA_REUTILIZADA');
    expect(await rastro(s.solicitudId)).toEqual(antes);
  });

  test('la clave es obligatoria y debe ser un UUID; una clave de otra cuenta no se mezcla con la propia', async () => {
    const s = await escenario004(e);
    const sinClave = await e.http.post('/api/v1/contrataciones/aceptaciones').set('Authorization', `Bearer ${s.clienteToken}`).set('Origin', e.config.origen)
      .send({ cotizacionId: s.cotizaciones.ana!.cotizacionId, versionCotizacion: s.cotizaciones.ana!.version });
    expect(sinClave.status).toBe(400);
    expect((await elegirDe(e, s, 'ana', 'no-es-uuid')).status).toBe(400);
    expect(await una('SELECT count(*)::int AS n FROM contrataciones WHERE solicitud_id = $1', s.solicitudId)).toEqual({ n: 0 });
    // La misma clave usada por otra cuenta se evalúa de forma independiente (no devuelve la respuesta ajena).
    const clave = randomUUID();
    await elegirDe(e, s, 'ana', clave).expect(201);
    const ajeno = await e.token(e.datos.clientes.clienteDos);
    const r = await e.elegir(ajeno, { cotizacionId: s.cotizaciones.ana!.cotizacionId, versionCotizacion: s.cotizaciones.ana!.version }, clave);
    expect(r.status).toBe(404);
  });
});

/** Instala un disparador que falla al insertar en `tabla` cuando se cumple `condicion`; lo retira siempre. */
async function conFalla(tabla: string, condicion: string, trabajo: () => Promise<void>): Promise<void> {
  const nombre = `falla_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  await e.db.query(`CREATE FUNCTION ${nombre}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF ${condicion} THEN RAISE EXCEPTION 'fallo inyectado' USING ERRCODE = 'XX000'; END IF; RETURN NEW; END; $f$`);
  await e.db.query(`CREATE TRIGGER ${nombre} BEFORE INSERT ON ${tabla} FOR EACH ROW EXECUTE FUNCTION ${nombre}()`);
  try { await trabajo(); } finally { await e.db.query(`DROP TRIGGER ${nombre} ON ${tabla}`); await e.db.query(`DROP FUNCTION ${nombre}()`); }
}

describe('atomicidad: si cualquier escritura falla, no queda nada a medias y reintentar con la misma clave funciona', () => {
  test('elegir: falla al registrar el aviso, la transición o la contratación', async () => {
    const casos: [string, string][] = [['avisos_negocio', "NEW.tipo = 'SELECCION_RECIBIDA'"], ['contrataciones_transiciones', 'TRUE'], ['contrataciones_terminos', 'TRUE'], ['contrataciones', 'TRUE']];
    for (const [tabla, condicion] of casos) {
      const s = await escenario004(e);
      const antes = await rastro(s.solicitudId);
      const clave = randomUUID();
      await conFalla(tabla, condicion, async () => { expect([tabla, (await elegirDe(e, s, 'ana', clave)).status]).toEqual([tabla, 503]); });
      expect([tabla, await rastro(s.solicitudId)]).toEqual([tabla, antes]);
      await elegirDe(e, s, 'ana', clave).expect(201);
      expect((await rastro(s.solicitudId)).contrataciones).toHaveLength(1);
    }
  });

  test('confirmar: falla al registrar el aviso, la bitácora de la solicitud o la transición', async () => {
    const casos: [string, string][] = [['avisos_negocio', "NEW.tipo = 'CONTRATACION_CONFIRMADA'"], ['solicitudes_bitacora', "NEW.tipo = 'CONTRATADA'"], ['contrataciones_transiciones', "NEW.hacia = 'CONFIRMADA'"]];
    for (const [tabla, condicion] of casos) {
      const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
      const elegida = await elegirDe(e, s, 'ana').expect(201);
      const antes = await rastro(s.solicitudId);
      const clave = randomUUID();
      await conFalla(tabla, condicion, async () => { expect([tabla, (await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }, clave)).status]).toEqual([tabla, 503]); });
      // Ni la solicitud pasó a CONTRATADA ni las otras cotizaciones quedaron NO_SELECCIONADAS.
      expect([tabla, await rastro(s.solicitudId)]).toEqual([tabla, antes]);
      await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: 1 }, clave).expect(200);
      expect((await una('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).estado).toBe('CONTRATADA');
    }
  });

  test('rechazar, retirar y vencer: una falla al registrar la transición o el aviso lo deja todo como estaba', async () => {
    for (const [nombre, tipoAviso] of [['rechazar', 'SELECCION_RECHAZADA'], ['retirar', 'SELECCION_RETIRADA'], ['vencer', 'SELECCION_VENCIDA']] as const) {
      const s = await escenario004(e);
      const elegida = await elegirDe(e, s, 'ana').expect(201);
      const id = elegida.body.contratacionId;
      if (nombre === 'vencer') reloj.avanzar(25 * 3_600_000);
      const antes = await rastro(s.solicitudId);
      await conFalla('avisos_negocio', `NEW.tipo = '${tipoAviso}'`, async () => {
        if (nombre === 'rechazar') expect((await e.rechazar(s.cotizaciones.ana!.token, id, { version: 1 })).status).toBe(503);
        else if (nombre === 'retirar') expect((await e.retirar(s.clienteToken, id, { version: 1 })).status).toBe(503);
        else expect((await e.vencer()).fallidas).toBeGreaterThanOrEqual(1);
      });
      expect([nombre, await rastro(s.solicitudId)]).toEqual([nombre, antes]);
    }
    // Sin la falla, el proceso de vencimiento termina lo que dejó pendiente.
    await e.vencer();
  });
});
