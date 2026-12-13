import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export type EtapaFallo = 'http.respuesta' | 'db.disponibilidad' | 'db.conexion' | 'db.inicio' | 'db.configuracion' | 'db.trabajo' | 'db.commit' | 'db.rollback' | 'db.liberacion' | 'recuperacion.consulta' | 'contrasena.hash' | 'catalogo.inicializacion' | 'catalogo.disponibilidad' | 'catalogo.integridad' | 'idempotencia.clave' | 'outbox.cifrado' | 'almacenamiento.objeto'
  | 'registro.politica' | 'registro.hash' | 'registro.fotografia' | 'registro.persistencia';
type Condicion = 'excepcion' | 'no_inicializada' | 'modificado' | 'clave_no_disponible';
type Registrar = (linea: string) => void;
interface Contexto { peticionId: string; metodo: string; ruta: string; registrar: Registrar }
const contexto = new AsyncLocalStorage<Contexto>();
const clases = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'QueryFailedError', 'AggregateError', 'ErrorAplicacion',
  // Nombres fijos de excepciones del SDK S3 y de cancelación: identifican la causa sin mensaje ni metadatos de la petición.
  'AbortError', 'TimeoutError', 'S3ServiceException', 'NoSuchBucket', 'NoSuchKey', 'AccessDenied', 'InvalidAccessKeyId', 'SignatureDoesNotMatch',
  'AuthorizationHeaderMalformed', 'InvalidBucketName', 'PermanentRedirect', 'NotImplemented', 'InvalidRequest', 'RequestTimeTooSkewed', 'ServiceUnavailable', 'SlowDown', 'Unknown']);
const codigos = new Set(['55P03', '40P01', '57014', '40001', '53300', '08000', '08001', '08003', '08006', '08007', '08P01', '23505', '23503', '23514', '23502', '25P02', '42P01', 'P0001', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ENOMEM', 'ENOENT', 'EACCES', 'EIO', 'EMFILE', 'ENOSPC',
  // SQLSTATE de permisos, esquema, tipos y servidor que antes se reducían a no_disponible.
  '42501', '42703', '42883', '42804', '42601', '42P10', '22P02', '22001', '22003', '22007', '22021', '23P01', '25006', '25P03', '3D000', '28000', '28P01', '0A000', '53100', '53200', '57P01', '57P03', 'XX000',
  // Red y TLS de dependencias externas (S3, SMTP).
  'ENOTFOUND', 'EAI_AGAIN', 'ECONNABORTED', 'EHOSTUNREACH', 'ENETUNREACH', 'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'ERR_TLS_CERT_ALTNAME_INVALID',
  // Códigos contractuales de ErrorAplicacion 5xx: distinguen un 503 propio de un código ajeno desconocido.
  'DEPENDENCIA_NO_DISPONIBLE']);
// Solo nombres estáticos de código propio, sin nombres de funciones ni rutas absolutas.
const archivos = ['unidad-de-trabajo.ts', 'unidad-de-trabajo.js', 'idempotencia.ts', 'idempotencia.js', 'consumir-recuperacion.ts', 'consumir-recuperacion.js', 'repositorio-recuperaciones.ts', 'repositorio-recuperaciones.js', 'argon2id.ts', 'argon2id.js', 'catalogo-contrasenas.ts', 'catalogo-contrasenas.js', 'outbox.ts', 'outbox.js', 'configurar-api.ts', 'configurar-api.js',
  'registrar-cuenta.ts', 'registrar-cuenta.js', 'politica-contrasena.ts', 'politica-contrasena.js', 'repositorio-cuentas.ts', 'repositorio-cuentas.js', 'fotografias-s3.ts', 'fotografias-s3.js'];
