import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import request from 'supertest';
import { crearAplicacionCompleta003 } from '../../../src/composicion/aplicacion-003.js';
import { crearAplicacionCompleta004 } from '../../../src/composicion/aplicacion-004.js';
import { crearAplicacionCompleta005 } from '../../../src/composicion/aplicacion-005.js';
import { inventarioOpenApi, type DocumentoOpenApi } from '../../../src/composicion/componer-openapi.js';
import { aplicarMigraciones003 } from '../../../src/composicion/migraciones-003.js';
import { composicionSolicitada } from '../../../src/composicion/main.js';
import { SolicitudesS3 } from '../../../src/modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { almacenamientoAislado003 } from '../../soporte/solicitudes-cotizaciones/almacenamiento.js';
import { baseAislada003 } from '../../soporte/solicitudes-cotizaciones/postgres.js';
import { almacenEnMemoria003, configuracionDePrueba003 } from '../../soporte/solicitudes-cotizaciones/entorno.js';

/** CP-308 con el ensamblador REAL de la 005: 17 + 23 + 18 + 7 + 6 = 71 operaciones sobre una base descartable, sin dobles ni subconjuntos. */
type Aplicacion = Awaited<ReturnType<typeof crearAplicacionCompleta005>>;
const registro = (app: { app: { getHttpAdapter(): { getInstance(): unknown } } }) => ((app.app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router.stack
  .flatMap(({ route }) => route ? Object.keys(route.methods).map(m => `${m.toUpperCase()} ${route.path.replace(/^\/api\/v1/, '').replace(/:(\w+)/g, '{$1}')}`) : []));
const rutas = (app: { app: { getHttpAdapter(): { getInstance(): unknown } } }) => registro(app).sort();
const leerContrato = async (archivo: string) => JSON.parse(await readFile(resolve('contracts', archivo), 'utf8')) as DocumentoOpenApi;

let base: Awaited<ReturnType<typeof baseAislada003>>; let garage: Awaited<ReturnType<typeof almacenamientoAislado003>>;
let app: Aplicacion; let origen: string; let http: ReturnType<typeof request>;
const abiertas: { app: { close(): Promise<void> } }[] = [];
const opciones = () => ({ prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo) }, contrataciones: {}, worker: false });
beforeAll(async () => {
  base = await baseAislada003(); await aplicarMigraciones003(base.url);
  garage = await almacenamientoAislado003();
  const config = await configuracionDePrueba003(base.url); origen = config.origen;
  app = await crearAplicacionCompleta005(config, { ...opciones(), seguimiento: {} });
  abiertas.push(app);
  http = request(app.app.getHttpServer());
}, 240000);
afterAll(async () => { for (const a of abiertas) await a.app.close().catch(() => undefined); await garage?.cerrar(); await base?.cerrar(); }, 120000);

describe('migraciones', () => {
  test('la base de la composición tiene las once migraciones 1796000000001 a 1796000000011 y aplicarlas de nuevo no cambia nada', async () => {
    expect(await aplicarMigraciones003(base.url)).toBe(0);
    const aplicadas = (await app.db.query("SELECT name FROM migrations WHERE name ~ '17960000000(0[1-9]|1[01])$' ORDER BY timestamp") as { name: string }[]).map(m => m.name);
    expect(aplicadas).toHaveLength(11);
    expect(aplicadas.slice(7)).toEqual(['ContratacionesCierre1796000000008', 'SolicitudesCompletada1796000000009', 'AvisosSeguimiento1796000000010', 'Seguimiento1796000000011']);
  });
});

