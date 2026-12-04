import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { confirmada, comoEntorno005, montar006, type Entorno006 } from '../../soporte/notificaciones/escenarios.js';

// T002 a T005 · Migración 1796000000012: restricciones, disparador, índices, planes de ejecución y reversión segura con PostgreSQL real. Las escrituras directas imitan un defecto.
let e: Entorno006;
beforeAll(async () => { e = await montar006(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const rechaza = (sql: string, ...p: unknown[]) => expect(e.db.query(sql, p)).rejects.toThrow();

type Estado = 'NO_APLICA' | 'PENDIENTE' | 'ENVIANDO' | 'ENVIADO' | 'FALLIDO' | 'OMITIDO';
const columnas: Record<Estado, string> = {
  NO_APLICA: "'NO_APLICA', 0, NULL, NULL, NULL, NULL",
  PENDIENTE: "'PENDIENTE', 0, now(), NULL, NULL, NULL",
  ENVIANDO: "'ENVIANDO', 1, now(), now()+interval '1 minute', NULL, NULL",
  ENVIADO: "'ENVIADO', 1, NULL, NULL, now(), NULL",
  FALLIDO: "'FALLIDO', 8, NULL, NULL, NULL, 'SMTP_NO_DISPONIBLE'",
  OMITIDO: "'OMITIDO', 0, NULL, NULL, NULL, 'SIN_CORREO'",
};
/** Inserta un aviso directamente en el estado indicado (sin pasar por el registro de la aplicación). */
async function insertar(estado: Estado, tipo = 'CIERRE_SOLICITADO'): Promise<string> {
  const cuenta = randomUUID(); const contratacion = randomUUID(); const solicitud = randomUUID();
  const r = await filas(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id, entrega_correo, intentos_entrega, proximo_intento_en, lease_hasta, enviado_en, motivo_entrega)
    VALUES ($1::uuid, $2::text, $3::uuid, $2::text || ':' || $4::uuid::text || ':' || $1::uuid::text, $4::uuid, ${columnas[estado]}) RETURNING id`, cuenta, tipo, solicitud, contratacion);
  return r[0]!.id as string;
}

describe('estructura', () => {
  test('hay 29 migraciones y la última es la 1796000000012', async () => {
    expect(Number((await filas('SELECT count(*) AS n FROM migrations'))[0]!.n)).toBe(29);
    expect(String((await filas('SELECT name FROM migrations ORDER BY id DESC LIMIT 1'))[0]!.name)).toMatch(/1796000000012$/);
  });
  test('las filas anteriores a la 006 quedan NO_APLICA, no leídas y sin intentos (D7)', async () => {
    const solicitud = randomUUID(); const cuenta = randomUUID();
    await filas(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, version_trabajo, clave_logica) VALUES ($1::uuid, 'SOLICITUD_CAMBIADA', $2::uuid, 1, 'SOLICITUD_CAMBIADA:' || $2::uuid::text || ':1:' || $1::uuid::text)`, cuenta, solicitud);
    expect(await filas('SELECT entrega_correo, leido_en, intentos_entrega, prioridad, recuperaciones, estado FROM avisos_negocio WHERE cuenta_destinatario_id = $1', cuenta))
      .toEqual([{ entrega_correo: 'NO_APLICA', leido_en: null, intentos_entrega: 0, prioridad: 0, recuperaciones: 0, estado: 'REGISTRADO' }]);
  });
  test('la columna heredada estado sigue siendo REGISTRADO y no se relajó ninguna restricción anterior', async () => {
    await rechaza("UPDATE avisos_negocio SET estado = 'ENVIADO' WHERE false OR id = (SELECT id FROM avisos_negocio LIMIT 1)");
    const restricciones = (await filas("SELECT conname FROM pg_constraint WHERE conrelid = 'avisos_negocio'::regclass")).map(r => r.conname);
    for (const nombre of ['avisos_negocio_forma_y_clave', 'avisos_negocio_tipo_dominio', 'avisos_negocio_entrega_dominio', 'avisos_negocio_entrega_coherente', 'avisos_negocio_prioridad_tipo', 'avisos_negocio_sin_correo_tipo', 'avisos_negocio_recuperaciones']) expect(restricciones).toContain(nombre);
  });
  test('existen los índices parciales de la lista, la cola, los prioritarios y la recuperación', async () => {
    const indices = (await filas("SELECT indexname FROM pg_indexes WHERE tablename = 'avisos_negocio'")).map(r => r.indexname);
    for (const nombre of ['avisos_negocio_por_destinatario', 'avisos_negocio_no_leidos', 'avisos_negocio_entrega_pendiente', 'avisos_negocio_prioritarios', 'avisos_negocio_fallidos_recuperables']) expect(indices).toContain(nombre);
  });
});