function stderr(linea: string): void { process.stderr.write(linea + '\n'); }
/** patron procede exclusivamente de las rutas compiladas del contrato, nunca de req.url. */
export function conDiagnostico<T>(metodo: string, patron: string | undefined, registrar: Registrar | undefined, trabajo: () => T): T {
  return contexto.run({ peticionId: randomUUID(), metodo: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].includes(metodo) ? metodo : 'OTRO', ruta: patron?.replace(/\{[^}]+\}/g, ':redactado') ?? 'ruta_no_catalogada', registrar: registrar ?? stderr }, trabajo);
}
function resumen(error: unknown) {
  try {
    const e = error as { name?: unknown; code?: unknown; codigo?: unknown; http?: unknown; driverError?: { code?: unknown }; $metadata?: { httpStatusCode?: unknown }; stack?: unknown } | undefined;
    const codigo = e?.driverError?.code ?? e?.code ?? (e?.name === 'ErrorAplicacion' ? e.codigo : undefined);
    const estado = e?.$metadata?.httpStatusCode ?? (e?.name === 'ErrorAplicacion' ? e.http : undefined);
    const origenes: { archivo: string; linea: number; columna: number }[] = [];
    if (error instanceof Error && typeof e?.stack === 'string') {
      for (const linea of e.stack.split('\n').slice(1)) {
        const normal = linea.replaceAll('\\', '/');
        for (const archivo of archivos) {
          const indice = normal.lastIndexOf('/' + archivo + ':');
          if (indice < 0) continue;
          const posicion = /^(\d{1,6}):(\d{1,6})(?:\)|$)/.exec(normal.slice(indice + archivo.length + 2));
          if (posicion && origenes.length < 5) origenes.push({ archivo, linea: Number(posicion[1]), columna: Number(posicion[2]) });
        }
      }
    }
    const base = { clase: typeof e?.name === 'string' && clases.has(e.name) ? e.name : 'otra', codigo: typeof codigo === 'string' && codigos.has(codigo) ? codigo : 'no_disponible', origenes };
    return typeof estado === 'number' && Number.isInteger(estado) && estado >= 100 && estado <= 599 ? { ...base, estadoHttp: estado } : base;
  } catch { return { clase: 'otra', codigo: 'no_disponible', origenes: [] }; }
}
/** Nunca serializar Error, message, stack, SQL, parámetros, credenciales ni objetos HTTP. */
export function registrarFallo(etapa: EtapaFallo, error?: unknown, condicion: Condicion = 'excepcion'): void {
  const actual = contexto.getStore();
  const linea = JSON.stringify({ evento: 'fallo_interno', fecha: new Date().toISOString(), peticionId: actual?.peticionId ?? randomUUID(), metodo: actual?.metodo ?? 'INTERNO', ruta: actual?.ruta ?? 'operacion_interna', etapa, condicion, excepcion: resumen(error) });
  try { (actual?.registrar ?? stderr)(linea); }
  catch { try { stderr(linea); } catch { /* Un colector caído no cambia la transacción ni la respuesta. */ } }
}
/**
 * Decora un puerto para que cada fallo interno (excepción ajena o ErrorAplicacion ≥ 500) quede registrado con la etapa fija indicada
 * antes de propagarse sin cambios. Se aplica en composición para no acoplar la capa de aplicación a la infraestructura.
 */
export function trazarEtapa<T extends object>(puerto: T, etapa: EtapaFallo): T {
  const anotar = (error: unknown) => {
    const e = error as { name?: unknown; http?: unknown } | undefined;
    if (!(e?.name === 'ErrorAplicacion' && typeof e.http === 'number' && e.http < 500)) registrarFallo(etapa, error);
  };
  return new Proxy(puerto, {
    get(objetivo, nombre) {
      const valor: unknown = Reflect.get(objetivo, nombre, objetivo);
      if (typeof valor !== 'function') return valor;
      return (...argumentos: unknown[]) => {
        try {
          const resultado: unknown = valor.apply(objetivo, argumentos);
          return resultado instanceof Promise ? resultado.catch((error: unknown) => { anotar(error); throw error; }) : resultado;
        } catch (error) { anotar(error); throw error; }
      };
    },
  });
}
