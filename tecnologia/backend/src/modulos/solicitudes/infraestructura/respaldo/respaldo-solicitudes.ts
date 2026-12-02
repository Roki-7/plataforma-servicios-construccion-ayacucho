import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AlmacenArchivosSolicitud } from '../../aplicacion/puertos/archivos.js';

/**
 * Respaldo coherente de la 003 (R-22, OP-301 a OP-304): base de datos (todas las tablas) y objetos de las fotografías de solicitudes. Reutiliza el DISEÑO del respaldo de
 * portafolio de la 002 sin importar su código (un módulo no usa los internos de otro): corte con bloqueo compartido, instantánea, inventario con SHA-256, manifiesto firmado,
 * artefactos cifrados con AES-256-GCM, y declaración `COMPLETO` solo tras cotejar ambos lados. Este módulo no conoce Docker ni S3: las operaciones externas llegan por puertos.
 */
export interface ObjetoInventario { readonly clave: string; readonly bytes: number; readonly mime: string; readonly sha256: string }
export interface ManifiestoSolicitudes {
  readonly version: 1; readonly backupId: string; readonly estado: 'COMPLETO' | 'INCOMPLETO'; readonly causa?: string; readonly corteUtc: string;
  readonly origen: { readonly baseLogica: string; readonly bucket: string; readonly prefijo: string; readonly espacioRedis: string };
  readonly versiones: { readonly postgresMayor: number; readonly aplicacion: string; readonly migraciones: readonly string[] };
  readonly volcado: { readonly archivo: string; readonly sha256: string; readonly bytes: number };
  readonly objetos: readonly ObjetoInventario[];
  readonly conteos: { readonly archivosVigentes: number; readonly preparandoInconclusos: number; readonly purgasPendientes: number; readonly objetosCopiados: number };
  readonly firma?: string;
}

export class ErrorRespaldoSolicitudes extends Error {
  constructor(readonly codigo: string, mensaje: string) { super(mensaje); this.name = 'ErrorRespaldoSolicitudes'; }
}

/** Instantánea con las escrituras de archivos y la limpieza pausadas (SHARE sobre `solicitudes_archivos` y `solicitudes_objetos_pendientes`) hasta `cerrar`. */
export interface InstantaneaSolicitudes {
  readonly snapshotId: string; readonly corteUtc: string; readonly postgresMayor: number; readonly migraciones: readonly string[];
  readonly archivos: readonly ObjetoInventario[]; readonly preparando: number; readonly purgas: number;
  cerrar(): Promise<void>;
}
export interface OrigenSolicitudes {
  abrirInstantanea(): Promise<InstantaneaSolicitudes>;
  volcar(snapshotId: string): Promise<Uint8Array>;
}

export interface ClavesRespaldoSolicitudes { readonly cifrado: Buffer; readonly firma: Buffer }
export function clavesDeRespaldo003(base64: string | undefined): ClavesRespaldoSolicitudes {
  const maestra = Buffer.from(base64 ?? '', 'base64');
  if (maestra.length !== 32 || maestra.toString('base64') !== base64) throw new ErrorRespaldoSolicitudes('CLAVE_NO_VALIDA', 'Se requiere una clave de respaldo aleatoria de 32 bytes en base64.');
  const derivar = (uso: string) => createHmac('sha256', maestra).update(`respaldo-solicitudes-003:${uso}`).digest();
  return { cifrado: derivar('cifrado'), firma: derivar('firma') };
}
export const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** AES-256-GCM. El identificador del respaldo y el nombre del artefacto son datos autenticados: un artefacto de otro conjunto no se descifra. */
export function cifrar(claves: ClavesRespaldoSolicitudes, backupId: string, nombre: string, claro: Uint8Array): Buffer {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', claves.cifrado, iv); c.setAAD(Buffer.from(`${backupId}:${nombre}`));
  return Buffer.concat([iv, c.update(claro), c.final(), c.getAuthTag()]);
}
export function descifrar(claves: ClavesRespaldoSolicitudes, backupId: string, nombre: string, cifrado: Uint8Array): Buffer {
  if (cifrado.length < 28) throw new ErrorRespaldoSolicitudes('ARTEFACTO_ALTERADO', `El artefacto ${nombre} está truncado.`);
  const b = Buffer.from(cifrado); const d = createDecipheriv('aes-256-gcm', claves.cifrado, b.subarray(0, 12)); d.setAAD(Buffer.from(`${backupId}:${nombre}`)); d.setAuthTag(b.subarray(b.length - 16));
  try { return Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]); } catch { throw new ErrorRespaldoSolicitudes('ARTEFACTO_ALTERADO', `El artefacto ${nombre} está alterado o no pertenece a este respaldo.`); }
}
const cuerpoFirmado = (m: ManifiestoSolicitudes) => JSON.stringify({ ...m, firma: undefined });
export const firmarManifiesto = (claves: ClavesRespaldoSolicitudes, m: ManifiestoSolicitudes): ManifiestoSolicitudes => ({ ...m, firma: createHmac('sha256', claves.firma).update(cuerpoFirmado(m)).digest('hex') });
export function verificarFirma(claves: ClavesRespaldoSolicitudes, m: ManifiestoSolicitudes): boolean {
  if (!m.firma || !/^[0-9a-f]{64}$/.test(m.firma)) return false;
  return timingSafeEqual(Buffer.from(m.firma, 'hex'), createHmac('sha256', claves.firma).update(cuerpoFirmado(m)).digest());
}
/** El manifiesto (con el inventario de claves de objetos) se guarda CIFRADO y firmado: no hay ninguna copia legible del inventario. */
export const ARCHIVO_MANIFIESTO = 'manifiesto.enc';
export const nombreObjeto = (clave: string) => `objetos/${createHash('sha256').update(clave).digest('hex')}.enc`;
/** Artefactos legibles solo por su propietario (0600). En Windows el bit no se aplica: el directorio debe protegerse con permisos del sistema. */
export const escribirPrivado = async (ruta: string, datos: Uint8Array | string) => { await writeFile(ruta, datos, { mode: 0o600 }); await chmod(ruta, 0o600).catch(() => undefined); };

