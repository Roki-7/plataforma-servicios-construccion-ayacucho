import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import type { DataSource } from 'typeorm';
import { persistencia003 } from '../../../src/composicion/persistencia.js';
import { persistenciaOferta002 } from '../../../src/composicion/oferta-002.js';
import { aplicarMigraciones003, persistenciaOferta003 } from '../../../src/composicion/migraciones-003.js';
import { UnidadDeTrabajoPostgres } from '../../../src/compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { AvisosNegocioPostgres } from '../../../src/modulos/notificaciones/infraestructura/avisos-negocio.js';
import type { AvisoNegocio, AvisosNegocioApi } from '../../../src/modulos/notificaciones/api-publica.js';
import { baseAislada003 } from '../../soporte/solicitudes-cotizaciones/postgres.js';

// T014 · Atomicidad del registro con entrega: el aviso, su estado de entrega y su prioridad se confirman o se revierten junto con el hecho de negocio que los origina, para los avisos de una
// contratación (con prioridad), de una cotización y de una finalización. Una falla posterior revierte todo; una falla del correo nunca existe en esa transacción (el envío es otro proceso).
let base: Awaited<ReturnType<typeof baseAislada003>>;
let db: DataSource; let uow: UnidadDeTrabajoPostgres; let api: AvisosNegocioPostgres & AvisosNegocioApi;

const contratacion = () => randomUUID();
const casos: { nombre: string; aviso: () => AvisoNegocio; entrega: string; prioridad: number }[] = [
  { nombre: 'contratación (selección, con prioridad)', aviso: () => ({ cuentaDestinatarioId: randomUUID(), tipo: 'SELECCION_RECIBIDA', solicitudId: randomUUID(), versionTrabajo: null, contratacionId: contratacion() }), entrega: 'PENDIENTE', prioridad: 1 },
  { nombre: 'cotización (solicitud dirigida)', aviso: () => ({ cuentaDestinatarioId: randomUUID(), tipo: 'SOLICITUD_DIRIGIDA_PUBLICADA', solicitudId: randomUUID(), versionTrabajo: 1 }), entrega: 'PENDIENTE', prioridad: 0 },
  { nombre: 'finalización (cierre solicitado)', aviso: () => ({ cuentaDestinatarioId: randomUUID(), tipo: 'CIERRE_SOLICITADO', solicitudId: randomUUID(), versionTrabajo: null, contratacionId: contratacion() }), entrega: 'PENDIENTE', prioridad: 0 },
];
const filas = (solicitudId: string) => db.query('SELECT entrega_correo, prioridad, estado, leido_en, intentos_entrega FROM avisos_negocio WHERE solicitud_id = $1', [solicitudId]) as Promise<Record<string, unknown>[]>;
const total = async (tabla: string, donde: string, ...p: unknown[]) => Number(((await db.query(`SELECT count(*)::int AS n FROM ${tabla} WHERE ${donde}`, p)) as { n: number }[])[0]!.n);

beforeAll(async () => {
  base = await baseAislada003(); await aplicarMigraciones003(base.url);
  db = persistencia003(base.url, persistenciaOferta002, persistenciaOferta003); await db.initialize();
  uow = new UnidadDeTrabajoPostgres(db); api = new AvisosNegocioPostgres(uow);
  await db.query('CREATE TABLE prueba_hecho (id uuid PRIMARY KEY)');
}, 180000);
afterAll(async () => { if (db?.isInitialized) await db.destroy(); await base?.cerrar(); });

describe.each(casos)('aviso de $nombre', ({ aviso, entrega, prioridad }) => {
  test('si el caso de uso falla después de registrar el aviso, no queda ni el aviso ni el hecho de negocio', async () => {
    const a = aviso(); const hecho = randomUUID();
    await expect(uow.ejecutar(async tx => {
      await uow.runner(tx).query('INSERT INTO prueba_hecho(id) VALUES ($1)', [hecho]);
      await api.registrar([a], tx);
      throw new Error('fallo posterior del caso de uso');
    })).rejects.toBeDefined();
    expect(await filas(a.solicitudId)).toEqual([]); expect(await total('prueba_hecho', 'id = $1', hecho)).toBe(0);
  });
  test('si todo sale bien, el aviso se confirma con su entrega pendiente y su prioridad, sin lectura ni intentos', async () => {
    const a = aviso(); const hecho = randomUUID();
    await uow.ejecutar(async tx => { await uow.runner(tx).query('INSERT INTO prueba_hecho(id) VALUES ($1)', [hecho]); await api.registrar([a], tx); });
    expect(await filas(a.solicitudId)).toEqual([{ entrega_correo: entrega, prioridad, estado: 'REGISTRADO', leido_en: null, intentos_entrega: 0 }]);
    expect(await total('prueba_hecho', 'id = $1', hecho)).toBe(1);
  });
});

describe('varios avisos de un mismo hecho', () => {
  test('los avisos para ambas partes se confirman o se revierten juntos', async () => {
    const solicitudId = randomUUID(); const contratacionId = contratacion();
    const para = (cuenta: string): AvisoNegocio => ({ cuentaDestinatarioId: cuenta, tipo: 'SELECCION_RECIBIDA', solicitudId, versionTrabajo: null, contratacionId });
    await expect(uow.ejecutar(async tx => { await api.registrar([para(randomUUID()), para(randomUUID())], tx); throw new Error('fallo'); })).rejects.toBeDefined();
    expect(await total('avisos_negocio', 'solicitud_id = $1', solicitudId)).toBe(0);
    await uow.ejecutar(async tx => { await api.registrar([para(randomUUID()), para(randomUUID())], tx); });
    expect(await total('avisos_negocio', 'solicitud_id = $1', solicitudId)).toBe(2);
  });
});
