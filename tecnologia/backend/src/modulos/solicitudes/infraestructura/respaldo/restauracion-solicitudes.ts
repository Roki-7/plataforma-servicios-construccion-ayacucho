import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AlmacenArchivosSolicitud } from '../../aplicacion/puertos/archivos.js';
import {
  ARCHIVO_MANIFIESTO, ErrorRespaldoSolicitudes, descifrar, nombreObjeto, sha256, verificarFirma,
  type ClavesRespaldoSolicitudes, type ManifiestoSolicitudes, type ObjetoInventario,
} from './respaldo-solicitudes.js';

/**
 * Restauración de la 003 (R-22, OP-302 y OP-303) en una base y un prefijo NUEVOS, con el tráfico cerrado. La puerta se crea CERRADA justo después de crear la base y antes de
 * restaurar ningún dato, y solo se abre al final tras conciliar y cotejar cada referencia contra su objeto: un fallo en cualquier punto deja una base que no arranca.
 */
export interface DestinoSolicitudes {
  readonly postgresMayor: number;
  crearBaseNueva(): Promise<void>;
  restaurar(volcado: Uint8Array): Promise<void>;
  cerrarPuerta(backupId: string): Promise<void>;
  estadoPuerta(): Promise<{ readonly estado: 'CERRADO' | 'ABIERTO'; readonly backupId: string } | null>;
  remapearClaves(prefijoOrigen: string, prefijoDestino: string): Promise<void>;
  /** Descarta los `PREPARANDO` inconclusos (y sus preparaciones) del corte y conserva las purgas para que la limpieza las reintente. */
  reconciliar(): Promise<{ preparandoDescartados: number; preparacionesDescartadas: number; purgasConservadas: number }>;
  /** Referencias `PREPARADO` y `CONFIRMADO` del destino. */
  referencias(): Promise<readonly ObjetoInventario[]>;
  /** Abre la puerta fijando el espacio Redis NUEVO que usarán todas las réplicas: la caché del origen no puede servir datos a la base restaurada. */
  abrirPuerta(espacioRedis: string): Promise<void>;
}

export type EtapaRestauracion = 'tras-crear' | 'tras-puerta' | 'tras-restaurar' | 'tras-objetos' | 'tras-reconciliar';
export interface OpcionesRestauracionSolicitudes {
  readonly directorio: string; readonly backupId: string; readonly claves: ClavesRespaldoSolicitudes; readonly destinoPostgres: DestinoSolicitudes;
  readonly almacenDestino: AlmacenArchivosSolicitud; readonly prefijoDestino: string; readonly postgresMayorOrigen: number; readonly migracionesEsperadas: readonly string[];
  readonly intervencion?: (etapa: EtapaRestauracion, copiados: number) => Promise<void> | void;
}
export interface ResultadoRestauracionSolicitudes {
  readonly backupId: string; readonly espacioRedis: string; readonly objetosRestaurados: number; readonly preparandoDescartados: number; readonly preparacionesDescartadas: number;
  readonly purgasConservadas: number; readonly objetosEnCuarentena: number;
}

