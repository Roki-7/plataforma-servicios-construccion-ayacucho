import { readFile } from 'node:fs/promises';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { AnySchemaObject } from 'ajv';

let contrato: Promise<AnySchemaObject> | undefined;
/** Contrato normativo de la 004 (el espejo ejecutable de `tecnologia/backend/contracts` es idéntico: lo exige la prueba de composición). */
export const cargarContrato004 = () => contrato ??= readFile(new URL('../../../../../specs/004-contratacion/contracts/openapi.json', import.meta.url), 'utf8').then(t => JSON.parse(t) as AnySchemaObject);

/** Valida un cuerpo contra un componente de esquema del contrato 004. Los formatos (uuid, date-time) los comprueba el servidor. */
export async function validarRespuesta004(componente: string, cuerpo: unknown): Promise<void> {
  const ajv = new Ajv2020({ strict: false, validateFormats: false, allErrors: true });
  ajv.addSchema(await cargarContrato004(), 'contrato');
  const valida = ajv.compile({ $ref: `contrato#/components/schemas/${componente}` });
  if (!valida(cuerpo)) throw new Error(`La respuesta no satisface ${componente}: ${JSON.stringify(valida.errors?.slice(0, 4))}`);
}
