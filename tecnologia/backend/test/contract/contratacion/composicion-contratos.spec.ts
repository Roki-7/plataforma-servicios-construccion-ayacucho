import { describe, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { componerExtensiones, inventarioOpenApi, type DocumentoOpenApi } from '../../../src/composicion/componer-openapi.js';

// T009 · composición de los cuatro contratos (17 + 23 + 18 + 7 = 65). Verifica documentos con el ensamblador real; el arranque real lo cubre arranque-completo-004.
const leer = (ruta: string) => readFileSync(ruta);
const baseBytes = leer('contracts/openapi.json');
const ofertaBytes = leer('contracts/prestadores-catalogo.openapi.json');
const solicitudesBytes = leer('contracts/solicitudes-cotizaciones.openapi.json');
const contratacionBytes = leer('contracts/contratacion.openapi.json');
const fuenteBytes = leer('../../specs/004-contratacion/contracts/openapi.json');
const doc = (b: Buffer): DocumentoOpenApi => JSON.parse(b.toString());
const base = doc(baseBytes); const oferta = doc(ofertaBytes); const solicitudes = doc(solicitudesBytes); const contratacion = doc(contratacionBytes);
const compuesto = () => componerExtensiones(base, [oferta, solicitudes, contratacion]);
const OPERACIONES_004 = ['elegirCotizacion004', 'confirmarContratacion004', 'rechazarSeleccion004', 'retirarSeleccion004', 'listarContrataciones004', 'obtenerContratacion004', 'historialContratacion004'];

describe('espejo ejecutable de la 004', () => {
  test('es idéntico, byte a byte, al contrato fuente de la especificación', () => {
    expect(contratacionBytes.equals(fuenteBytes)).toBe(true);
  });
  test('las copias de 001, 002 y 003 siguen idénticas a sus fuentes normativas', () => {
    expect(baseBytes.equals(leer('../../specs/001-usuarios-y-acceso/contracts/openapi.json'))).toBe(true);
    expect(ofertaBytes.equals(leer('../../specs/002-prestadores-y-catalogo/contracts/openapi.json'))).toBe(true);
    expect(solicitudesBytes.equals(leer('../../specs/003-solicitudes-y-cotizaciones/contracts/openapi.json'))).toBe(true);
  });
});

describe('inventario de la 004', () => {
  test('siete operaciones, con los nombres aprobados y todas terminadas en 004', () => {
    const inventario = inventarioOpenApi(contratacion);
    expect(inventario).toHaveLength(7);
    expect(inventario.map(({ operacion }) => operacion.operationId).sort()).toEqual([...OPERACIONES_004].sort());
    for (const { operacion } of inventario) expect(operacion.operationId).toMatch(/004$/);
  });
  test('todas exigen Bearer y las mutaciones exigen Origin e Idempotency-Key; las lecturas no', () => {
    for (const { metodo, operacion } of inventarioOpenApi(contratacion)) {
      expect(JSON.stringify(operacion['security'])).toContain('bearerAuth');
      const refs = JSON.stringify(operacion['parameters'] ?? []);
      if (metodo === 'get') { expect(refs).not.toContain('#/components/parameters/IdempotencyKey'); }
      else { expect(refs).toContain('#/components/parameters/Origin'); expect(refs).toContain('#/components/parameters/IdempotencyKey'); }
    }
  });
  test('cada respuesta de cada operación declara Cache-Control: no-store', () => {
    for (const { operacion } of inventarioOpenApi(contratacion)) {
      const todas = (contratacion.components as unknown as { responses?: Record<string, { headers?: Record<string, { $ref?: string }> }> }).responses ?? {};
      const respuestas = operacion['responses'] as Record<string, { $ref?: string; headers?: Record<string, { $ref?: string }> }>;
      const cabeceras = (contratacion.components as unknown as { headers: Record<string, { schema: { const: string } }> }).headers;
      for (const [codigo, respuesta] of Object.entries(respuestas)) {
        const resuelta = respuesta.$ref ? todas[respuesta.$ref.split('/').pop()!]! : respuesta;
        const ref = resuelta.headers?.['Cache-Control']?.$ref?.split('/').pop();
        expect([codigo, ref ? cabeceras[ref]?.schema.const : undefined]).toEqual([codigo, 'no-store']);
      }
    }
  });
  test('ninguna operación declara datos de contacto en sus respuestas ni acepta cuentas en sus cuerpos', () => {
    const texto = JSON.stringify(contratacion.components);
    expect(texto).not.toMatch(/"(correo|telefono|email|cuentaId|clienteCuentaId|prestadorCuentaId)"/i);
  });
  test('los cuerpos de entrada y las respuestas cierran sus propiedades (additionalProperties: false)', () => {
    const esquemas = contratacion.components!['schemas'] as Record<string, { type?: string; additionalProperties?: boolean }>;
    for (const nombre of ['C004Eleccion', 'C004Respuesta', 'C004Contratacion', 'C004ContratacionDetalle', 'C004Terminos', 'C004Transicion', 'C004PaginaContrataciones', 'C004PaginaTransiciones'])
      expect([nombre, esquemas[nombre]?.additionalProperties]).toEqual([nombre, false]);
  });
});

describe('composición de los cuatro documentos', () => {
  test('une 65 operaciones sin colisión de ruta ni ambigüedad y con operationId únicos', () => {
    const inventario = inventarioOpenApi(compuesto());
    expect(inventario).toHaveLength(65);
    expect(new Set(inventario.map(({ operacion }) => operacion.operationId)).size).toBe(65);
    expect(new Set(inventario.map(({ metodo, ruta }) => `${metodo} ${ruta}`)).size).toBe(65);
  });
  test('conserva cada ruta tal como la definió su documento y no modifica las fuentes', () => {
    const todo = compuesto();
    for (const [ruta, item] of [...Object.entries(base.paths), ...Object.entries(oferta.paths), ...Object.entries(solicitudes.paths), ...Object.entries(contratacion.paths)]) expect(todo.paths[ruta]).toEqual(item);
    expect(base).toEqual(doc(baseBytes)); expect(contratacion).toEqual(doc(contratacionBytes)); expect(solicitudes).toEqual(doc(solicitudesBytes));
  });
  test('es determinista y no depende del orden en que se compongan las extensiones', () => {
    expect(JSON.stringify(compuesto())).toBe(JSON.stringify(compuesto()));
    const claves = (d: DocumentoOpenApi) => inventarioOpenApi(d).map(({ metodo, ruta, operacion }) => `${metodo} ${ruta} ${operacion.operationId}`).sort();
    expect(claves(componerExtensiones(base, [contratacion, solicitudes, oferta]))).toEqual(claves(compuesto()));
  });
  test('la composición de la 003 sigue siendo de 58 operaciones: la 004 no cambia el inventario anterior', () => {
    expect(inventarioOpenApi(componerExtensiones(base, [oferta, solicitudes]))).toHaveLength(58);
    expect(inventarioOpenApi(solicitudes)).toHaveLength(18);
  });
  test('ninguna operación de la 004 repite método y ruta de las anteriores', () => {
    const ocupadas = new Set([...inventarioOpenApi(base), ...inventarioOpenApi(oferta), ...inventarioOpenApi(solicitudes)].map(({ metodo, ruta }) => `${metodo} ${ruta}`));
    for (const { metodo, ruta } of inventarioOpenApi(contratacion)) expect(ocupadas.has(`${metodo} ${ruta}`)).toBe(false);
  });
  test('los componentes compartidos IdempotencyKey, Origin y bearerAuth son idénticos en los cuatro documentos', () => {
    for (const nombre of ['IdempotencyKey', 'Origin']) expect(contratacion.components!['parameters']![nombre]).toEqual(base.components!['parameters']![nombre]);
    expect(contratacion.components!['securitySchemes']!['bearerAuth']).toEqual(base.components!['securitySchemes']!['bearerAuth']);
  });
  test('no se solapan los nombres de componentes de la 004 con los de la 001, 002 y 003 (prefijo C004)', () => {
    const propios = Object.keys(contratacion.components!['schemas']!);
    expect(propios.every(n => n.startsWith('C004'))).toBe(true);
    const anteriores = new Set([...Object.keys(base.components!['schemas']!), ...Object.keys(oferta.components!['schemas']!), ...Object.keys(solicitudes.components!['schemas']!)]);
    expect(propios.filter(n => anteriores.has(n))).toEqual([]);
  });
});
