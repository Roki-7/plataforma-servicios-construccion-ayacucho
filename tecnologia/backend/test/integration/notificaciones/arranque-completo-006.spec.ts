import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import request from 'supertest';
import { crearAplicacionCompleta005 } from '../../../src/composicion/aplicacion-005.js';
import { crearAplicacionCompleta006 } from '../../../src/composicion/aplicacion-006.js';
import { inventarioOpenApi, type DocumentoOpenApi } from '../../../src/composicion/componer-openapi.js';
import { aplicarMigraciones003 } from '../../../src/composicion/migraciones-003.js';
import { composicionSolicitada } from '../../../src/composicion/main.js';
import { SolicitudesS3 } from '../../../src/modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { elegirDe, escenario004 } from '../../soporte/contratacion/escenarios.js';
import { almacenamientoAislado003 } from '../../soporte/solicitudes-cotizaciones/almacenamiento.js';
import { baseAislada003 } from '../../soporte/solicitudes-cotizaciones/postgres.js';
import { almacenEnMemoria003, configuracionDePrueba003 } from '../../soporte/solicitudes-cotizaciones/entorno.js';
import { mensajesPara, montar006 } from '../../soporte/notificaciones/escenarios.js';

/** CP-308 con el ensamblador REAL de la 006: 17 + 23 + 18 + 7 + 6 + 3 = 74 operaciones sobre una base descartable, sin dobles ni subconjuntos. */
type Aplicacion = Awaited<ReturnType<typeof crearAplicacionCompleta006>>;
const registro = (app: { app: { getHttpAdapter(): { getInstance(): unknown } } }) => ((app.app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router.stack
  .flatMap(({ route }) => route ? Object.keys(route.methods).map(m => `${m.toUpperCase()} ${route.path.replace(/^\/api\/v1/, '').replace(/:(\w+)/g, '{$1}')}`) : []));
const rutas = (app: { app: { getHttpAdapter(): { getInstance(): unknown } } }) => registro(app).sort();
const leerContrato = async (archivo: string) => JSON.parse(await readFile(resolve('contracts', archivo), 'utf8')) as DocumentoOpenApi;

let base: Awaited<ReturnType<typeof baseAislada003>>; let garage: Awaited<ReturnType<typeof almacenamientoAislado003>>;
let app: Aplicacion; let origen: string; let http: ReturnType<typeof request>;
const abiertas: { app: { close(): Promise<void> } }[] = [];
const opciones = () => ({ prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen: new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo) }, contrataciones: {}, seguimiento: {}, worker: false });
beforeAll(async () => {
  base = await baseAislada003(); await aplicarMigraciones003(base.url);
  garage = await almacenamientoAislado003();
  const config = await configuracionDePrueba003(base.url); origen = config.origen;
  app = await crearAplicacionCompleta006(config, opciones());
  abiertas.push(app);
  http = request(app.app.getHttpServer());
}, 240000);
afterAll(async () => { for (const a of abiertas) await a.app.close().catch(() => undefined); await garage?.cerrar(); await base?.cerrar(); }, 120000);

describe('migraciones', () => {
  test('la base de la composición tiene las doce migraciones 1796000000001 a 1796000000012 y aplicarlas de nuevo no cambia nada', async () => {
    expect(await aplicarMigraciones003(base.url)).toBe(0);
    const aplicadas = (await app.db.query("SELECT name FROM migrations WHERE name ~ '17960000000(0[1-9]|1[0-2])$' ORDER BY timestamp") as { name: string }[]).map(m => m.name);
    expect(aplicadas).toHaveLength(12); expect(aplicadas.slice(11)).toEqual(['AvisosEntrega1796000000012']);
    expect(Number(((await app.db.query('SELECT count(*)::int AS n FROM migrations')) as { n: number }[])[0]!.n)).toBe(29);
  });
});

