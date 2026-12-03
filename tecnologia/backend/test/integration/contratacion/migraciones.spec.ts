import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { persistencia003 } from '../../../src/composicion/persistencia.js';
import { persistenciaOferta002 } from '../../../src/composicion/oferta-002.js';
import { aplicarMigraciones003, persistenciaOferta003 } from '../../../src/composicion/migraciones-003.js';
import { condicionDe } from '../../../src/compartido/infraestructura/postgres/traduccion-errores.js';
import { baseAislada003 } from '../../soporte/solicitudes-cotizaciones/postgres.js';

// Migraciones 1796000000004 a 1796000000007 (T011 / T012–T016): restricciones, índice único parcial, disparadores y clave lógica de avisos. Base descartable.
let base: Awaited<ReturnType<typeof baseAislada003>>;
let db: DataSource;
const uuid = () => randomUUID();
const sqlstate = async (promesa: Promise<unknown>) => { try { await promesa; return undefined; } catch (e) { return condicionDe(e)?.sqlstate ?? 'otro'; } };
const pasado = () => new Date(Date.now() - 60_000).toISOString();
const futuro = (h = 24) => new Date(Date.now() + h * 3_600_000).toISOString();

async function insertar(tabla: string, v: Record<string, unknown>) {
  const c = Object.keys(v);
  await db.query(`INSERT INTO ${tabla} (${c.join(',')}) VALUES (${c.map((_, i) => `$${i + 1}`).join(',')})`, c.map(k => v[k]));
}
async function contratacion(sobre: Record<string, unknown> = {}): Promise<string> {
  const id = uuid();
  await insertar('contrataciones', { id, solicitud_id: uuid(), cotizacion_id: uuid(), cliente_cuenta_id: uuid(), prestador_id: uuid(), prestador_cuenta_id: uuid(),
    estado: 'EN_CONFIRMACION', fecha_limite: futuro(), ...sobre });
  return id;
}
async function solicitudAbierta(): Promise<string> {
  const id = uuid();
  await insertar('solicitudes', { id, cliente_cuenta_id: uuid(), tipo: 'PUBLICADA', estado: 'ABIERTA', descripcion: 'Trabajo ficticio', categoria_id: uuid(), distrito_codigo: 'ayacucho',
    fecha_desde: '2030-01-01', version_trabajo: 1, publicada_en: pasado() });
  return id;
}
async function cotizacion(sobre: Record<string, unknown> = {}): Promise<string> {
  const id = uuid();
  await insertar('cotizaciones', { id, solicitud_id: uuid(), prestador_id: uuid(), prestador_cuenta_id: uuid(), estado: 'ACTIVA', ...sobre });
  await insertar('cotizaciones_versiones', { cotizacion_id: id, numero: 1, version_trabajo_solicitud: 1, tipo: 'DEFINITIVA', alcance: 'Alcance', precio_centimos: 100000, plazo_dias: 5,
    condiciones_pago: 'Mitad al inicio', vigente_hasta: futuro(48) });
  return id;
}

beforeAll(async () => {
  base = await baseAislada003(); await aplicarMigraciones003(base.url);
  db = persistencia003(base.url, persistenciaOferta002, persistenciaOferta003); await db.initialize();
}, 180000);
afterAll(async () => { if (db?.isInitialized) await db.destroy(); await base?.cerrar(); }, 120000);

