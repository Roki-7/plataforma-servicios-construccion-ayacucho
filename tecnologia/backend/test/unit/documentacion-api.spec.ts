import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import express from 'express';
import request from 'supertest';
import { describe, expect, test } from '@jest/globals';
import { componerExtensiones, inventarioOpenApi, type DocumentoOpenApi } from '../../src/composicion/componer-openapi.js';
import { documentacionHabilitada, documentoDeLaApi, funcionalidadesDocumentadas, montarDocumentacionApi, prepararDocumentoSwagger, RUTA_DOCUMENTACION, RUTA_OPENAPI } from '../../src/composicion/documentacion-api.js';

// Documentación interactiva de la API: el documento que muestra Swagger UI es el contrato real de las 74 operaciones de 001 a 006, agrupado por funcionalidad,
// y la interfaz solo existe cuando se pide expresamente (nunca en producción).
const carpeta = resolve(process.cwd(), 'contracts');
const leer = (archivo: string): DocumentoOpenApi => JSON.parse(readFileSync(resolve(carpeta, archivo), 'utf8'));
const extensiones = [
  ['002', 'prestadores-catalogo.openapi.json', 23], ['003', 'solicitudes-cotizaciones.openapi.json', 18], ['004', 'contratacion.openapi.json', 7],
  ['005', 'finalizacion.openapi.json', 6], ['006', 'notificaciones.openapi.json', 3],
] as const;

function documentoCompleto() {
  const base = leer('openapi.json');
  const funcionalidades = new Map<string, string>(inventarioOpenApi(base).map(({ operacion }) => [operacion.operationId, '001'] as const));
  const documentos = extensiones.map(([id, archivo]) => {
    const documento = leer(archivo);
    for (const { operacion } of inventarioOpenApi(documento)) funcionalidades.set(operacion.operationId, id);
    return documento;
  });
  const contrato = componerExtensiones(base, documentos);
  return { contrato, funcionalidades, documento: prepararDocumentoSwagger(contrato, funcionalidades) };
}

describe('Documento OpenAPI unificado para Swagger UI', () => {
  const { contrato, funcionalidades, documento } = documentoCompleto();
  const operaciones = inventarioOpenApi(documento);

  test('contiene las 74 operaciones del contrato, sin duplicar método y ruta ni operationId', () => {
    expect(operaciones).toHaveLength(74);
    expect(new Set(operaciones.map(({ metodo, ruta }) => `${metodo} ${ruta}`)).size).toBe(74);
    expect(new Set(operaciones.map(({ operacion }) => operacion.operationId)).size).toBe(74);
    expect(operaciones.map(({ metodo, ruta, operacion }) => [metodo, ruta, operacion.operationId]).sort()).toEqual(inventarioOpenApi(contrato).map(({ metodo, ruta, operacion }) => [metodo, ruta, operacion.operationId]).sort());
  });

  test('cada funcionalidad aparece con su número exacto de operaciones y una sola etiqueta por operación', () => {
    const cuentas = new Map<string, number>();
    for (const { operacion } of operaciones) {
      const etiquetas = operacion['tags'] as string[];
      expect(etiquetas).toHaveLength(1);
      cuentas.set(etiquetas[0]!, (cuentas.get(etiquetas[0]!) ?? 0) + 1);
    }
    expect(Object.fromEntries(cuentas)).toEqual({
      '001 · Usuarios y acceso': 17, '002 · Prestadores y catálogo': 23, '003 · Solicitudes y cotizaciones': 18,
      '004 · Contratación': 7, '005 · Finalización y conformidad': 6, '006 · Notificaciones': 3,
    });
    // La composición 006 no incluye la 007: sus grupos son exactamente los seis de 001 a 006.
    expect((documento.tags ?? []).map(t => t.name)).toEqual(funcionalidadesDocumentadas.filter(f => f.id !== '007').map(f => `${f.id} · ${f.nombre}`));
  });

  test('no cambia el contrato: mismos esquemas, seguridad y respuestas; la etiqueta original queda registrada', () => {
    expect(documento.components).toEqual(contrato.components);
    for (const { metodo, ruta, operacion } of operaciones) {
      const original = (contrato.paths[ruta] as Record<string, Record<string, unknown>>)[metodo]!;
      const sinEtiquetas = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([clave]) => clave !== 'tags' && clave !== 'x-etiquetas-originales'));
      expect(sinEtiquetas(operacion)).toEqual(sinEtiquetas(original));
      expect(operacion['x-etiquetas-originales']).toEqual(original['tags']);
    }
  });

  test('todas las referencias $ref se resuelven y toda operación declara su seguridad y al menos una respuesta de éxito y una de error', () => {
    let referencias = 0;
    const recorrer = (valor: unknown): void => {
      if (!valor || typeof valor !== 'object') return;
      for (const [clave, dato] of Object.entries(valor)) {
        if (clave !== '$ref') { recorrer(dato); continue; }
        referencias += 1;
        let destino: unknown = documento;
        for (const parte of String(dato).slice(2).split('/')) destino = (destino as Record<string, unknown> | undefined)?.[parte.replaceAll('~1', '/').replaceAll('~0', '~')];
        expect(destino).toBeDefined();
      }
    };
    recorrer(documento);
    expect(referencias).toBeGreaterThan(0);
    const esquemas = Object.keys((documento['components'] as { securitySchemes: Record<string, unknown> }).securitySchemes);
    for (const { operacion } of operaciones) {
      const seguridad = (operacion['security'] ?? documento['security']) as Record<string, unknown>[] | undefined;
      expect(seguridad).toBeDefined();
      for (const requisito of seguridad ?? []) for (const nombre of Object.keys(requisito)) expect(esquemas).toContain(nombre);
      const codigos = Object.keys(operacion['responses'] as object);
      expect(codigos.some(c => c.startsWith('2'))).toBe(true);
      expect(codigos.some(c => c.startsWith('4'))).toBe(true);
    }
  });

  test('las operaciones públicas son las del contrato (sin candado) y las protegidas exigen bearerAuth', () => {
    const publicas = operaciones.filter(({ operacion }) => (operacion['security'] as unknown[]).length === 0).map(({ metodo, ruta }) => `${metodo.toUpperCase()} ${ruta}`).sort();
    expect(publicas).toContain('GET /salud');
    expect(publicas).toContain('GET /categorias');
    const aviso = operaciones.find(({ ruta, metodo }) => ruta === '/avisos' && metodo === 'get')!;
    expect(aviso.operacion['security']).toEqual([{ bearerAuth: [] }]);
  });

  test('una operación sin funcionalidad conocida impide publicar el documento', () => {
    const sinClasificar = new Map([...funcionalidades].filter(([id]) => id !== operaciones[0]!.operacion.operationId));
    expect(() => prepararDocumentoSwagger(contrato, sinClasificar)).toThrow(/sin funcionalidad|no tiene funcionalidad/i);
  });

  test('sin extensiones, la composición base se documenta completa como funcionalidad 001', async () => {
    const base = await documentoDeLaApi(resolve(carpeta, 'openapi.json'));
    expect(inventarioOpenApi(base)).toHaveLength(17);
    expect((base.tags ?? []).map(t => t.name)).toEqual(['001 · Usuarios y acceso']);
  });
});