describe('restricciones de coherencia', () => {
  test.each([
    ['PENDIENTE sin próximo intento', "entrega_correo='PENDIENTE'"],
    ['ENVIANDO sin arrendamiento', "entrega_correo='ENVIANDO', intentos_entrega=1"],
    ['ENVIANDO sin intentos', "entrega_correo='ENVIANDO', lease_hasta=now()"],
    ['ENVIADO sin fecha de envío', "entrega_correo='ENVIADO', intentos_entrega=1"],
    ['ENVIADO con motivo', "entrega_correo='ENVIADO', enviado_en=now(), motivo_entrega='SMTP_NO_DISPONIBLE'"],
    ['FALLIDO sin motivo', "entrega_correo='FALLIDO', intentos_entrega=8"],
    ['OMITIDO con motivo transitorio', "entrega_correo='OMITIDO', motivo_entrega='SMTP_NO_DISPONIBLE'"],
    ['estado de entrega desconocido', "entrega_correo='REGISTRADO'"],
    ['más de 8 intentos', "intentos_entrega=9"],
    ['motivo desconocido', "motivo_entrega='OTRO'"],
    ['NO_APLICA con intentos', "intentos_entrega=1"],
    ['prioridad 2', "prioridad=2"],
    ['más de 10 recuperaciones', "recuperaciones=11"],
  ])('rechaza %s', async (_n, asignaciones) => {
    const cuenta = randomUUID(); const c = randomUUID();
    await expect(e.db.query(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id) VALUES ($1::uuid, 'CIERRE_SOLICITADO', $2::uuid, 'CIERRE_SOLICITADO:' || $3::uuid::text || ':' || $1::uuid::text, $3::uuid)`, [cuenta, randomUUID(), c])).resolves.toBeDefined();
    await expect(e.db.query(`UPDATE avisos_negocio SET ${asignaciones} WHERE contratacion_id = $1`, [c])).rejects.toThrow();
  });
  test('la prioridad solo se admite en SELECCION_RECIBIDA y los tipos sin correo solo admiten NO_APLICA', async () => {
    const insertarTipo = (tipo: string, extra: string, valores: string) => {
      const cuenta = randomUUID(); const solicitud = randomUUID(); const contratacion = randomUUID();
      const sol = tipo.startsWith('SOLICITUD'); const version = tipo === 'SOLICITUD_CERRADA' ? null : sol ? 1 : null;
      const clave = sol ? `${tipo}:${solicitud}:${tipo === 'SOLICITUD_CERRADA' ? 'cierre' : '1'}:${cuenta}` : `${tipo}:${contratacion}:${cuenta}`;
      return e.db.query(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, version_trabajo, clave_logica, contratacion_id${extra}) VALUES ($1::uuid, $2::text, $3::uuid, $4::integer, $5::text, $6::uuid${valores})`,
        [cuenta, tipo, solicitud, version, clave, sol ? null : contratacion]);
    };
    await expect(insertarTipo('CIERRE_SOLICITADO', ', prioridad', ', 1')).rejects.toThrow();
    await expect(insertarTipo('SELECCION_RECIBIDA', ', prioridad', ', 1')).resolves.toBeDefined();
    await expect(insertarTipo('SOLICITUD_CAMBIADA', ", entrega_correo, proximo_intento_en", ", 'PENDIENTE', now()")).rejects.toThrow();
    await expect(insertarTipo('SOLICITUD_CERRADA', ", entrega_correo, proximo_intento_en", ", 'PENDIENTE', now()")).rejects.toThrow();
    await expect(insertarTipo('SOLICITUD_CAMBIADA', '', '')).resolves.toBeDefined();
  });
});