describe('las 71 operaciones', () => {
  test('el router de Nest coincide exactamente con la unión de los cinco contratos, sin rutas de más ni de menos', async () => {
    const documentos = await Promise.all(['openapi.json', 'prestadores-catalogo.openapi.json', 'solicitudes-cotizaciones.openapi.json', 'contratacion.openapi.json', 'finalizacion.openapi.json'].map(leerContrato));
    expect(documentos.map(d => inventarioOpenApi(d).length)).toEqual([17, 23, 18, 7, 6]);
    const esperadas = documentos.flatMap(d => inventarioOpenApi(d).map(({ metodo, ruta }) => `${metodo.toUpperCase()} ${ruta}`)).sort();
    expect(rutas(app)).toEqual(esperadas);
    expect(new Set(rutas(app)).size).toBe(71);
  });

  test('las rutas de Seguimiento no ocultan ni son ocultadas por las de Contrataciones: la literal «aceptaciones» sigue registrada antes que cualquier ruta con parámetro de POST', () => {
    const real = registro(app);
    expect(real).toContain('POST /contrataciones/aceptaciones');
    expect(real.filter(r => /^POST \/contrataciones\/\{contratacionId\}$/.test(r))).toEqual([]);
    expect(real.filter(r => /\/contrataciones\/\{contratacionId\}\/(cierre|conformidad|observaciones)/.test(r)).sort()).toEqual([
      'GET /contrataciones/{contratacionId}/observaciones', 'POST /contrataciones/{contratacionId}/cierre', 'POST /contrataciones/{contratacionId}/conformidad',
      'POST /contrataciones/{contratacionId}/observaciones', 'POST /contrataciones/{contratacionId}/observaciones/{observacionId}/resolucion', 'POST /contrataciones/{contratacionId}/observaciones/{observacionId}/respuesta',
    ].sort());
  });

  test('las seis operaciones de la 005 exigen Bearer antes de tocar datos y ninguna responde 404 por ausencia en la tabla de rutas', async () => {
    const c005 = await leerContrato('finalizacion.openapi.json');
    const id = '123e4567-e89b-42d3-a456-000000000001';
    for (const { metodo, ruta, operacion } of inventarioOpenApi(c005)) {
      const url = '/api/v1' + ruta.replace(/\{[^}]+\}/g, id);
      const pedido = (http as unknown as Record<string, (u: string) => request.Test>)[metodo]!(url).set('Origin', origen).set('Idempotency-Key', randomUUID());
      const r = await (metodo === 'get' ? pedido : pedido.send({}));
      expect([operacion.operationId, [400, 401].includes(r.status)]).toEqual([operacion.operationId, true]);
    }
  });

  test('las composiciones anteriores siguen arrancando con su inventario: la 003 con 58 y la 004 con 65, sin rutas de la 005', async () => {
    const config = await configuracionDePrueba003(base.url);
    const c003 = await crearAplicacionCompleta003(config, { prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo) }, worker: false });
    abiertas.push(c003);
    expect(rutas(c003)).toHaveLength(58);
    const c004 = await crearAplicacionCompleta004(config, opciones());
    abiertas.push(c004);
    expect(rutas(c004)).toHaveLength(65);
    expect(rutas(c004).filter(r => /\/contrataciones\/\{contratacionId\}\/(cierre|conformidad|observaciones)/.test(r))).toEqual([]);
  }, 180000);

  test('sin las opciones de seguimiento y contratación, la composición completa de la 005 no arranca', async () => {
    const config = await configuracionDePrueba003(base.url);
    await expect(crearAplicacionCompleta005(config, { prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo) }, worker: false })).rejects.toBeDefined();
  }, 120000);
});

describe('punto de entrada', () => {
  test('COMPOSICION=oferta-005 es una composición reconocida, las anteriores se conservan y un valor desconocido se rechaza', () => {
    expect(composicionSolicitada({ COMPOSICION: 'oferta-005' })).toBe('oferta-005');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-004' })).toBe('oferta-004');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-003' })).toBe('oferta-003');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-006' })).toBe('oferta-006');
    // D-706A: oferta-007 solo se reconoce cuando se pide de forma explícita; un valor desconocido sigue rechazándose.
    expect(composicionSolicitada({ COMPOSICION: 'oferta-007' })).toBe('oferta-007');
    expect(() => composicionSolicitada({ COMPOSICION: 'oferta-008' })).toThrow('COMPOSICION no es válida');
  });
});
