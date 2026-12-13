import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import request from 'supertest';
import { crearAplicacionCompleta006 } from '../../../src/composicion/aplicacion-006.js';
import { crearAplicacionCompleta007 } from '../../../src/composicion/aplicacion-007.js';
import { inventarioOpenApi, type DocumentoOpenApi } from '../../../src/composicion/componer-openapi.js';
import { configurarAsistencia007 } from '../../../src/composicion/configuracion-asistencia-007.js';
import { composicionSolicitada, iniciarOferta007 } from '../../../src/composicion/main.js';
import { baseAislada007, configuracion007, opcionesPrueba007 } from '../../soporte/asistente-ia/entorno.js';
import { catalogoFicticio007, sembrar007 } from '../../soporte/asistente-ia/fixtures.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';

/** T011 y T020 · Las composiciones 001–006 arrancan sin configuración, migración ni clave de la 007; `oferta-007` publica exactamente 76 operaciones. */
type App = { app: { close(): Promise<void>; getHttpAdapter(): { getInstance(): unknown }; getHttpServer(): unknown }; db: { query(sql: string, p?: unknown[]): Promise<unknown> } };
const rutas = (a: App) => ((a.app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router.stack
  .flatMap(({ route }) => route ? Object.keys(route.methods).map(m => `${m.toUpperCase()} ${route.path.replace(/^\/api\/v1/, '').replace(/:(\w+)/g, '{$1}')}`) : [])).sort();
const contratos = ['openapi.json', 'prestadores-catalogo.openapi.json', 'solicitudes-cotizaciones.openapi.json', 'contratacion.openapi.json', 'finalizacion.openapi.json', 'notificaciones.openapi.json', 'asistente-ia.openapi.json'];
const leer = (archivo: string) => JSON.parse(readFileSync(resolve('contracts', archivo), 'utf8')) as DocumentoOpenApi;
const esperadas = (n: number) => contratos.slice(0, n).map(leer).flatMap(d => inventarioOpenApi(d).map(({ metodo, ruta }) => `${metodo.toUpperCase()} ${ruta}`)).sort();

let base: Awaited<ReturnType<typeof baseAislada007>>; let datos: Awaited<ReturnType<typeof sembrar007>>;
const abiertas: App[] = [];
beforeAll(async () => { base = await baseAislada007(); datos = await sembrar007(base.url); }, 180000);
afterAll(async () => { for (const a of abiertas) await a.app.close().catch(() => undefined); await base?.cerrar(); }, 120000);

describe('compatibilidad 001–006', () => {
  test('la composición de la 006 arranca con 74 operaciones sin la migración, la configuración ni la clave de la 007', async () => {
    const consulta = new Client({ connectionString: base.url }); await consulta.connect();
    try { expect((await consulta.query("SELECT to_regclass('catalogo_asistencia_demostraciones') IS NULL AS ausente")).rows).toEqual([{ ausente: true }]); }
    finally { await consulta.end(); }
    const app006 = await crearAplicacionCompleta006(configuracion007(base.url), opcionesPrueba007) as unknown as App; abiertas.push(app006);
    expect(rutas(app006)).toEqual(esperadas(6));
    expect(rutas(app006)).toHaveLength(74);
    expect(rutas(app006).filter(r => r.includes('/busquedas'))).toEqual([]);
    const http = request(app006.app.getHttpServer() as Parameters<typeof request>[0]);
    expect((await http.get(`/api/v1/servicios?categoria=${catalogoFicticio007.plomeria}`)).status).toBe(200);
    // Sin cuerpo: la ruta no existe en la 006 (con cuerpo, `configurarApi` ya responde 400 a una ruta sin contrato, como antes de la 007).
    expect((await http.post('/api/v1/busquedas/interpretacion')).status).toBe(404);
    // D-706B: la petición tal como la envía el navegador (JSON válido) recibe 400 DATOS_INVALIDOS sin detalles. La 007 nunca responde así a una descripción
    // que superó la validación local (sus 400 de esquema llevan detalles), de modo que la interfaz lo trata como asistencia no ofrecida y retira el panel.
    const comoNavegador = await http.post('/api/v1/busquedas/interpretacion').set('Origin', configuracion007(base.url).origen)
      .set('Authorization', 'Bearer ficticio').set('Idempotency-Key', '00000000-0000-4000-8000-000000000706').send({ descripcion: 'Reparar una tubería' });
    expect([comoNavegador.status, comoNavegador.body.codigo, comoNavegador.body.detalles]).toEqual([400, 'DATOS_INVALIDOS', []]);
  }, 120000);

  test('D-706A: oferta-007 solo se selecciona de forma explícita; el valor por omisión y 001–006 no cambian y un valor desconocido se rechaza', () => {
    expect(composicionSolicitada({})).toBe('base');
    expect(composicionSolicitada({ COMPOSICION: '' })).toBe('base');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-006' })).toBe('oferta-006');
    expect(composicionSolicitada({ COMPOSICION: 'oferta-007' })).toBe('oferta-007');
    for (const valor of ['oferta-008', 'OFERTA-007', 'oferta-007 ', '007']) expect(() => composicionSolicitada({ COMPOSICION: valor })).toThrow('COMPOSICION no es válida');
  });
});

describe('composición optativa oferta-007', () => {
  test('el espejo del contrato es idéntico byte a byte al contrato normativo de la especificación', () => {
    expect(readFileSync('contracts/asistente-ia.openapi.json').equals(readFileSync('../../specs/007-asistente-ia/contracts/openapi.json'))).toBe(true);
    expect(inventarioOpenApi(leer('asistente-ia.openapi.json')).map(({ metodo, ruta, operacion }) => `${metodo} ${ruta} ${operacion.operationId}`).sort())
      .toEqual(['post /busquedas/confirmacion confirmarBusqueda007', 'post /busquedas/interpretacion interpretarBusqueda007']);
  });

  test('deshabilitada (valor seguro): 76 operaciones, interpretación 503 sin cuota ni tablas de la 007 y confirmación disponible', async () => {
    const app = await crearAplicacionCompleta007(configuracion007(base.url), { ...opcionesPrueba007, asistencia: configurarAsistencia007(undefined) }) as unknown as App; abiertas.push(app);
    expect(rutas(app)).toEqual(esperadas(7));
    expect(rutas(app)).toHaveLength(76);
    const http = request(app.app.getHttpServer() as Parameters<typeof request>[0]); const origen = configuracion007(base.url).origen;
    const interpretacion = await http.post('/api/v1/busquedas/interpretacion').set('Origin', origen).set('Authorization', `Bearer ${datos.tokens.cliente}`)
      .set('Idempotency-Key', '0123456789abcdef0123').send({ descripcion: 'Reparar una tubería' });
    expect([interpretacion.status, interpretacion.body.codigo]).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE']);
    // D-706B: la indisponibilidad permanente se distingue de la transitoria con el detalle del contrato, sin operaciones nuevas.
    expect(interpretacion.body.detalles).toEqual([{ motivo: 'deshabilitada' }]);
    expect(interpretacion.headers['retry-after']).toBeUndefined();
    const confirmacion = await http.post('/api/v1/busquedas/confirmacion').set('Origin', origen).set('Authorization', `Bearer ${datos.tokens.cliente}`)
      .send({ tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: catalogoFicticio007.plomeria } });
    expect(confirmacion.status).toBe(200);
    expect((await http.get(`/api/v1/servicios?categoria=${catalogoFicticio007.plomeria}`)).body).toEqual(confirmacion.body.resultados);
  }, 120000);

  test('API_DOCS=true en oferta-007: documenta las 76 operaciones con el grupo 007 sin alterar el contrato ni los grupos 001–006', async () => {
    const previo = process.env['API_DOCS']; process.env['API_DOCS'] = 'true';
    let app: App;
    try { app = await crearAplicacionCompleta007(configuracion007(base.url), { ...opcionesPrueba007, asistencia: configurarAsistencia007(undefined) }) as unknown as App; }
    finally { if (previo === undefined) delete process.env['API_DOCS']; else process.env['API_DOCS'] = previo; }
    abiertas.push(app);
    const documento = (await request(app.app.getHttpServer() as Parameters<typeof request>[0]).get('/api/v1/openapi.json')).body as DocumentoOpenApi & { info: { title: string }; tags: { name: string }[] };
    expect(inventarioOpenApi(documento)).toHaveLength(76);
    expect(documento.info.title).toBe('WasiMaki · API REST (funcionalidades 001 a 007)');
    expect(documento.tags.map(t => t.name)).toEqual(['001 · Usuarios y acceso', '002 · Prestadores y catálogo', '003 · Solicitudes y cotizaciones', '004 · Contratación',
      '005 · Finalización y conformidad', '006 · Notificaciones', '007 · Asistente de búsqueda']);
    const grupo007 = inventarioOpenApi(documento).filter(({ operacion }) => (operacion['tags'] as string[])[0] === '007 · Asistente de búsqueda').map(({ operacion }) => operacion.operationId).sort();
    expect(grupo007).toEqual(['confirmarBusqueda007', 'interpretarBusqueda007']);
    const espejo = leer('asistente-ia.openapi.json');
    for (const { metodo, ruta, operacion } of inventarioOpenApi(espejo)) {
      const publicada = (documento.paths[ruta] as Record<string, Record<string, unknown>>)[metodo]!;
      expect({ ...publicada, tags: undefined, 'x-etiquetas-originales': undefined }).toEqual({ ...operacion, tags: undefined, 'x-etiquetas-originales': undefined });
    }
  }, 120000);

  test('simulada por inyección: 76 operaciones con el mismo router; el adaptador real y la simulación sin simulador no son seleccionables', async () => {
    const interprete = interpreteSimulado({ responder: () => ({ estado: 'SIN_CLASIFICACION' }) });
    const app = await crearAplicacionCompleta007(configuracion007(base.url), { ...opcionesPrueba007, asistencia: { modo: 'simulada', demostracion: '00000000-0000-4000-8000-000000000799', interprete } }) as unknown as App;
    abiertas.push(app);
    expect(rutas(app)).toEqual(esperadas(7));
    expect(() => configurarAsistencia007('gemini')).toThrow();
    expect(() => configurarAsistencia007('simulada')).toThrow();
    await expect(iniciarOferta007({ ASISTENCIA_IA_MODO: 'gemini' })).rejects.toThrow();
    await expect(iniciarOferta007({ ASISTENCIA_IA_MODO: 'simulada' })).rejects.toThrow();
    expect(interprete.llamadas()).toBe(0);
  }, 120000);
});