describe('disparador de protección', () => {
  test('ningún aviso se elimina', async () => {
    const id = await insertar('PENDIENTE');
    await expect(e.db.query('DELETE FROM avisos_negocio WHERE id = $1', [id])).rejects.toThrow(/no se eliminan/);
    expect(await filas('SELECT 1 FROM avisos_negocio WHERE id = $1', id)).toHaveLength(1);
  });
  test.each([['cuenta_destinatario_id', 'gen_random_uuid()'], ['tipo', "'CONTRATACION_FINALIZADA'"], ['solicitud_id', 'gen_random_uuid()'], ['clave_logica', "'x'"],
    ['creado_en', "now() + interval '1 day'"], ['contratacion_id', 'gen_random_uuid()'], ['prioridad', '1'], ['id', 'gen_random_uuid()']])('la identidad no cambia: %s', async (columna, valor) => {
    const id = await insertar('NO_APLICA');
    await expect(e.db.query(`UPDATE avisos_negocio SET ${columna} = ${valor} WHERE id = $1`, [id])).rejects.toThrow();
  });
  test('la lectura se fija una vez: no se revierte ni se cambia, y repetirla con el mismo valor no falla', async () => {
    const id = await insertar('NO_APLICA');
    await filas("UPDATE avisos_negocio SET leido_en = '2026-12-03T10:00:00Z' WHERE id = $1", id);
    await filas("UPDATE avisos_negocio SET leido_en = '2026-12-03T10:00:00Z' WHERE id = $1", id);
    await rechaza('UPDATE avisos_negocio SET leido_en = NULL WHERE id = $1', id);
    await rechaza("UPDATE avisos_negocio SET leido_en = '2026-12-04T10:00:00Z' WHERE id = $1", id);
  });
  test('leer no cambia la entrega y entregar no cambia la lectura', async () => {
    const id = await insertar('PENDIENTE');
    await filas("UPDATE avisos_negocio SET leido_en = now() WHERE id = $1", id);
    expect((await filas('SELECT entrega_correo, intentos_entrega FROM avisos_negocio WHERE id = $1', id))[0]).toEqual({ entrega_correo: 'PENDIENTE', intentos_entrega: 0 });
    await filas("UPDATE avisos_negocio SET entrega_correo='ENVIANDO', intentos_entrega=1, lease_hasta=now()+interval '1 minute' WHERE id = $1", id);
    expect((await filas('SELECT leido_en IS NOT NULL AS leido FROM avisos_negocio WHERE id = $1', id))[0]).toEqual({ leido: true });
  });
  test('matriz completa de transiciones de entrega: solo las permitidas', async () => {
    const permitidas: Record<string, readonly Estado[]> = { PENDIENTE: ['ENVIANDO', 'OMITIDO'], ENVIANDO: ['ENVIADO', 'PENDIENTE', 'FALLIDO', 'OMITIDO'], FALLIDO: ['PENDIENTE'] };
    const estados: Estado[] = ['NO_APLICA', 'PENDIENTE', 'ENVIANDO', 'ENVIADO', 'FALLIDO', 'OMITIDO'];
    const desviaciones: string[] = [];
    for (const desde of estados) for (const hacia of estados) {
      if (desde === hacia) continue;
      const id = await insertar(desde);
      const intentos = desde === 'FALLIDO' && hacia === 'PENDIENTE' ? 0 : desde === 'PENDIENTE' && hacia === 'ENVIANDO' ? 1 : desde === 'NO_APLICA' ? 1 : desde === 'OMITIDO' ? 0 : desde === 'PENDIENTE' ? 0 : desde === 'FALLIDO' ? 8 : 1;
      const sql = `UPDATE avisos_negocio SET entrega_correo='${hacia}', intentos_entrega=${hacia === 'NO_APLICA' ? 0 : Math.max(intentos, hacia === 'ENVIANDO' || hacia === 'ENVIADO' ? 1 : 0)}, lease_hasta=${hacia === 'ENVIANDO' ? "now()+interval '1 minute'" : 'NULL'}, ` +
        `enviado_en=${hacia === 'ENVIADO' ? 'now()' : 'NULL'}, motivo_entrega=${hacia === 'FALLIDO' ? "'SMTP_NO_DISPONIBLE'" : hacia === 'OMITIDO' ? "'SIN_CORREO'" : 'NULL'}, proximo_intento_en=${hacia === 'PENDIENTE' ? 'now()' : 'NULL'} WHERE id = $1`;
      const ok = permitidas[desde]?.includes(hacia) === true;
      const resultado = await e.db.query(sql, [id]).then(() => 'ok', (x: Error) => x.message);
      if ((resultado === 'ok') !== ok) desviaciones.push(`${desde} → ${hacia}: esperado ${ok ? 'permitida' : 'rechazada'}, resultado ${resultado}`);
    }
    expect(desviaciones).toEqual([]);
  });
  test('el reencolado devuelve intentos 0 o 7 (sonda) y nada más; las recuperaciones no disminuyen', async () => {
    const a = await insertar('FALLIDO'); const b = await insertar('FALLIDO'); const c = await insertar('FALLIDO');
    await filas("UPDATE avisos_negocio SET entrega_correo='PENDIENTE', proximo_intento_en=now(), intentos_entrega=7, recuperaciones=0 WHERE id = $1", a);
    await filas("UPDATE avisos_negocio SET entrega_correo='PENDIENTE', proximo_intento_en=now(), intentos_entrega=0, recuperaciones=1 WHERE id = $1", b);
    await rechaza("UPDATE avisos_negocio SET entrega_correo='PENDIENTE', proximo_intento_en=now(), intentos_entrega=3 WHERE id = $1", c);
    await filas('UPDATE avisos_negocio SET recuperaciones = 2 WHERE id = $1', b);
    await rechaza('UPDATE avisos_negocio SET recuperaciones = 1 WHERE id = $1', b);
  });
  test('los intentos de entrega no disminuyen dentro de un mismo estado', async () => {
    const id = await insertar('ENVIANDO');
    await rechaza("UPDATE avisos_negocio SET intentos_entrega = 0 WHERE id = $1", id);
  });
});