describe('migraciones de la 004', () => {
  test('quedan aplicadas en orden después de las tres de la 003', async () => {
    const nombres = (await db.query("SELECT name FROM migrations WHERE name LIKE '%17960000000%' ORDER BY timestamp") as { name: string }[]).map(m => m.name);
    expect(nombres.slice(0, 7)).toEqual(['Solicitudes1796000000001', 'Cotizaciones1796000000002', 'AvisosNegocio1796000000003', 'Contrataciones1796000000004',
      'SolicitudesContratada1796000000005', 'CotizacionesSeleccion1796000000006', 'AvisosContratacion1796000000007']);
  });

  describe('contrataciones', () => {
    test('rechaza estados, causas y plazos incoherentes y la autocontratación', async () => {
      expect(await sqlstate(contratacion({ estado: 'EN_EJECUCION' }))).toBe('23514');
      expect(await sqlstate(contratacion({ estado: 'CANCELADA' }))).toBe('23514');
      expect(await sqlstate(contratacion({ estado: 'RECHAZADA', causa: 'SELECCION_RETIRADA' }))).toBe('23514');
      expect(await sqlstate(contratacion({ estado: 'CANCELADA', causa: 'OTRA' }))).toBe('23514');
      expect(await sqlstate(contratacion({ fecha_limite: pasado() }))).toBe('23514');
      const mismo = uuid();
      expect(await sqlstate(contratacion({ cliente_cuenta_id: mismo, prestador_cuenta_id: mismo }))).toBe('23514');
      await contratacion({ estado: 'CANCELADA', causa: 'SOLICITUD_CERRADA' });
    });

    test('el índice único parcial admite una sola contratación activa por solicitud, también con terminales previas', async () => {
      const solicitud = uuid();
      await contratacion({ solicitud_id: solicitud, estado: 'RECHAZADA' });
      await contratacion({ solicitud_id: solicitud, estado: 'VENCIDA' });
      await contratacion({ solicitud_id: solicitud, estado: 'CANCELADA', causa: 'SELECCION_RETIRADA' });
      await contratacion({ solicitud_id: solicitud });
      expect(await sqlstate(contratacion({ solicitud_id: solicitud }))).toBe('23505');
      expect(await sqlstate(contratacion({ solicitud_id: solicitud, estado: 'CONFIRMADA' }))).toBe('23505');
      const nombre = await db.query("SELECT indexname FROM pg_indexes WHERE indexname = 'ux_contratacion_activa'") as unknown[];
      expect(nombre).toHaveLength(1);
    });

    test('10 inserciones simultáneas sobre la misma solicitud dejan exactamente una', async () => {
      const solicitud = uuid();
      const r = await Promise.all(Array.from({ length: 10 }, () => sqlstate(contratacion({ solicitud_id: solicitud }))));
      expect(r.filter(x => x === undefined)).toHaveLength(1);
      expect(r.filter(x => x === '23505')).toHaveLength(9);
    });

    test('solo admite transiciones desde EN_CONFIRMACION, sin cambiar la identidad ni la fecha límite, y los terminales son de solo lectura', async () => {
      const id = await contratacion();
      expect(await sqlstate(db.query("UPDATE contrataciones SET estado='EN_EJECUCION', version=version+1 WHERE id=$1", [id]))).toBe('23514');
      expect(await sqlstate(db.query("UPDATE contrataciones SET estado='CONFIRMADA' WHERE id=$1", [id]))).toBe('23514'); // la versión no crece
      expect(await sqlstate(db.query("UPDATE contrataciones SET solicitud_id=$2, estado='CONFIRMADA', version=version+1 WHERE id=$1", [id, uuid()]))).toBe('23514');
      expect(await sqlstate(db.query("UPDATE contrataciones SET fecha_limite=fecha_limite + interval '1 hour' WHERE id=$1", [id]))).toBe('23514');
      expect(await sqlstate(db.query("UPDATE contrataciones SET estado='CONFIRMADA', version=version+1, actualizada_en=clock_timestamp() WHERE id=$1", [id]))).toBeUndefined();
      expect(await sqlstate(db.query("UPDATE contrataciones SET estado='RECHAZADA', version=version+1 WHERE id=$1", [id]))).toBe('23514');
      for (const hacia of ['RECHAZADA', 'VENCIDA'] as const) {
        const otra = await contratacion();
        expect(await sqlstate(db.query('UPDATE contrataciones SET estado=$2, version=version+1 WHERE id=$1', [otra, hacia]))).toBeUndefined();
        expect(await sqlstate(db.query("UPDATE contrataciones SET estado='CONFIRMADA', version=version+1 WHERE id=$1", [otra]))).toBe('23514');
      }
      const c = await contratacion();
      expect(await sqlstate(db.query("UPDATE contrataciones SET estado='CANCELADA', causa='SOLICITUD_EDITADA', version=version+1 WHERE id=$1", [c]))).toBeUndefined();
    });

    test('DELETE está prohibido y los términos y las transiciones son inmutables', async () => {
      const id = await contratacion();
      expect(await sqlstate(db.query('DELETE FROM contrataciones WHERE id=$1', [id]))).toBe('23514');
      await insertar('contrataciones_terminos', { contratacion_id: id, cotizacion_version: 1, version_trabajo_solicitud: 1, alcance: 'Alcance', precio_centimos: 100, plazo_dias: 3,
        vigente_hasta: futuro(48), condiciones_pago: 'Al final' });
      expect(await sqlstate(db.query("UPDATE contrataciones_terminos SET alcance='Otro' WHERE contratacion_id=$1", [id]))).toBe('23514');
      expect(await sqlstate(db.query('DELETE FROM contrataciones_terminos WHERE contratacion_id=$1', [id]))).toBe('23514');
      expect(await sqlstate(insertar('contrataciones_terminos', { contratacion_id: await contratacion(), cotizacion_version: 1, version_trabajo_solicitud: 1, alcance: ' ',
        precio_centimos: 100, plazo_dias: 3, vigente_hasta: futuro(48), condiciones_pago: 'x' }))).toBe('23514');
      await insertar('contrataciones_transiciones', { contratacion_id: id, desde: null, hacia: 'EN_CONFIRMACION', actor_rol: 'CLIENTE', actor_cuenta_id: uuid() });
      expect(await sqlstate(db.query("UPDATE contrataciones_transiciones SET actor_rol='SISTEMA' WHERE contratacion_id=$1", [id]))).toBe('23514');
      expect(await sqlstate(db.query('DELETE FROM contrataciones_transiciones WHERE contratacion_id=$1', [id]))).toBe('23514');
    });

    test('las transiciones exigen forma coherente de origen, causa y actor', async () => {
      const id = await contratacion();
      expect(await sqlstate(insertar('contrataciones_transiciones', { contratacion_id: id, desde: null, hacia: 'CONFIRMADA', actor_rol: 'PRESTADOR', actor_cuenta_id: uuid() }))).toBe('23514');
      expect(await sqlstate(insertar('contrataciones_transiciones', { contratacion_id: id, desde: 'EN_CONFIRMACION', hacia: 'CANCELADA', actor_rol: 'CLIENTE', actor_cuenta_id: uuid() }))).toBe('23514');
      expect(await sqlstate(insertar('contrataciones_transiciones', { contratacion_id: id, desde: 'EN_CONFIRMACION', hacia: 'VENCIDA', actor_rol: 'SISTEMA', actor_cuenta_id: uuid() }))).toBe('23514');
      expect(await sqlstate(insertar('contrataciones_transiciones', { contratacion_id: id, desde: 'EN_CONFIRMACION', hacia: 'VENCIDA', actor_rol: 'PRESTADOR', actor_cuenta_id: null }))).toBe('23514');
      expect(await sqlstate(insertar('contrataciones_transiciones', { contratacion_id: id, desde: 'EN_CONFIRMACION', hacia: 'VENCIDA', actor_rol: 'SISTEMA', actor_cuenta_id: null }))).toBeUndefined();
      expect(await sqlstate(insertar('contrataciones_transiciones', { contratacion_id: id, desde: 'CONFIRMADA', hacia: 'VENCIDA', actor_rol: 'SISTEMA', actor_cuenta_id: null }))).toBe('23514');
    });
  });

  describe('solicitudes', () => {
    test('admite ABIERTA → CONTRATADA, la deja de solo lectura y rechaza otros orígenes', async () => {
      const id = await solicitudAbierta();
      expect(await sqlstate(db.query("UPDATE solicitudes SET estado='CONTRATADA', version=version+1 WHERE id=$1", [id]))).toBeUndefined();
      expect(await sqlstate(db.query('UPDATE solicitudes SET descripcion=$2 WHERE id=$1', [id, 'Cambio']))).toBe('23514');
      expect(await sqlstate(db.query("UPDATE solicitudes SET estado='ABIERTA', version=version+1 WHERE id=$1", [id]))).toBe('23514');
      expect(await sqlstate(db.query("UPDATE solicitudes SET archivos_cantidad=0 WHERE id=$1", [id]))).toBeUndefined();
      const borrador = uuid();
      await insertar('solicitudes', { id: borrador, cliente_cuenta_id: uuid(), tipo: 'PUBLICADA', estado: 'BORRADOR' });
      expect(await sqlstate(db.query("UPDATE solicitudes SET estado='CONTRATADA' WHERE id=$1", [borrador]))).toBe('23514');
      const cerrada = await solicitudAbierta();
      await db.query("UPDATE solicitudes SET estado='CERRADA', cerrada_en=clock_timestamp(), version=version+1 WHERE id=$1", [cerrada]);
      expect(await sqlstate(db.query("UPDATE solicitudes SET estado='CONTRATADA' WHERE id=$1", [cerrada]))).toBe('23514');
    });

    test('la bitácora admite el tipo CONTRATADA y sigue rechazando otros', async () => {
      const id = await solicitudAbierta();
      const fila = (tipo: string) => insertar('solicitudes_bitacora', { id: uuid(), solicitud_id: id, actor_cuenta_id: uuid(), tipo, version: 1, version_trabajo: 1 });
      expect(await sqlstate(fila('CONTRATADA'))).toBeUndefined();
      expect(await sqlstate(fila('OTRA'))).toBe('23514');
    });
  });

  describe('cotizaciones', () => {
    test('admite los estados nuevos, la bandera solo con ACTIVA y estados terminales de solo lectura', async () => {
      const id = await cotizacion();
      expect(await sqlstate(db.query('UPDATE cotizaciones SET seleccion_pendiente=true WHERE id=$1', [id]))).toBeUndefined();
      expect(await sqlstate(db.query("UPDATE cotizaciones SET estado='SELECCIONADA', seleccion_pendiente=true WHERE id=$1", [id]))).toBe('23514');
      expect(await sqlstate(db.query("UPDATE cotizaciones SET estado='SELECCIONADA', seleccion_pendiente=false WHERE id=$1", [id]))).toBeUndefined();
      expect(await sqlstate(db.query("UPDATE cotizaciones SET estado='NO_SELECCIONADA' WHERE id=$1", [id]))).toBe('23514');
      const otra = await cotizacion();
      expect(await sqlstate(db.query("UPDATE cotizaciones SET estado='NO_SELECCIONADA' WHERE id=$1", [otra]))).toBeUndefined();
      expect(await sqlstate(db.query("UPDATE cotizaciones SET estado='RETIRADA', retirada_en=clock_timestamp() WHERE id=$1", [otra]))).toBe('23514');
      const x = await cotizacion();
      expect(await sqlstate(db.query("UPDATE cotizaciones SET estado='OTRA' WHERE id=$1", [x]))).toBe('23514');
    });

    test('una cotización con selección pendiente no se retira ni cambia de versión, y las versiones nuevas de una bloqueada se rechazan', async () => {
      const id = await cotizacion();
      await db.query('UPDATE cotizaciones SET seleccion_pendiente=true WHERE id=$1', [id]);
      expect(await sqlstate(db.query("UPDATE cotizaciones SET estado='RETIRADA', retirada_en=clock_timestamp(), version=version+1, seleccion_pendiente=false WHERE id=$1", [id]))).toBe('23514');
      await db.query('UPDATE cotizaciones SET seleccion_pendiente=false WHERE id=$1', [id]);
      expect(await sqlstate(db.query("UPDATE cotizaciones SET estado='RETIRADA', retirada_en=clock_timestamp(), version=version+1 WHERE id=$1", [id]))).toBeUndefined();
      const b = await cotizacion();
      await db.query('UPDATE cotizaciones SET seleccion_pendiente=true WHERE id=$1', [b]);
      expect(await sqlstate(db.query('UPDATE cotizaciones SET version=version+1, version_actual=version_actual+1 WHERE id=$1', [b]))).toBe('23514');
      expect(await sqlstate(insertar('cotizaciones_versiones', { cotizacion_id: b, numero: 2, version_trabajo_solicitud: 1, tipo: 'DEFINITIVA', alcance: 'Nuevo', precio_centimos: 1,
        plazo_dias: 1, condiciones_pago: 'x', vigente_hasta: futuro(48) }))).toBe('23514');
      const libre = await cotizacion();
      expect(await sqlstate(insertar('cotizaciones_versiones', { cotizacion_id: libre, numero: 2, version_trabajo_solicitud: 1, tipo: 'DEFINITIVA', alcance: 'Nuevo', precio_centimos: 1,
        plazo_dias: 1, condiciones_pago: 'x', vigente_hasta: futuro(48) }))).toBeUndefined();
    });

    test('el índice único por prestador sigue ocupado por una cotización seleccionada o no seleccionada', async () => {
      const solicitud = uuid(); const prestador = uuid();
      const id = await cotizacion({ solicitud_id: solicitud, prestador_id: prestador });
      await db.query("UPDATE cotizaciones SET estado='NO_SELECCIONADA' WHERE id=$1", [id]);
      expect(await sqlstate(cotizacion({ solicitud_id: solicitud, prestador_id: prestador }))).toBe('23505');
    });
  });

  describe('avisos_negocio', () => {
    const aviso = (sobre: Record<string, unknown>) => insertar('avisos_negocio', { cuenta_destinatario_id: uuid(), ...sobre });
    test('los tipos de la 003 conservan su regla y su clave lógica', async () => {
      const s = uuid(); const c = uuid();
      expect(await sqlstate(aviso({ tipo: 'SOLICITUD_CAMBIADA', solicitud_id: s, version_trabajo: 2, cuenta_destinatario_id: c, clave_logica: `SOLICITUD_CAMBIADA:${s}:2:${c}` }))).toBeUndefined();
      expect(await sqlstate(aviso({ tipo: 'SOLICITUD_CERRADA', solicitud_id: s, version_trabajo: null, cuenta_destinatario_id: c, clave_logica: `SOLICITUD_CERRADA:${s}:cierre:${c}` }))).toBeUndefined();
      expect(await sqlstate(aviso({ tipo: 'SOLICITUD_CAMBIADA', solicitud_id: s, version_trabajo: null, cuenta_destinatario_id: c, clave_logica: `SOLICITUD_CAMBIADA:${s}:cierre:${c}` }))).toBe('23514');
      expect(await sqlstate(aviso({ tipo: 'SOLICITUD_CAMBIADA', solicitud_id: s, version_trabajo: 3, cuenta_destinatario_id: c, clave_logica: 'otra' }))).toBe('23514');
      expect(await sqlstate(aviso({ tipo: 'SOLICITUD_CAMBIADA', solicitud_id: s, version_trabajo: 2, cuenta_destinatario_id: c, clave_logica: `SOLICITUD_CAMBIADA:${s}:2:${c}` }))).toBe('23505');
      expect(await sqlstate(aviso({ tipo: 'SOLICITUD_CAMBIADA', solicitud_id: s, version_trabajo: 4, contratacion_id: uuid(), cuenta_destinatario_id: c, clave_logica: `SOLICITUD_CAMBIADA:${s}:4:${c}` }))).toBe('23514');
    });

    test.each(['SELECCION_RECIBIDA', 'CONTRATACION_CONFIRMADA', 'SELECCION_RECHAZADA', 'SELECCION_VENCIDA', 'SELECCION_RETIRADA', 'COTIZACION_NO_SELECCIONADA'])(
      'el tipo %s exige contratación, versión nula y la clave tipo:contratacionId:cuentaId', async tipo => {
        const s = uuid(); const k = uuid(); const c = uuid();
        const clave = `${tipo}:${k}:${c}`;
        expect(await sqlstate(aviso({ tipo, solicitud_id: s, contratacion_id: k, cuenta_destinatario_id: c, clave_logica: clave }))).toBeUndefined();
        expect(await sqlstate(aviso({ tipo, solicitud_id: s, contratacion_id: k, cuenta_destinatario_id: c, clave_logica: clave }))).toBe('23505');
        expect(await sqlstate(aviso({ tipo, solicitud_id: s, contratacion_id: null, cuenta_destinatario_id: uuid(), clave_logica: 'x' }))).toBe('23514');
        expect(await sqlstate(aviso({ tipo, solicitud_id: s, contratacion_id: k, version_trabajo: 1, cuenta_destinatario_id: uuid(), clave_logica: `${tipo}:${k}:x` }))).toBe('23514');
        const otra = uuid();
        expect(await sqlstate(aviso({ tipo, solicitud_id: s, contratacion_id: k, cuenta_destinatario_id: otra, clave_logica: `${tipo}:${k}:${c}` }))).toBe('23514');
      });

    test('rechaza tipos desconocidos', async () => {
      const k = uuid(); const c = uuid();
      expect(await sqlstate(aviso({ tipo: 'OTRO', solicitud_id: uuid(), contratacion_id: k, cuenta_destinatario_id: c, clave_logica: `OTRO:${k}:${c}` }))).toBe('23514');
    });
  });

  test('son reversibles: deshacer la de la 006, las cuatro de la 005 y las cuatro de la 004 restaura el esquema anterior y volver a aplicarlas lo repone', async () => {
    const antes = await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public'") as { n: number }[];
    // Se vacían las tablas con datos de estas pruebas (la base es descartable) para que las restricciones anteriores puedan restablecerse.
    await db.query('ALTER TABLE contrataciones DISABLE TRIGGER USER');
    await db.query('ALTER TABLE contrataciones_terminos DISABLE TRIGGER USER');
    await db.query('ALTER TABLE contrataciones_transiciones DISABLE TRIGGER USER');
    await db.query('TRUNCATE contrataciones_transiciones, contrataciones_terminos, contrataciones');
    await db.query('ALTER TABLE contrataciones ENABLE TRIGGER USER');
    await db.query('ALTER TABLE contrataciones_terminos ENABLE TRIGGER USER');
    await db.query('ALTER TABLE contrataciones_transiciones ENABLE TRIGGER USER');
    // La 006 protege los avisos (no se borran y su entrega no se revierte): la base es descartable, así que se deshabilitan sus disparadores y se normalizan.
    await db.query('ALTER TABLE avisos_negocio DISABLE TRIGGER USER');
    await db.query("DELETE FROM avisos_negocio WHERE contratacion_id IS NOT NULL");
    await db.query("UPDATE avisos_negocio SET leido_en = NULL, entrega_correo = 'NO_APLICA', prioridad = 0, intentos_entrega = 0, proximo_intento_en = NULL, lease_hasta = NULL, enviado_en = NULL, recuperaciones = 0, motivo_entrega = NULL");
    await db.query('ALTER TABLE avisos_negocio ENABLE TRIGGER USER');
    await db.query('ALTER TABLE solicitudes DISABLE TRIGGER USER');
    await db.query("UPDATE solicitudes SET estado='ABIERTA' WHERE estado='CONTRATADA'");
    await db.query('ALTER TABLE solicitudes ENABLE TRIGGER USER');
    await db.query('ALTER TABLE solicitudes_bitacora DISABLE TRIGGER USER');
    await db.query("DELETE FROM solicitudes_bitacora WHERE tipo = 'CONTRATADA'");
    await db.query('ALTER TABLE solicitudes_bitacora ENABLE TRIGGER USER');
    await db.query('ALTER TABLE cotizaciones DISABLE TRIGGER USER');
    await db.query("UPDATE cotizaciones SET estado='ACTIVA' WHERE estado IN ('SELECCIONADA','NO_SELECCIONADA')");
    await db.query('ALTER TABLE cotizaciones ENABLE TRIGGER USER');
    for (let i = 0; i < 9; i += 1) await db.undoLastMigration({ transaction: 'each' });
    const sin = (await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'") as { table_name: string }[]).map(t => t.table_name);
    expect(sin).not.toContain('contrataciones');
    expect(sin).toContain('cotizaciones');
    expect(await db.query("SELECT 1 FROM information_schema.columns WHERE table_name='cotizaciones' AND column_name='seleccion_pendiente'")).toHaveLength(0);
    expect((await db.runMigrations({ transaction: 'each' })).length).toBe(9);
    const despues = await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public'") as { n: number }[];
    expect(despues[0]!.n).toBe(antes[0]!.n);
  }, 120000);
});