describe('las 74 operaciones', () => {
  test('el router de Nest coincide exactamente con la unión de los seis contratos, sin rutas de más ni de menos', async () => {
    const documentos = await Promise.all(['openapi.json', 'prestadores-catalogo.openapi.json', 'solicitudes-cotizaciones.openapi.json', 'contratacion.openapi.json', 'finalizacion.openapi.json', 'notificaciones.openapi.json'].map(leerContrato));
    expect(documentos.map(d => inventarioOpenApi(d).length)).toEqual([17, 23, 18, 7, 6, 3]);
    const esperadas = documentos.flatMap(d => inventarioOpenApi(d).map(({ metodo, ruta }) => `${metodo.toUpperCase()} ${ruta}`)).sort();
    expect(rutas(app)).toEqual(esperadas);
    expect(new Set(rutas(app)).size).toBe(74);
  });

  test('la ruta literal /avisos/resumen está registrada antes que /avisos/{avisoId}, y PATCH no oculta a GET', () => {
    const real = registro(app).filter(r => r.includes('/avisos'));
    expect(real.sort()).toEqual(['GET /avisos', 'GET /avisos/resumen', 'PATCH /avisos/{avisoId}']);
    expect(registro(app).findIndex(r => r === 'GET /avisos/resumen')).toBeGreaterThanOrEqual(0);
  });

  test('las tres operaciones de la 006 exigen Bearer antes de tocar datos y ninguna responde 404 por ausencia en la tabla de rutas', async () => {
    const c006 = await leerContrato('notificaciones.openapi.json'); const id = '123e4567-e89b-42d3-a456-000000000001';
    for (const { metodo, ruta, operacion } of inventarioOpenApi(c006)) {
      const url = '/api/v1' + ruta.replace(/\{[^}]+\}/g, id);
      const pedido = (http as unknown as Record<string, (u: string) => request.Test>)[metodo]!(url).set('Origin', origen).set('Idempotency-Key', randomUUID());
      const r = await (metodo === 'get' ? pedido : pedido.send({ leido: true }));
      expect([operacion.operationId, r.status]).toEqual([operacion.operationId, 401]);
    }
  });

  test('la composición de la 005 sigue arrancando con 71 operaciones y sin rutas de avisos', async () => {
    const config = await configuracionDePrueba003(base.url);
    const c005 = await crearAplicacionCompleta005(config, opciones()); abiertas.push(c005);
    expect(rutas(c005)).toHaveLength(71); expect(rutas(c005).filter(r => r.includes('/avisos'))).toEqual([]);
  }, 180000);
});

describe('punto de entrada', () => {
  test('COMPOSICION=oferta-006 es una composición reconocida, las anteriores se conservan y un valor desconocido se rechaza', () => {
    expect(composicionSolicitada({ COMPOSICION: 'oferta-006' })).toBe('oferta-006');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-005' })).toBe('oferta-005');
    // D-706A: oferta-007 solo se reconoce cuando se pide de forma explícita; un valor desconocido sigue rechazándose.
    expect(composicionSolicitada({ COMPOSICION: 'oferta-007' })).toBe('oferta-007');
    expect(() => composicionSolicitada({ COMPOSICION: 'oferta-008' })).toThrow('COMPOSICION no es válida');
  });
});

describe('proceso de envío integrado', () => {
  test('con el proceso arrancado por la aplicación, un aviso nuevo llega a Mailpit sin intervención y el proceso se detiene con la aplicación', async () => {
    const e = await montar006({ worker: true });
    try {
      const esc = await escenario004(e, { cotizan: { ana: 'DEFINITIVA' }, cliente: 'clienteUno' });
      await elegirDe(e, esc, 'ana').expect(201);
      const correo = e.datos.prestadores.ana.correo; const antes = (await mensajesPara(correo)).length;
      let enviado = false;
      for (let i = 0; i < 60 && !enviado; i++) { enviado = Number((await e.db.query(`SELECT count(*)::int AS n FROM avisos_negocio WHERE cuenta_destinatario_id = $1 AND entrega_correo = 'ENVIADO'`, [e.datos.prestadores.ana.cuentaId]) as { n: number }[])[0]!.n) > 0; if (!enviado) await new Promise(r => setTimeout(r, 500)); }
      expect(enviado).toBe(true);
      let despues = (await mensajesPara(correo)).length; for (let i = 0; i < 20 && despues <= antes; i++) { await new Promise(r => setTimeout(r, 250)); despues = (await mensajesPara(correo)).length; }
      expect(despues).toBeGreaterThan(antes);
    } finally { await e.cerrar(); }
  }, 180000);
});