describe('planes de ejecución (SC-601)', () => {
  test('la lista, el contador, la cola y la recuperación usan los índices parciales con 20 000 avisos', async () => {
    const cuenta = randomUUID();
    await filas(`INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id, entrega_correo, proximo_intento_en, leido_en, motivo_entrega, intentos_entrega)
      SELECT d.cuenta, 'CIERRE_SOLICITADO', gen_random_uuid(), 'CIERRE_SOLICITADO:' || d.contratacion::text || ':' || d.cuenta::text, d.contratacion,
        CASE WHEN d.n % 4 = 0 THEN 'PENDIENTE' WHEN d.n % 4 = 1 THEN 'FALLIDO' ELSE 'NO_APLICA' END,
        CASE WHEN d.n % 4 = 0 THEN now() END, CASE WHEN d.n % 3 = 0 THEN now() END, CASE WHEN d.n % 4 = 1 THEN 'SMTP_NO_DISPONIBLE' END, CASE WHEN d.n % 4 = 1 THEN 8 ELSE 0 END
      FROM (SELECT gs AS n, gen_random_uuid() AS contratacion, CASE WHEN gs <= 1000 THEN $1::uuid ELSE gen_random_uuid() END AS cuenta FROM generate_series(1, 20000) gs) d`, cuenta);
    await filas('ANALYZE avisos_negocio');
    const plan = async (sql: string, ...p: unknown[]) => JSON.stringify(await e.db.query(`EXPLAIN (FORMAT JSON) ${sql}`, p));
    const lista = await plan('SELECT id FROM avisos_negocio WHERE cuenta_destinatario_id = $1 ORDER BY creado_en DESC, id DESC LIMIT 21', cuenta);
    const noLeidos = await plan('SELECT count(*) FROM (SELECT 1 FROM avisos_negocio WHERE cuenta_destinatario_id = $1 AND leido_en IS NULL LIMIT 1000) t', cuenta);
    const cola = await plan(`SELECT id FROM avisos_negocio WHERE entrega_correo = 'PENDIENTE' AND proximo_intento_en <= clock_timestamp() ORDER BY prioridad DESC, proximo_intento_en, id LIMIT 1`);
    const recuperables = await plan(`SELECT id FROM avisos_negocio WHERE entrega_correo = 'FALLIDO' AND motivo_entrega IN ('SMTP_NO_DISPONIBLE','ENTREGA_NO_CONFIRMADA') ORDER BY prioridad DESC, creado_en, id LIMIT 100`);
    for (const [nombre, p] of [['lista', lista], ['no leídos', noLeidos], ['cola', cola], ['recuperables', recuperables]] as const) expect([nombre, p.includes('"Seq Scan"')]).toEqual([nombre, false]);
    expect(lista).toContain('avisos_negocio_por_destinatario'); expect(noLeidos).toContain('avisos_negocio_no_leidos');
    expect(cola).toContain('avisos_negocio_entrega_pendiente'); expect(recuperables).toContain('avisos_negocio_fallidos_recuperables');
  });
});

