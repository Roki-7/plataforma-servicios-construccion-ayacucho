import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import type { Configuracion } from '../../../src/composicion/configuracion.js';
import { aplicarMigraciones003 } from '../../../src/composicion/migraciones-003.js';
import type { AlmacenPortafolio } from '../../../src/modulos/prestadores/aplicacion/puertos/puertos.js';
import type { AlmacenArchivosSolicitud } from '../../../src/modulos/solicitudes/aplicacion/puertos/archivos.js';

export const raizTecnologia007 = fileURLToPath(new URL('../../../../', import.meta.url));

export function configuracion007(databaseUrl: string, origen = 'https://localhost:8457'): Configuracion {
  return {
    validacion: true, puerto: 0, origen, urlPublica: origen, databaseUrl,
    catalogo: fileURLToPath(new URL('../../../../.local/catalogo/manifest.json', import.meta.url)),
    contrato: fileURLToPath(new URL('../../../contracts/openapi.json', import.meta.url)),
    hmacId: 'fixture-007', hmac: new Map([['fixture-007', Buffer.alloc(32, 7)]]),
    aeadId: 'fixture-007', aead: new Map([['fixture-007', Buffer.alloc(32, 71)]]),
    smtp: { host: '127.0.0.1', port: 1, secure: false, from: 'fixture007@example.invalid', validacion: true },
    s3: { endpoint: 'http://127.0.0.1:1', region: 'prueba', bucket: 'fixture-007', accessKeyId: 'fixture-007', secretAccessKey: 'fixture-007' },
  };
}

const fueraDeAlcance = () => { throw new Error('La validación 007 no usa archivos.'); };
const almacen: AlmacenPortafolio = {
  claveNueva: fueraDeAlcance, guardar: fueraDeAlcance, leer: fueraDeAlcance, eliminar: fueraDeAlcance,
  listar: fueraDeAlcance, pertenece: () => false,
};
/** Archivos de solicitudes fuera del alcance de la 007: cualquier uso falla de forma explícita. */
const archivosSolicitud: AlmacenArchivosSolicitud = {
  claveNueva: fueraDeAlcance, guardar: fueraDeAlcance, leer: fueraDeAlcance, eliminar: fueraDeAlcance, listar: fueraDeAlcance, pertenece: () => false,
};
/** Opciones de la composición completa (001–006) sin almacenamiento externo ni procesos periódicos. */
export const opcionesPrueba007 = {
  prestadores: { almacen }, solicitudes: { almacen: archivosSolicitud }, contrataciones: {}, seguimiento: {}, worker: false,
} as const;

export async function baseAislada007(origen = process.env['DATABASE_URL_007_PRUEBAS']) {
  const url = new URL(origen ?? 'about:blank');
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.username !== 'wasimaki007'
      || !url.port || url.pathname !== '/wasimaki007' || url.search || url.hash) {
    throw new Error('La 007 requiere el servidor PostgreSQL desechable de loopback.');
  }
  const nombre = 'wasimaki007_' + randomUUID().replaceAll('-', '');
  const ejecutar = async (operacion: string) => {
    const admin = new Client({ connectionString: url.href, connectionTimeoutMillis: 5000 });
    try {
      await admin.connect();
      const estado = await admin.query<{ cluster_name: string }>('SHOW cluster_name');
      if (estado.rows[0]?.cluster_name !== 'wasimaki007-aislado') throw new Error('Clúster ajeno a la validación 007.');
      await admin.query(operacion);
    } finally {
      await admin.end();
    }
  };
  await ejecutar(`CREATE DATABASE "${nombre}"`);
  const base = new URL(nombre, url);
  const cerrar = () => ejecutar(`DROP DATABASE IF EXISTS "${nombre}"`);
  try {
    await aplicarMigraciones003(base.href);
    return { url: base.href, cerrar };
  } catch (error) {
    await cerrar();
    throw error;
  }
}
