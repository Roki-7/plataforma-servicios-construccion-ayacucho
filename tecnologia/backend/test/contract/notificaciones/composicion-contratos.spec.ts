import { describe, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { componerExtensiones, inventarioOpenApi, type DocumentoOpenApi } from '../../../src/composicion/componer-openapi.js';

// Composición de los seis contratos (17 + 23 + 18 + 7 + 6 + 3 = 74) y contrato de la 006. Usa el ensamblador real; el arranque completo lo cubre la prueba de arranque.
const leer = (ruta: string) => readFileSync(ruta);
const doc = (b: Buffer): DocumentoOpenApi => JSON.parse(b.toString());
const fuentes = ['contracts/openapi.json', 'contracts/prestadores-catalogo.openapi.json', 'contracts/solicitudes-cotizaciones.openapi.json', 'contracts/contratacion.openapi.json', 'contracts/finalizacion.openapi.json'];
const [base, oferta, solicitudes, contratacion, finalizacion] = fuentes.map(f => doc(leer(f))) as [DocumentoOpenApi, DocumentoOpenApi, DocumentoOpenApi, DocumentoOpenApi, DocumentoOpenApi];
const notificacionesBytes = leer('contracts/notificaciones.openapi.json'); const notificaciones = doc(notificacionesBytes);
const compuesto = () => componerExtensiones(base, [oferta, solicitudes, contratacion, finalizacion, notificaciones]);
const OPERACIONES = ['listarAvisos006', 'marcarAvisoLeido006', 'resumirAvisos006'];
const esquemas = notificaciones.components!['schemas'] as Record<string, { type?: string; additionalProperties?: boolean; properties?: Record<string, { enum?: string[]; maxLength?: number }>; enum?: string[] }>;

describe('espejo ejecutable de la 006', () => {
  test('es idéntico, byte a byte, al contrato fuente de la especificación', () => {
    expect(notificacionesBytes.equals(leer('../../specs/006-notificaciones/contracts/openapi.json'))).toBe(true);
  });
  test('las copias de 001 a 005 siguen idénticas a sus fuentes normativas', () => {
    const pares: [string, string][] = [['contracts/openapi.json', '001-usuarios-y-acceso'], ['contracts/prestadores-catalogo.openapi.json', '002-prestadores-y-catalogo'], ['contracts/solicitudes-cotizaciones.openapi.json', '003-solicitudes-y-cotizaciones'],
      ['contracts/contratacion.openapi.json', '004-contratacion'], ['contracts/finalizacion.openapi.json', '005-finalizacion-conformidad']];
    for (const [copia, spec] of pares) expect([copia, leer(copia).equals(leer(`../../specs/${spec}/contracts/openapi.json`))]).toEqual([copia, true]);
  });
});

describe('inventario de la 006', () => {
  test('tres operaciones con los nombres aprobados, todas terminadas en 006', () => {
    const inventario = inventarioOpenApi(notificaciones);
    expect(inventario.map(({ operacion }) => operacion.operationId).sort()).toEqual(OPERACIONES);
    expect(inventario.map(({ metodo, ruta }) => `${metodo} ${ruta}`).sort()).toEqual(['get /avisos', 'get /avisos/resumen', 'patch /avisos/{avisoId}']);
  });
  test('todas exigen Bearer; la mutación exige Origin e Idempotency-Key y las lecturas no', () => {
    for (const { metodo, operacion } of inventarioOpenApi(notificaciones)) {
      expect(JSON.stringify(operacion['security'])).toContain('bearerAuth');
      const refs = JSON.stringify(operacion['parameters'] ?? []);
      if (metodo === 'get') expect(refs).not.toContain('#/components/parameters/IdempotencyKey');
      else { expect(refs).toContain('#/components/parameters/Origin'); expect(refs).toContain('#/components/parameters/IdempotencyKey'); }
    }
  });
  test('cada respuesta declara Cache-Control: no-store', () => {
    const comp = notificaciones.components as unknown as { responses?: Record<string, { headers?: Record<string, { $ref?: string }> }>; headers: Record<string, { schema: { const: string } }> };
    for (const { operacion } of inventarioOpenApi(notificaciones)) {
      for (const [codigo, respuesta] of Object.entries(operacion['responses'] as Record<string, { $ref?: string; headers?: Record<string, { $ref?: string }> }>)) {
        const resuelta = respuesta.$ref ? comp.responses![respuesta.$ref.split('/').pop()!]! : respuesta;
        const ref = resuelta.headers?.['Cache-Control']?.$ref?.split('/').pop();
        expect([codigo, ref ? comp.headers[ref]?.schema.const : undefined]).toEqual([codigo, 'no-store']);
      }
    }
  });
  test('los códigos de error declarados son los acordados para cada operación', () => {
    const codigos = Object.fromEntries(inventarioOpenApi(notificaciones).map(({ operacion }) => [operacion.operationId, Object.keys(operacion['responses'] as object).sort()]));
    expect(codigos).toEqual({ listarAvisos006: ['200', '400', '401', '503'], resumirAvisos006: ['200', '401', '503'], marcarAvisoLeido006: ['200', '400', '401', '403', '404', '409', '413', '503'] });
  });
  test('la vista de un aviso no expone entrega, intentos, correo ni cuentas', () => {
    expect(JSON.stringify(notificaciones.components)).not.toMatch(/entrega|intentos|lease|recuperaciones|motivo|"(correo|telefono|email|cuentaId|destinatario)/i);
    expect(Object.keys(esquemas['N006Aviso']!.properties!).sort()).toEqual(['avisoId', 'creadoEn', 'enlace', 'familia', 'leido', 'leidoEn', 'mensaje', 'requiereRespuesta', 'tipo', 'titulo']);
  });
  test('los esquemas de objeto cierran sus propiedades (additionalProperties: false)', () => {
    expect(Object.entries(esquemas).filter(([, e]) => e.type === 'object' && e.additionalProperties !== false).map(([n]) => n)).toEqual([]);
  });
  test('el tipo de aviso declara los 13 tipos del catálogo', () => {
    const tipos = esquemas['N006Aviso']!.properties!['tipo']!.enum!;
    expect(tipos).toHaveLength(13); expect(tipos).toEqual(expect.arrayContaining(['SELECCION_RECIBIDA', 'SOLICITUD_CERRADA', 'CONTRATACION_FINALIZADA', 'OBSERVACION_ATENDIDA']));
  });
});

describe('composición de los seis documentos', () => {
  test('une 74 operaciones sin colisión de ruta ni ambigüedad y con operationId únicos', () => {
    const inventario = inventarioOpenApi(compuesto());
    expect(inventario).toHaveLength(74);
    expect(new Set(inventario.map(({ operacion }) => operacion.operationId)).size).toBe(74);
    expect(new Set(inventario.map(({ metodo, ruta }) => `${metodo} ${ruta}`)).size).toBe(74);
  });
  test('conserva cada ruta tal como la definió su documento y no modifica las fuentes', () => {
    const todo = compuesto();
    for (const [ruta, item] of [base, oferta, solicitudes, contratacion, finalizacion, notificaciones].flatMap(d => Object.entries(d.paths)))
      for (const [metodo, operacion] of Object.entries(item as Record<string, unknown>)) expect((todo.paths[ruta] as Record<string, unknown>)[metodo]).toEqual(operacion);
    expect(notificaciones).toEqual(doc(notificacionesBytes));
  });
  test('es determinista y no depende del orden de las extensiones', () => {
    expect(JSON.stringify(compuesto())).toBe(JSON.stringify(compuesto()));
    const claves = (d: DocumentoOpenApi) => inventarioOpenApi(d).map(({ metodo, ruta, operacion }) => `${metodo} ${ruta} ${operacion.operationId}`).sort();
    expect(claves(componerExtensiones(base, [notificaciones, finalizacion, contratacion, solicitudes, oferta]))).toEqual(claves(compuesto()));
  });
  test('la composición de la 005 sigue siendo de 71 operaciones: la 006 no cambia el inventario anterior', () => {
    expect(inventarioOpenApi(componerExtensiones(base, [oferta, solicitudes, contratacion, finalizacion]))).toHaveLength(71);
  });
  test('ninguna operación de la 006 repite método y ruta de las anteriores', () => {
    const ocupadas = new Set([base, oferta, solicitudes, contratacion, finalizacion].flatMap(d => inventarioOpenApi(d)).map(({ metodo, ruta }) => `${metodo} ${ruta}`));
    for (const { metodo, ruta } of inventarioOpenApi(notificaciones)) expect(ocupadas.has(`${metodo} ${ruta}`)).toBe(false);
  });
  test('los componentes compartidos IdempotencyKey, Origin y bearerAuth son idénticos', () => {
    for (const nombre of ['IdempotencyKey', 'Origin']) expect(notificaciones.components!['parameters']![nombre]).toEqual(base.components!['parameters']![nombre]);
    expect(notificaciones.components!['securitySchemes']!['bearerAuth']).toEqual(base.components!['securitySchemes']!['bearerAuth']);
  });
  test('los nombres de esquemas de la 006 usan el prefijo N006 y no chocan con los anteriores', () => {
    const propios = Object.keys(esquemas); expect(propios.every(n => n.startsWith('N006'))).toBe(true);
    const anteriores = new Set([base, oferta, solicitudes, contratacion, finalizacion].flatMap(d => Object.keys(d.components!['schemas']!)));
    expect(propios.filter(n => anteriores.has(n))).toEqual([]);
  });
});