export interface OpcionesRespaldoSolicitudes {
  readonly origen: OrigenSolicitudes; readonly almacen: Pick<AlmacenArchivosSolicitud, 'leer'>; readonly claves: ClavesRespaldoSolicitudes; readonly directorio: string;
  readonly origenLogico: { baseLogica: string; bucket: string; prefijo: string; espacioRedis: string }; readonly aplicacion: string;
  /** Punto de intervención de las pruebas con inyección de fallos y de la comprobación de la pausa (OP-304). */
  readonly intervencion?: (etapa: 'tras-instantanea' | 'tras-volcado' | 'tras-copia') => Promise<void> | void;
}

/**
 * Corte: bloquea y drena las escrituras de archivos y la limpieza al abrir la instantánea, lee el inventario y el volcado de esa instantánea, copia los objetos antes de reanudar y
 * solo declara COMPLETO tras cotejar ambos lados (OP-301). Un fallo deja un manifiesto INCOMPLETO con la causa y reanuda siempre al origen (OP-304).
 */
export async function respaldarSolicitudes(o: OpcionesRespaldoSolicitudes): Promise<ManifiestoSolicitudes> {
  const backupId = randomUUID(); const dir = join(o.directorio, backupId);
  await mkdir(join(dir, 'objetos'), { recursive: true, mode: 0o700 });
  let instantanea: InstantaneaSolicitudes | undefined;
  let parcial: Partial<ManifiestoSolicitudes> = {};
  const base = (estado: 'COMPLETO' | 'INCOMPLETO', causa?: string): ManifiestoSolicitudes => firmarManifiesto(o.claves, {
    version: 1, backupId, estado, ...(causa ? { causa } : {}), corteUtc: parcial.corteUtc ?? new Date().toISOString(), origen: o.origenLogico,
    versiones: parcial.versiones ?? { postgresMayor: 0, aplicacion: o.aplicacion, migraciones: [] }, volcado: parcial.volcado ?? { archivo: '', sha256: '', bytes: 0 },
    objetos: parcial.objetos ?? [], conteos: parcial.conteos ?? { archivosVigentes: 0, preparandoInconclusos: 0, purgasPendientes: 0, objetosCopiados: 0 } });
  try {
    instantanea = await o.origen.abrirInstantanea();
    parcial = { corteUtc: instantanea.corteUtc, versiones: { postgresMayor: instantanea.postgresMayor, aplicacion: o.aplicacion, migraciones: instantanea.migraciones } };
    await o.intervencion?.('tras-instantanea');
    const volcado = await o.origen.volcar(instantanea.snapshotId);
    const archivoVolcado = 'volcado.sql.enc';
    await escribirPrivado(join(dir, archivoVolcado), cifrar(o.claves, backupId, archivoVolcado, volcado));
    parcial = { ...parcial, volcado: { archivo: archivoVolcado, sha256: sha256(volcado), bytes: volcado.length } };
    await o.intervencion?.('tras-volcado');
    const copiados: ObjetoInventario[] = [];
    for (const ref of instantanea.archivos) {
      let bytes: Uint8Array;
      try { bytes = await o.almacen.leer(ref.clave); } catch { throw new ErrorRespaldoSolicitudes('OBJETO_AUSENTE', 'Una referencia vigente no tiene su objeto en el almacén.'); }
      if (bytes.length !== ref.bytes || sha256(bytes) !== ref.sha256) throw new ErrorRespaldoSolicitudes('OBJETO_ALTERADO', 'Un objeto no coincide con el tamaño o el SHA-256 de su referencia.');
      await escribirPrivado(join(dir, nombreObjeto(ref.clave)), cifrar(o.claves, backupId, nombreObjeto(ref.clave), bytes));
      copiados.push({ clave: ref.clave, bytes: bytes.length, mime: ref.mime, sha256: ref.sha256 });
    }
    parcial = { ...parcial, objetos: copiados, conteos: { archivosVigentes: instantanea.archivos.length, preparandoInconclusos: instantanea.preparando, purgasPendientes: instantanea.purgas, objetosCopiados: copiados.length } };
    await o.intervencion?.('tras-copia');
    if (copiados.length !== instantanea.archivos.length) throw new ErrorRespaldoSolicitudes('INVENTARIO_INCOMPLETO', 'El inventario copiado no cubre todas las referencias vigentes.');
    const manifiesto = base('COMPLETO');
    await escribirPrivado(join(dir, ARCHIVO_MANIFIESTO), cifrar(o.claves, backupId, ARCHIVO_MANIFIESTO, Buffer.from(JSON.stringify(manifiesto))));
    return manifiesto;
  } catch (error) {
    const causa = error instanceof ErrorRespaldoSolicitudes ? error.codigo : 'FALLO_NO_CLASIFICADO';
    const manifiesto = base('INCOMPLETO', causa);
    await escribirPrivado(join(dir, ARCHIVO_MANIFIESTO), cifrar(o.claves, backupId, ARCHIVO_MANIFIESTO, Buffer.from(JSON.stringify(manifiesto))));
    throw Object.assign(new ErrorRespaldoSolicitudes(causa, `Respaldo ${backupId} INCOMPLETO: ${causa}.`), { manifiesto });
  } finally { await instantanea?.cerrar().catch(() => undefined); }
}