describe('Activación de la documentación', () => {
  test('está apagada por omisión y solo se enciende con API_DOCS=true', () => {
    expect(documentacionHabilitada({})).toBe(false);
    expect(documentacionHabilitada({ NODE_ENV: 'validation' })).toBe(false);
    expect(documentacionHabilitada({ API_DOCS: 'false' })).toBe(false);
    expect(documentacionHabilitada({ API_DOCS: '1' })).toBe(false);
    expect(documentacionHabilitada({ API_DOCS: 'true', NODE_ENV: 'validation' })).toBe(true);
  });

  test('en producción pedirla es un error de configuración, no una opción', () => {
    expect(() => documentacionHabilitada({ API_DOCS: 'true', NODE_ENV: 'production' })).toThrow(/producción/);
    expect(documentacionHabilitada({ NODE_ENV: 'production' })).toBe(false);
  });
});

describe('Rutas de Swagger UI', () => {
  async function servidor() {
    const app = express();
    await montarDocumentacionApi({ use: (...args: Parameters<typeof app.use>) => app.use(...args) } as never, documentoCompleto().documento);
    return app;
  }

  test('sirve la página, el JSON y los recursos con CSP estricta, sin caché y sin scripts en línea', async () => {
    const app = await servidor();
    const pagina = await request(app).get(RUTA_DOCUMENTACION).expect(200);
    expect(pagina.headers['content-type']).toMatch(/text\/html/);
    expect(pagina.headers['content-security-policy']).toContain("script-src 'self'");
    expect(pagina.headers['content-security-policy']).toContain("default-src 'none'");
    expect(pagina.headers['cache-control']).toBe('no-store');
    expect(pagina.text).not.toMatch(/<script>[^<]/);
    await request(app).get(`${RUTA_DOCUMENTACION}/`).expect(200);
    const json = await request(app).get(RUTA_OPENAPI).expect(200);
    expect(json.headers['content-type']).toMatch(/application\/json/);
    expect(Object.keys(json.body.paths).length).toBeGreaterThan(50);
    expect((await request(app).get(`${RUTA_DOCUMENTACION}/swagger-ui.css`).expect(200)).headers['content-type']).toMatch(/text\/css/);
    expect((await request(app).get(`${RUTA_DOCUMENTACION}/iniciar.js`).expect(200)).text).toContain(RUTA_OPENAPI);
    await request(app).get(`${RUTA_DOCUMENTACION}/swagger-ui-bundle.js`).expect(200);
  });

  test('no intercepta otras rutas ni otros métodos, y no sirve archivos que no sean los previstos', async () => {
    const app = await servidor();
    await request(app).get(`${RUTA_DOCUMENTACION}/package.json`).expect(404);
    await request(app).get(`${RUTA_DOCUMENTACION}/..%2f..%2fpackage.json`).expect(404);
    await request(app).post(RUTA_DOCUMENTACION).expect(404);
    await request(app).delete(RUTA_OPENAPI).expect(404);
    await request(app).get('/api/v1/salud').expect(404);
  });
});
