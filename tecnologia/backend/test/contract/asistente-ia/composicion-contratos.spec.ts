import { describe, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { componerExtensiones, inventarioOpenApi, type DocumentoOpenApi } from '../../../src/composicion/componer-openapi.js';

/**
 * T039 · Composición de los siete contratos (17 + 23 + 18 + 7 + 6 + 3 + 2 = 76) y contrato de la 007. Usa el ensamblador real. La correspondencia entre router
 * y OpenAPI en el arranque la cubre `arranque-composicion.spec.ts` (T020).
 */
const leer = (ruta: string) => readFileSync(ruta);
const doc = (b: Buffer): DocumentoOpenApi => JSON.parse(b.toString()) as DocumentoOpenApi;
const pares: readonly (readonly [string, string])[] = [
  ['contracts/openapi.json', '001-usuarios-y-acceso'], ['contracts/prestadores-catalogo.openapi.json', '002-prestadores-y-catalogo'],
  ['contracts/solicitudes-cotizaciones.openapi.json', '003-solicitudes-y-cotizaciones'], ['contracts/contratacion.openapi.json', '004-contratacion'],
  ['contracts/finalizacion.openapi.json', '005-finalizacion-conformidad'], ['contracts/notificaciones.openapi.json', '006-notificaciones'],
];
const previos = pares.map(([copia]) => doc(leer(copia)));
const [base, oferta, ...extensionesPrevias] = previos as [DocumentoOpenApi, DocumentoOpenApi, ...DocumentoOpenApi[]];
const asistenciaBytes = leer('contracts/asistente-ia.openapi.json');
const asistencia = doc(asistenciaBytes);
const compuesto = () => componerExtensiones(base, [oferta, ...extensionesPrevias, asistencia]);
type Esquema = { type?: string; additionalProperties?: boolean; properties?: Record<string, unknown> };
const esquemas = asistencia.components!['schemas'] as Record<string, Esquema>;

describe('espejos byte a byte', () => {
  test('el contrato ejecutable de la 007 es idéntico a su fuente normativa', () => {
    expect(asistenciaBytes.equals(leer('../../specs/007-asistente-ia/contracts/openapi.json'))).toBe(true);
  });
  test('las seis copias de 001 a 006 siguen idénticas a sus fuentes normativas', () => {
    for (const [copia, spec] of pares) expect([copia, leer(copia).equals(leer(`../../specs/${spec}/contracts/openapi.json`))]).toEqual([copia, true]);
  });
});

describe('inventario de la 007', () => {
  test('dos operaciones con los nombres aprobados, terminadas en 007', () => {
    expect(inventarioOpenApi(asistencia).map(({ metodo, ruta, operacion }) => `${metodo} ${ruta} ${operacion.operationId}`).sort())
      .toEqual(['post /busquedas/confirmacion confirmarBusqueda007', 'post /busquedas/interpretacion interpretarBusqueda007']);
  });
  test('ambas exigen Bearer y Origin; solo la interpretación exige Idempotency-Key', () => {
    const porId = Object.fromEntries(inventarioOpenApi(asistencia).map(({ operacion }) => [operacion.operationId, operacion]));
    for (const operacion of Object.values(porId)) {
      expect(operacion['security']).toEqual([{ bearerAuth: [] }]);
      expect(JSON.stringify(operacion['parameters'])).toContain('#/components/parameters/Origin');
    }
    expect(JSON.stringify(porId['interpretarBusqueda007']!['parameters'])).toContain('#/components/parameters/IdempotencyKey');
    expect(JSON.stringify(porId['confirmarBusqueda007']!['parameters'])).not.toContain('IdempotencyKey');
  });
  test('los códigos de respuesta son los acordados', () => {
    const codigos = Object.fromEntries(inventarioOpenApi(asistencia).map(({ operacion }) => [operacion.operationId, Object.keys(operacion['responses'] as object).sort()]));
    expect(codigos).toEqual({
      interpretarBusqueda007: ['200', '400', '401', '403', '409', '413', '422', '429', '503'],
      confirmarBusqueda007: ['200', '400', '401', '403', '409', '413', '503'],
    });
  });
  test('cada respuesta declara Cache-Control: no-store', () => {
    const comp = asistencia.components as unknown as { responses?: Record<string, { headers?: Record<string, { $ref?: string }> }>; headers: Record<string, { schema: { const: string } }> };
    for (const { operacion } of inventarioOpenApi(asistencia)) {
      for (const [codigo, respuesta] of Object.entries(operacion['responses'] as Record<string, { $ref?: string; headers?: Record<string, { $ref?: string }> }>)) {
        const resuelta = respuesta.$ref ? comp.responses![respuesta.$ref.split('/').pop()!]! : respuesta;
        const ref = resuelta.headers?.['Cache-Control']?.$ref?.split('/').pop();
        expect([operacion.operationId, codigo, ref ? comp.headers[ref]?.schema.const : undefined]).toEqual([operacion.operationId, codigo, 'no-store']);
      }
    }
  });
  test('los esquemas de objeto propios cierran sus propiedades', () => {
    expect(Object.entries(esquemas).filter(([n, e]) => n.startsWith('C007') && e.type === 'object' && e.additionalProperties !== false).map(([n]) => n)).toEqual([]);
  });
  test('el contrato no admite cuenta, permiso, credenciales ni datos del proveedor en las entradas', () => {
    const entradas = JSON.stringify([esquemas['C007SolicitudInterpretacion'], esquemas['C007Confirmacion']]);
    expect(entradas).not.toMatch(/"(cuentaId|cuenta|permiso|token|apiKey|clave|gemini|modelo|catalogoVersion)"/i);
    expect(Object.keys(esquemas['C007SolicitudInterpretacion']!.properties!)).toEqual(['descripcion']);
  });
});

describe('reutilización de 002 y componentes compartidos', () => {
  test('los esquemas C002 que reutiliza son idénticos a los de la 002 y los propios usan el prefijo C007', () => {
    const de002 = oferta.components!['schemas'] as Record<string, unknown>;
    const nombres = Object.keys(esquemas);
    expect(nombres.every(n => n.startsWith('C007') || n.startsWith('C002'))).toBe(true);
    for (const n of nombres.filter(x => x.startsWith('C002'))) expect([n, esquemas[n]]).toEqual([n, de002[n]]);
  });
  test('los esquemas C007 no chocan con los de 001 a 006', () => {
    const anteriores = new Set(previos.flatMap(d => Object.keys(d.components!['schemas']!)));
    expect(Object.keys(esquemas).filter(n => n.startsWith('C007') && anteriores.has(n))).toEqual([]);
  });
  test('IdempotencyKey, Origin y bearerAuth son idénticos a los de la 001', () => {
    for (const nombre of ['IdempotencyKey', 'Origin']) expect(asistencia.components!['parameters']![nombre]).toEqual(base.components!['parameters']![nombre]);
    expect(asistencia.components!['securitySchemes']!['bearerAuth']).toEqual(base.components!['securitySchemes']!['bearerAuth']);
  });
});

describe('composición de los siete documentos', () => {
  test('los inventarios acumulados son 17, 40, 58, 65, 71, 74 y 76', () => {
    const documentos = [oferta, ...extensionesPrevias, asistencia];
    const acumulados = [0, ...documentos.map((_, i) => i + 1)].map(n => inventarioOpenApi(componerExtensiones(base, documentos.slice(0, n))).length);
    expect(acumulados).toEqual([17, 40, 58, 65, 71, 74, 76]);
  });
  test('une 76 operaciones sin colisión de ruta y con operationId únicos', () => {
    const inventario = inventarioOpenApi(compuesto());
    expect(new Set(inventario.map(({ operacion }) => operacion.operationId)).size).toBe(76);
    expect(new Set(inventario.map(({ metodo, ruta }) => `${metodo} ${ruta}`)).size).toBe(76);
  });
  test('ninguna operación de la 007 repite método y ruta de las anteriores', () => {
    const ocupadas = new Set(previos.flatMap(d => inventarioOpenApi(d)).map(({ metodo, ruta }) => `${metodo} ${ruta}`));
    for (const { metodo, ruta } of inventarioOpenApi(asistencia)) expect(ocupadas.has(`${metodo} ${ruta}`)).toBe(false);
  });
  test('conserva cada operación tal como la definió su documento y no modifica las fuentes', () => {
    const todo = compuesto();
    for (const [ruta, item] of [...previos, asistencia].flatMap(d => Object.entries(d.paths)))
      for (const [metodo, operacion] of Object.entries(item as Record<string, unknown>)) expect((todo.paths[ruta] as Record<string, unknown>)[metodo]).toEqual(operacion);
    expect(asistencia).toEqual(doc(asistenciaBytes));
    pares.forEach(([copia], i) => expect([copia, previos[i]]).toEqual([copia, doc(leer(copia))]));
  });
  test('es determinista y no depende del orden de las extensiones', () => {
    expect(JSON.stringify(compuesto())).toBe(JSON.stringify(compuesto()));
    const claves = (d: DocumentoOpenApi) => inventarioOpenApi(d).map(({ metodo, ruta, operacion }) => `${metodo} ${ruta} ${operacion.operationId}`).sort();
    expect(claves(componerExtensiones(base, [asistencia, ...[...extensionesPrevias].reverse(), oferta]))).toEqual(claves(compuesto()));
  });
});