/** Lee y verifica el manifiesto y las sumas de TODOS los artefactos antes de tocar ningún destino (OP-303). */
export async function verificarConjunto(o: Pick<OpcionesRestauracionSolicitudes, 'directorio' | 'backupId' | 'claves' | 'postgresMayorOrigen' | 'migracionesEsperadas'>):
  Promise<{ manifiesto: ManifiestoSolicitudes; volcado: Buffer; objetos: Map<string, Buffer> }> {
  const dir = join(o.directorio, o.backupId);
  let manifiesto: ManifiestoSolicitudes;
  let cifradoManifiesto: Buffer;
  try { cifradoManifiesto = await readFile(join(dir, ARCHIVO_MANIFIESTO)); } catch { throw new ErrorRespaldoSolicitudes('MANIFIESTO_AUSENTE', 'No se pudo leer el manifiesto del respaldo.'); }
  try { manifiesto = JSON.parse(descifrar(o.claves, o.backupId, ARCHIVO_MANIFIESTO, cifradoManifiesto).toString('utf8')) as ManifiestoSolicitudes; }
  catch { throw new ErrorRespaldoSolicitudes('MANIFIESTO_ALTERADO', 'El manifiesto está alterado o no pertenece a este respaldo.'); }
  if (!verificarFirma(o.claves, manifiesto)) throw new ErrorRespaldoSolicitudes('MANIFIESTO_ALTERADO', 'La firma del manifiesto no es válida.');
  if (manifiesto.backupId !== o.backupId) throw new ErrorRespaldoSolicitudes('PAREJA_INCOMPATIBLE', 'El manifiesto pertenece a otro respaldo.');
  if (manifiesto.estado !== 'COMPLETO') throw new ErrorRespaldoSolicitudes('RESPALDO_INCOMPLETO', 'Un respaldo INCOMPLETO no se puede restaurar.');
  if (manifiesto.versiones.postgresMayor !== o.postgresMayorOrigen) throw new ErrorRespaldoSolicitudes('VERSION_INCOMPATIBLE', 'La versión mayor de PostgreSQL del respaldo no coincide con la del destino.');
  const migraciones = manifiesto.versiones.migraciones;
  if (migraciones.length !== o.migracionesEsperadas.length || migraciones.some((m, i) => m !== o.migracionesEsperadas[i])) throw new ErrorRespaldoSolicitudes('VERSION_INCOMPATIBLE', 'Las migraciones del respaldo no coinciden con las de esta aplicación.');
  let cifradoVolcado: Buffer;
  try { cifradoVolcado = await readFile(join(dir, manifiesto.volcado.archivo)); } catch { throw new ErrorRespaldoSolicitudes('ARTEFACTO_AUSENTE', 'Falta el volcado del respaldo.'); }
  const volcado = descifrar(o.claves, o.backupId, manifiesto.volcado.archivo, cifradoVolcado);
  if (sha256(volcado) !== manifiesto.volcado.sha256 || volcado.length !== manifiesto.volcado.bytes) throw new ErrorRespaldoSolicitudes('ARTEFACTO_ALTERADO', 'El volcado no coincide con el manifiesto.');
  const objetos = new Map<string, Buffer>();
  for (const ref of manifiesto.objetos) {
    let cifradoObjeto: Buffer;
    try { cifradoObjeto = await readFile(join(dir, nombreObjeto(ref.clave))); } catch { throw new ErrorRespaldoSolicitudes('OBJETO_AUSENTE', 'Falta un objeto del respaldo.'); }
    const claro = descifrar(o.claves, o.backupId, nombreObjeto(ref.clave), cifradoObjeto);
    if (claro.length !== ref.bytes || sha256(claro) !== ref.sha256) throw new ErrorRespaldoSolicitudes('OBJETO_ALTERADO', 'Un objeto del respaldo no coincide con el manifiesto.');
    objetos.set(ref.clave, claro);
  }
  return { manifiesto, volcado, objetos };
}

/**
 * Una base nueva y un prefijo nuevo, locales y distintos del origen. Nunca la base de validación 003, ni 001 o 002, ni producción. Los destinos reales son
 * `ayacucho_003_restauracion_*`; los `ayacucho_003_test_*` solo se admiten si el llamador (las pruebas) lo pide de forma explícita.
 */
export function validarDestino003(d: { urlBase: string; urlOrigen: string; bucket: string; prefijo: string; bucketOrigen: string; prefijoOrigen: string; confirmo: string; permitirBasesDePrueba?: boolean }): void {
  const destino = URL.canParse(d.urlBase) ? new URL(d.urlBase) : undefined; const origen = URL.canParse(d.urlOrigen) ? new URL(d.urlOrigen) : undefined;
  const nombre = destino?.pathname.slice(1) ?? '';
  if (!destino || !origen || !['postgres:', 'postgresql:'].includes(destino.protocol) || destino.hostname !== '127.0.0.1') throw new ErrorRespaldoSolicitudes('DESTINO_NO_PERMITIDO', 'El destino debe ser PostgreSQL local.');
  const patron = d.permitirBasesDePrueba ? /^ayacucho_003_(restauracion|test)_[a-z0-9_]{4,60}$/ : /^ayacucho_003_restauracion_[a-z0-9_]{4,60}$/;
  if (!patron.test(nombre) || nombre === origen.pathname.slice(1) || /validacion|ayacucho_001|ayacucho_002|prod/i.test(nombre)) {
    throw new ErrorRespaldoSolicitudes('DESTINO_NO_PERMITIDO', 'La base de destino debe ser nueva (ayacucho_003_restauracion_*) y distinta del origen.');
  }
  if (d.confirmo !== nombre) throw new ErrorRespaldoSolicitudes('CONFIRMACION_REQUERIDA', 'Confirme el nombre exacto de la base de destino.');
  const prefijoPermitido = d.prefijo === 'solicitudes/' ? d.bucket !== d.bucketOrigen : /^pruebas\/[0-9a-f-]{36}\/solicitudes\/$/.test(d.prefijo);
  if (!prefijoPermitido || (d.bucket === d.bucketOrigen && d.prefijo === d.prefijoOrigen)) throw new ErrorRespaldoSolicitudes('DESTINO_NO_PERMITIDO', 'El bucket o prefijo de destino debe ser nuevo y distinto del origen.');
}

/**
 * Restaura en destinos nuevos con el tráfico cerrado (OP-302), concilia y valida. Una fila sin objeto no se publica (la restauración falla y la puerta sigue cerrada), un objeto sin
 * fila queda en cuarentena (no está referenciado, así que ninguna operación de la API puede servirlo, y se informa) y los `PREPARANDO` inconclusos se descartan.
 */