describe('reversión (T002)', () => {
  test('con avisos con entrega registrada la reversión se niega y no cambia nada; sin ellos se revierte y se reaplica conservando los avisos', async () => {
    const otro = await montar006();
    try {
      const q = (sql: string, ...p: unknown[]) => otro.db.query(sql, p) as Promise<Record<string, unknown>[]>;
      await confirmada(comoEntorno005(otro));
      const base = 'SELECT id, cuenta_destinatario_id, tipo, solicitud_id, clave_logica, contratacion_id, creado_en FROM avisos_negocio ORDER BY id';
      const antes = JSON.stringify(await q(base));
      expect((await q("SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo = 'PENDIENTE'"))[0]!.n).toBeGreaterThan(0);
      await expect(otro.db.undoLastMigration({ transaction: 'each' })).rejects.toThrow(/avisos leídos o con entrega registrada/);
      expect(JSON.stringify(await q(base))).toEqual(antes);
      expect(Number((await q('SELECT count(*) AS n FROM migrations'))[0]!.n)).toBe(29);
      // Se imita un entorno sin entregas: los avisos quedan sin entrega registrada.
      await q('ALTER TABLE avisos_negocio DISABLE TRIGGER USER');
      await q("UPDATE avisos_negocio SET entrega_correo = 'NO_APLICA', proximo_intento_en = NULL");
      await q('ALTER TABLE avisos_negocio ENABLE TRIGGER USER');
      await otro.db.undoLastMigration({ transaction: 'each' });
      expect(await q("SELECT 1 FROM information_schema.columns WHERE table_name = 'avisos_negocio' AND column_name IN ('leido_en','entrega_correo','prioridad','recuperaciones')")).toHaveLength(0);
      expect(await q("SELECT 1 FROM pg_trigger WHERE tgname = 'avisos_negocio_proteger'")).toHaveLength(0);
      expect(JSON.stringify(await q(base))).toEqual(antes);
      expect((await otro.db.runMigrations({ transaction: 'each' })).map(m => m.name)).toEqual([expect.stringMatching(/1796000000012$/)]);
      expect(JSON.stringify(await q(base))).toEqual(antes);
      expect((await q("SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo <> 'NO_APLICA' OR leido_en IS NOT NULL"))[0]!.n).toBe(0);
    } finally { await otro.cerrar(); }
  }, 240000);
});
