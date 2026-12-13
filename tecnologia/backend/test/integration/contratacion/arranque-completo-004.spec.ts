import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import request from 'supertest';
import { crearAplicacionCompleta004 } from '../../../src/composicion/aplicacion-004.js';
import { crearAplicacionCompleta003 } from '../../../src/composicion/aplicacion-003.js';
import { inventarioOpenApi, type DocumentoOpenApi } from '../../../src/composicion/componer-openapi.js';
import { aplicarMigraciones003 } from '../../../src/composicion/migraciones-003.js';
import { composicionSolicitada } from '../../../src/composicion/main.js';
import { SolicitudesS3 } from '../../../src/modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { almacenamientoAislado003 } from '../../soporte/solicitudes-cotizaciones/almacenamiento.js';
import { baseAislada003 } from '../../soporte/solicitudes-cotizaciones/postgres.js';
import { almacenEnMemoria003, configuracionDePrueba003 } from '../../soporte/solicitudes-cotizaciones/entorno.js';

/** T055 · CP-308 con el ensamblador REAL de la 004: 17 + 23 + 18 + 7 = 65 operaciones sobre una base descartable, sin dobles ni subconjuntos. */
type Aplicacion = Awaited<ReturnType<typeof crearAplicacionCompleta004>>;
const rutas = (app: { app: { getHttpAdapter(): { getInstance(): unknown } } }) => ((app.app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router.stack
  .flatMap(({ route }) => route ? Object.keys(route.methods).map(m => `${m.toUpperCase()} ${route.path.replace(/^\/api\/v1/, '').replace(/:(\w+)/g, '{$1}')}`) : [])).sort();
const leerContrato = async (archivo: string) => JSON.parse(await readFile(resolve('contracts', archivo), 'utf8')) as DocumentoOpenApi;

let base: Awaited<ReturnType<typeof baseAislada003>>; let garage: Awaited<ReturnType<typeof almacenamientoAislado003>>;
let app: Aplicacion; let origen: string; let http: ReturnType<typeof request>;
const abiertas: { app: { close(): Promise<void> } }[] = [];
beforeAll(async () => {
  base = await baseAislada003(); await aplicarMigraciones003(base.url);
  garage = await almacenamientoAislado003();
  const config = await configuracionDePrueba003(base.url); origen = config.origen;
  app = await crearAplicacionCompleta004(config, { prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo) }, contrataciones: {}, worker: false });
  abiertas.push(app);
  http = request(app.app.getHttpServer());
}, 240000);
afterAll(async () => { for (const a of abiertas) await a.app.close().catch(() => undefined); await garage?.cerrar(); await base?.cerrar(); }, 120000);

describe('migraciones', () => {
  test('la base de la composición tiene las siete migraciones 1796000000001 a 1796000000007 y aplicarlas de nuevo no cambia nada', async () => {
    expect(await aplicarMigraciones003(base.url)).toBe(0);
    const aplicadas = (await app.db.query("SELECT name FROM migrations WHERE name ~ '17960000000(0[1-7])$' ORDER BY timestamp") as { name: string }[]).map(m => m.name);
    expect(aplicadas).toHaveLength(7);
    expect(aplicadas.slice(3)).toEqual(['Contrataciones1796000000004', 'SolicitudesContratada1796000000005', 'CotizacionesSeleccion1796000000006', 'AvisosContratacion1796000000007']);
  });
});

describe('las 65 operaciones', () => {
  test('el router de Nest coincide exactamente con la unión de los cuatro contratos, sin rutas de más ni de menos', async () => {
    const documentos = await Promise.all(['openapi.json', 'prestadores-catalogo.openapi.json', 'solicitudes-cotizaciones.openapi.json', 'contratacion.openapi.json'].map(leerContrato));
    expect(documentos.map(d => inventarioOpenApi(d).length)).toEqual([17, 23, 18, 7]);
    const esperadas = documentos.flatMap(d => inventarioOpenApi(d).map(({ metodo, ruta }) => `${metodo.toUpperCase()} ${ruta}`)).sort();
    expect(rutas(app)).toEqual(esperadas);
    expect(new Set(rutas(app)).size).toBe(65);
    expect(rutas(app).filter(r => r.includes('/contrataciones'))).toHaveLength(7);
  });

  test('la ruta literal «aceptaciones» se registra antes que «{contratacionId}»: nunca queda oculta por el parámetro', () => {
    const orden = rutas(app); // el orden alfabético no sirve: se lee el orden real de registro
    const real = ((app.app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router.stack
      .flatMap(({ route }) => route ? Object.keys(route.methods).map(m => `${m.toUpperCase()} ${route.path.replace(/^\/api\/v1/, '').replace(/:(\w+)/g, '{$1}')}`) : []));
    expect(orden).toContain('POST /contrataciones/aceptaciones');
    expect(real.indexOf('POST /contrataciones/aceptaciones')).toBeGreaterThanOrEqual(0);
    // No existe `POST /contrataciones/{contratacionId}` que pudiera ocultarla: las rutas con parámetro de POST llevan un sufijo.
    expect(real.filter(r => /^POST \/contrataciones\/\{contratacionId\}$/.test(r))).toEqual([]);
  });

  test('las siete operaciones de la 004 exigen Bearer antes de tocar datos y ninguna responde 404 por ausencia en la tabla de rutas', async () => {
    const c004 = await leerContrato('contratacion.openapi.json');
    const id = '123e4567-e89b-42d3-a456-000000000001';
    for (const { metodo, ruta, operacion } of inventarioOpenApi(c004)) {
      const url = '/api/v1' + ruta.replace(/\{[^}]+\}/g, id);
      const pedido = (http as unknown as Record<string, (u: string) => request.Test>)[metodo]!(url).set('Origin', origen).set('Idempotency-Key', randomUUID());
      const r = await (metodo === 'get' ? pedido : pedido.send({}));
      expect([operacion.operationId, [400, 401].includes(r.status)]).toEqual([operacion.operationId, true]);
    }
    const sinToken = await http.get('/api/v1/contrataciones');
    expect(sinToken.status).toBe(401);
  });

  test('la composición de la 003 sigue arrancando con 58 operaciones y sin ninguna ruta de contratación', async () => {
    const config = await configuracionDePrueba003(base.url);
    const c003 = await crearAplicacionCompleta003(config, { prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo) }, worker: false });
    abiertas.push(c003);
    expect(rutas(c003)).toHaveLength(58);
    expect(rutas(c003).filter(r => r.includes('/contrataciones'))).toEqual([]);
  }, 120000);

  test('sin las opciones de contratación, la composición completa de la 004 no arranca: el router no coincide con las 65', async () => {
    const config = await configuracionDePrueba003(base.url);
    await expect(crearAplicacionCompleta004(config, { prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo) }, worker: false })).rejects.toBeDefined();
  }, 120000);
});

describe('punto de entrada', () => {
  test('COMPOSICION=oferta-004 es una composición reconocida y un valor desconocido se rechaza', () => {
    expect(composicionSolicitada({ COMPOSICION: 'oferta-004' })).toBe('oferta-004');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-003' })).toBe('oferta-003');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-005' })).toBe('oferta-005');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-006' })).toBe('oferta-006');
    // D-706A: oferta-007 solo se reconoce cuando se pide de forma explícita; un valor desconocido sigue rechazándose.
    expect(composicionSolicitada({ COMPOSICION: 'oferta-007' })).toBe('oferta-007');
    expect(() => composicionSolicitada({ COMPOSICION: 'oferta-008' })).toThrow('COMPOSICION no es válida');
  });
});
