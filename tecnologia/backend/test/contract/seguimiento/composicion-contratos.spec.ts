import { describe, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { componerExtensiones, inventarioOpenApi, type DocumentoOpenApi } from '../../../src/composicion/componer-openapi.js';

// Composición de los cinco contratos (17 + 23 + 18 + 7 + 6 = 71). Verifica documentos con el ensamblador real; el arranque real lo cubre la prueba de arranque completo.
const leer = (ruta: string) => readFileSync(ruta);
const doc = (b: Buffer): DocumentoOpenApi => JSON.parse(b.toString());
const baseBytes = leer('contracts/openapi.json');
const ofertaBytes = leer('contracts/prestadores-catalogo.openapi.json');
const solicitudesBytes = leer('contracts/solicitudes-cotizaciones.openapi.json');
const contratacionBytes = leer('contracts/contratacion.openapi.json');
const finalizacionBytes = leer('contracts/finalizacion.openapi.json');
const base = doc(baseBytes); const oferta = doc(ofertaBytes); const solicitudes = doc(solicitudesBytes); const contratacion = doc(contratacionBytes); const finalizacion = doc(finalizacionBytes);
const compuesto = () => componerExtensiones(base, [oferta, solicitudes, contratacion, finalizacion]);
const OPERACIONES_005 = ['solicitarCierre005', 'registrarObservacion005', 'consultarSeguimiento005', 'atenderObservacion005', 'resolverObservacion005', 'darConformidad005'];

describe('espejo ejecutable de la 005', () => {
  test('es idéntico, byte a byte, al contrato fuente de la especificación', () => {
    expect(finalizacionBytes.equals(leer('../../specs/005-finalizacion-conformidad/contracts/openapi.json'))).toBe(true);
  });
  test('las copias de 001 a 004 siguen idénticas a sus fuentes normativas', () => {
    expect(baseBytes.equals(leer('../../specs/001-usuarios-y-acceso/contracts/openapi.json'))).toBe(true);
    expect(ofertaBytes.equals(leer('../../specs/002-prestadores-y-catalogo/contracts/openapi.json'))).toBe(true);
    expect(solicitudesBytes.equals(leer('../../specs/003-solicitudes-y-cotizaciones/contracts/openapi.json'))).toBe(true);
    expect(contratacionBytes.equals(leer('../../specs/004-contratacion/contracts/openapi.json'))).toBe(true);
  });
});

describe('inventario de la 005', () => {
  test('seis operaciones, con los nombres aprobados y todas terminadas en 005', () => {
    const inventario = inventarioOpenApi(finalizacion);
    expect(inventario).toHaveLength(6);
    expect(inventario.map(({ operacion }) => operacion.operationId).sort()).toEqual([...OPERACIONES_005].sort());
    for (const { operacion } of inventario) expect(operacion.operationId).toMatch(/005$/);
  });
  test('todas exigen Bearer; las mutaciones exigen Origin e Idempotency-Key y las lecturas no', () => {
    for (const { metodo, operacion } of inventarioOpenApi(finalizacion)) {
      expect(JSON.stringify(operacion['security'])).toContain('bearerAuth');
      const refs = JSON.stringify(operacion['parameters'] ?? []);
      if (metodo === 'get') expect(refs).not.toContain('#/components/parameters/IdempotencyKey');
      else { expect(refs).toContain('#/components/parameters/Origin'); expect(refs).toContain('#/components/parameters/IdempotencyKey'); }
    }
  });
  test('cada respuesta de cada operación declara Cache-Control: no-store', () => {
    const comp = finalizacion.components as unknown as { responses?: Record<string, { headers?: Record<string, { $ref?: string }> }>; headers: Record<string, { schema: { const: string } }> };
    for (const { operacion } of inventarioOpenApi(finalizacion)) {
      const respuestas = operacion['responses'] as Record<string, { $ref?: string; headers?: Record<string, { $ref?: string }> }>;
      for (const [codigo, respuesta] of Object.entries(respuestas)) {
        const resuelta = respuesta.$ref ? comp.responses![respuesta.$ref.split('/').pop()!]! : respuesta;
        const ref = resuelta.headers?.['Cache-Control']?.$ref?.split('/').pop();
        expect([codigo, ref ? comp.headers[ref]?.schema.const : undefined]).toEqual([codigo, 'no-store']);
      }
    }
  });
  test('ninguna operación declara datos de contacto ni cuentas en sus esquemas', () => {
    expect(JSON.stringify(finalizacion.components)).not.toMatch(/"(correo|telefono|email|cuentaId|clienteCuentaId|prestadorCuentaId|autorCuentaId)"/i);
  });
  test('los esquemas de objeto cierran sus propiedades (additionalProperties: false)', () => {
    const esquemas = finalizacion.components!['schemas'] as Record<string, { type?: string; additionalProperties?: boolean }>;
    const abiertos = Object.entries(esquemas).filter(([, e]) => e.type === 'object' && e.additionalProperties !== false).map(([n]) => n);
    expect(abiertos).toEqual([]);
  });
  test('el texto de una observación declara 10 a 1000 caracteres y la lista de estados de contratación incluye los dos de la 005', () => {
    const esquemas = finalizacion.components!['schemas'] as Record<string, { properties?: Record<string, { minLength?: number; maxLength?: number }>; enum?: string[] }>;
    expect(esquemas['C005NuevaObservacion']!.properties!['texto']).toMatchObject({ minLength: 10, maxLength: 1000 });
    expect(esquemas['C005EstadoContratacion']!.enum).toEqual(expect.arrayContaining(['CIERRE_SOLICITADO', 'FINALIZADA']));
    expect(esquemas['C005EstadoObservacion']!.enum).toEqual(['ABIERTA', 'ATENDIDA', 'RESUELTA']);
  });
});

describe('composición de los cinco documentos', () => {
  test('une 71 operaciones sin colisión de ruta ni ambigüedad y con operationId únicos', () => {
    const inventario = inventarioOpenApi(compuesto());
    expect(inventario).toHaveLength(71);
    expect(new Set(inventario.map(({ operacion }) => operacion.operationId)).size).toBe(71);
    expect(new Set(inventario.map(({ metodo, ruta }) => `${metodo} ${ruta}`)).size).toBe(71);
  });
  test('conserva cada ruta tal como la definió su documento y no modifica las fuentes', () => {
    const todo = compuesto();
    for (const [ruta, item] of [...Object.entries(base.paths), ...Object.entries(oferta.paths), ...Object.entries(solicitudes.paths), ...Object.entries(contratacion.paths), ...Object.entries(finalizacion.paths)])
      for (const [metodo, operacion] of Object.entries(item as Record<string, unknown>)) expect((todo.paths[ruta] as Record<string, unknown>)[metodo]).toEqual(operacion);
    expect(finalizacion).toEqual(doc(finalizacionBytes)); expect(contratacion).toEqual(doc(contratacionBytes));
  });
  test('es determinista y no depende del orden de las extensiones', () => {
    expect(JSON.stringify(compuesto())).toBe(JSON.stringify(compuesto()));
    const claves = (d: DocumentoOpenApi) => inventarioOpenApi(d).map(({ metodo, ruta, operacion }) => `${metodo} ${ruta} ${operacion.operationId}`).sort();
    expect(claves(componerExtensiones(base, [finalizacion, contratacion, solicitudes, oferta]))).toEqual(claves(compuesto()));
  });
  test('la composición de la 004 sigue siendo de 65 operaciones: la 005 no cambia el inventario anterior', () => {
    expect(inventarioOpenApi(componerExtensiones(base, [oferta, solicitudes, contratacion]))).toHaveLength(65);
  });
  test('ninguna operación de la 005 repite método y ruta de las anteriores', () => {
    const ocupadas = new Set([base, oferta, solicitudes, contratacion].flatMap(d => inventarioOpenApi(d)).map(({ metodo, ruta }) => `${metodo} ${ruta}`));
    for (const { metodo, ruta } of inventarioOpenApi(finalizacion)) expect(ocupadas.has(`${metodo} ${ruta}`)).toBe(false);
  });
  test('los componentes compartidos IdempotencyKey, Origin y bearerAuth son idénticos', () => {
    for (const nombre of ['IdempotencyKey', 'Origin']) expect(finalizacion.components!['parameters']![nombre]).toEqual(base.components!['parameters']![nombre]);
    expect(finalizacion.components!['securitySchemes']!['bearerAuth']).toEqual(base.components!['securitySchemes']!['bearerAuth']);
  });
  test('los nombres de esquemas de la 005 usan el prefijo C005 y no chocan con los anteriores', () => {
    const propios = Object.keys(finalizacion.components!['schemas']!);
    expect(propios.every(n => n.startsWith('C005'))).toBe(true);
    const anteriores = new Set([base, oferta, solicitudes, contratacion].flatMap(d => Object.keys(d.components!['schemas']!)));
    expect(propios.filter(n => anteriores.has(n))).toEqual([]);
  });
  test('los estados que la 003 y la 004 declaran incluyen los de la 005 (D4)', () => {
    const e = (d: DocumentoOpenApi, n: string) => (d.components!['schemas']![n] as unknown as { enum: string[] }).enum;
    expect(e(contratacion, 'C004Estado')).toEqual(expect.arrayContaining(['CIERRE_SOLICITADO', 'FINALIZADA']));
    expect(e(solicitudes, 'C003EstadoSolicitud')).toContain('COMPLETADA');
  });
});
