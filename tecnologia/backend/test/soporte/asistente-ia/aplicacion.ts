import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { AnySchemaObject } from 'ajv';
import { createRequire } from 'node:module';
import request from 'supertest';
import { crearAplicacionCompleta007 } from '../../../src/composicion/aplicacion-007.js';
import type { ConfiguracionAsistencia007 } from '../../../src/composicion/configuracion-asistencia-007.js';
import { aplicarMigracion007 } from '../../../src/composicion/persistencia-007.js';
import type { InterpreteNecesidad007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { crearDemostracion007, type LimitesAsistencia007 } from '../../../src/modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { baseAislada007, configuracion007, opcionesPrueba007 } from './entorno.js';
import { sembrar007 } from './fixtures.js';

/** Composición `oferta-007` sobre una base desechable propia, con datos ficticios y el intérprete indicado (o deshabilitada). */
export async function montar007(opciones: { readonly interprete?: InterpreteNecesidad007; readonly limites?: LimitesAsistencia007; readonly registrar?: (linea: string) => void } = {}) {
  const base = await baseAislada007();
  try {
    await aplicarMigracion007(base.url);
    const datos = await sembrar007(base.url);
    const config = configuracion007(base.url);
    const demostracion = randomUUID();
    const asistencia: ConfiguracionAsistencia007 = opciones.interprete
      ? { modo: 'simulada', demostracion, interprete: opciones.interprete, ...(opciones.limites ? { limites: opciones.limites } : {}) }
      : { modo: 'deshabilitada' };
    const aplicacion = await crearAplicacionCompleta007(config, { ...opcionesPrueba007, asistencia, ...(opciones.registrar ? { registrar: opciones.registrar } : {}) });
    if (opciones.interprete) await crearDemostracion007(aplicacion.db, demostracion);
    const http = request(aplicacion.app.getHttpServer());
    const origen = config.origen;
    const bearer = (token: string) => `Bearer ${token}`;
    const interpretar = (descripcion: unknown, token: string = datos.tokens.cliente, clave: string = randomUUID()) => http.post('/api/v1/busquedas/interpretacion')
      .set('Origin', origen).set('Authorization', bearer(token)).set('Idempotency-Key', clave).send(typeof descripcion === 'string' ? { descripcion } : descripcion as object);
    const confirmar = (cuerpo: object, token: string = datos.tokens.cliente) => http.post('/api/v1/busquedas/confirmacion')
      .set('Origin', origen).set('Authorization', bearer(token)).send(cuerpo);
    const manual = (tipo: 'servicios' | 'prestadores', consulta: string) => http.get(`/api/v1/${tipo}?${consulta}`);
    return {
      base, datos, config, demostracion, aplicacion, http, origen, interpretar, confirmar, manual,
      cerrar: async () => { await aplicacion.app.close().catch(() => undefined); await base.cerrar(); },
    };
  } catch (error) {
    await base.cerrar();
    throw error;
  }
}
export type Entorno007 = Awaited<ReturnType<typeof montar007>>;

let contrato: Promise<AnySchemaObject> | undefined;
const cargar = () => contrato ??= readFile(new URL('../../../../../specs/007-asistente-ia/contracts/openapi.json', import.meta.url), 'utf8').then(t => JSON.parse(t) as AnySchemaObject);

/** Validador de componentes del contrato normativo 007, con formatos (uuid incluidos). */
export async function validador007() {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  (createRequire(import.meta.url)('ajv-formats') as (a: Ajv2020) => void)(ajv);
  ajv.addSchema(await cargar(), 'contrato');
  return (componente: string, cuerpo: unknown) => {
    const valida = ajv.getSchema(`contrato#/components/schemas/${componente}`) ?? ajv.compile({ $ref: `contrato#/components/schemas/${componente}` });
    return { valido: valida(cuerpo) === true, errores: valida.errors ?? [] };
  };
}