export async function restaurarSolicitudes(o: OpcionesRestauracionSolicitudes): Promise<ResultadoRestauracionSolicitudes> {
  const { manifiesto, volcado, objetos } = await verificarConjunto(o);
  if (o.destinoPostgres.postgresMayor !== manifiesto.versiones.postgresMayor) throw new ErrorRespaldoSolicitudes('VERSION_INCOMPATIBLE', 'El servidor de destino usa otra versión mayor de PostgreSQL.');
  const existentes = o.almacenDestino.listar()[Symbol.asyncIterator]();
  if (!(await existentes.next()).done) throw new ErrorRespaldoSolicitudes('DESTINO_NO_VACIO', 'El bucket o prefijo de destino ya contiene objetos.');
  // El volcado de origen no debe referirse a la puerta: un volcado así podría eliminarla o sobrescribirla.
  if (volcado.toString('utf8').toLowerCase().includes('restauracion_003')) throw new ErrorRespaldoSolicitudes('VOLCADO_CONTIENE_PUERTA', 'El volcado hace referencia a la puerta de restauración y no se restaura.');
  // La caché de lectura de la oferta pública (002) se indexa por revisión: un espacio Redis nuevo evita servir entradas del origen a la base restaurada.
  const espacioRedis = `ayacucho:003:restaurada-${o.backupId.slice(0, 8)}-${randomBytes(4).toString('hex')}`;
  if (espacioRedis === manifiesto.origen.espacioRedis) throw new ErrorRespaldoSolicitudes('ESPACIO_REDIS_REPETIDO', 'El espacio Redis nuevo debe ser distinto del origen.');
  await o.destinoPostgres.crearBaseNueva();
  await o.intervencion?.('tras-crear', 0);
  await o.destinoPostgres.cerrarPuerta(o.backupId);
  await o.intervencion?.('tras-puerta', 0);
  await o.destinoPostgres.restaurar(volcado);
  const puerta = await o.destinoPostgres.estadoPuerta();
  if (!puerta || puerta.estado !== 'CERRADO' || puerta.backupId !== o.backupId) throw new ErrorRespaldoSolicitudes('PUERTA_ALTERADA', 'La puerta de restauración no está cerrada tras restaurar el volcado.');
  await o.intervencion?.('tras-restaurar', 0);
  await o.destinoPostgres.remapearClaves(manifiesto.origen.prefijo, o.prefijoDestino);
  let copiados = 0;
  for (const ref of manifiesto.objetos) {
    const clave = o.prefijoDestino + ref.clave.slice(manifiesto.origen.prefijo.length);
    await o.almacenDestino.guardar(clave, objetos.get(ref.clave) as Buffer);
    copiados++;
    await o.intervencion?.('tras-objetos', copiados);
  }
  const reconciliacion = await o.destinoPostgres.reconciliar();
  await o.intervencion?.('tras-reconciliar', copiados);
  // Cotejo final de todas las referencias vigentes del destino contra su objeto, tamaño y SHA-256: una fila sin objeto no se publica.
  const esperadas = new Map(manifiesto.objetos.map(x => [o.prefijoDestino + x.clave.slice(manifiesto.origen.prefijo.length), x]));
  const referencias = await o.destinoPostgres.referencias();
  if (referencias.length !== esperadas.size) throw new ErrorRespaldoSolicitudes('REFERENCIAS_INCONSISTENTES', 'Las referencias restauradas no coinciden con el inventario del respaldo.');
  for (const r of referencias) {
    const esperada = esperadas.get(r.clave);
    if (!esperada || esperada.sha256 !== r.sha256 || esperada.bytes !== r.bytes || esperada.mime !== r.mime) throw new ErrorRespaldoSolicitudes('REFERENCIAS_INCONSISTENTES', 'Una referencia restaurada no coincide con el manifiesto.');
    let bytes: Uint8Array;
    try { bytes = await o.almacenDestino.leer(r.clave); } catch { throw new ErrorRespaldoSolicitudes('OBJETO_AUSENTE', 'Una referencia restaurada no tiene su objeto.'); }
    if (bytes.length !== r.bytes || sha256(bytes) !== r.sha256) throw new ErrorRespaldoSolicitudes('OBJETO_ALTERADO', 'Un objeto restaurado no coincide con su referencia.');
  }
  // Un objeto del destino sin fila que lo referencie queda en cuarentena: se cuenta y no se sirve nunca (la API solo entrega por fila).
  let cuarentena = 0;
  for await (const objeto of o.almacenDestino.listar()) if (!esperadas.has(objeto.clave)) cuarentena++;
  await o.destinoPostgres.abrirPuerta(espacioRedis);
  return { backupId: o.backupId, espacioRedis, objetosRestaurados: copiados, ...reconciliacion, objetosEnCuarentena: cuarentena };
}
