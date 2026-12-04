import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { crearAplicacionCompleta004 } from '../../../src/composicion/aplicacion-004.js';
import type { crearAplicacionCompleta005 } from '../../../src/composicion/aplicacion-005.js';
import { aplicarMigraciones003 } from '../../../src/composicion/migraciones-003.js';
import { almacenamientoAislado003 } from '../solicitudes-cotizaciones/almacenamiento.js';
import { baseAislada003 } from '../solicitudes-cotizaciones/postgres.js';
import { almacenEnMemoria003, configuracionDePrueba003 } from '../solicitudes-cotizaciones/entorno.js';
import { iniciarSesion003, sembrarDatos003, type CuentaFicticia, type Datos003, type PrestadorFicticio } from '../solicitudes-cotizaciones/datos.js';
import { SolicitudesS3 } from '../../../src/modulos/solicitudes/infraestructura/archivos/solicitudes-s3.js';
import { cuerpoDefinitiva, cuerpoEstimada, cuerpoPublicable } from '../solicitudes-cotizaciones/entorno-http.js';

/** Reloj controlable: la aplicación y las pruebas comparten la misma hora, así el plazo y el vencimiento no dependen de esperas reales. */
export interface RelojControlable { readonly ahora: () => Date; avanzar(milisegundos: number): void; fijar(instante: Date): void }
export function relojControlable(inicio: Date = new Date()): RelojControlable {
  let t = inicio.getTime();
  return { ahora: () => new Date(t), avanzar: ms => { t += ms; }, fijar: d => { t = d.getTime(); } };
}
export const hora = 3_600_000;

export interface OpcionesMontaje004 {
  /** Reloj de toda la aplicación. Por omisión, el del sistema. */
  readonly reloj?: RelojControlable;
  /** Plazo de confirmación en horas (1 a 24). */
  readonly plazoHoras?: number;
  /** Composición que arranca (005 la sustituye por la de 71 operaciones). Por omisión, la de la 004. */
  readonly crear?: typeof crearAplicacionCompleta005;
  /** Opciones de Seguimiento (005): límite de observaciones abiertas. */
  readonly seguimiento?: { readonly limiteDeAbiertas?: number };
  /** Procesos de envío de correo (001 y 006). Por omisión no arrancan: cada prueba los ejecuta de forma controlada. */
  readonly worker?: boolean;
}

/**
 * Aplicación real (Nest + PostgreSQL + Garage) con las 65 operaciones (71 si se indica `crear`, 005) sobre una base descartable `ayacucho_003_test_*` y un prefijo propio de pruebas en el bucket.
 * Datos ficticios deterministas sembrados con el registro real de cuentas. No toca la base de validación ni ninguna base preexistente.
 */
export async function montar004(opciones: OpcionesMontaje004 = {}) {
  const base = await baseAislada003(); await aplicarMigraciones003(base.url);
  const garage = await almacenamientoAislado003();
  const almacen = new SolicitudesS3(garage.cliente, garage.bucket, garage.prefijo);
  const config = await configuracionDePrueba003(base.url);
  const reloj = opciones.reloj;
  const ahora = reloj?.ahora;
  let app: Awaited<ReturnType<typeof crearAplicacionCompleta005>> | undefined;
  const cerrar = async () => {
    try { await app?.app.close(); } finally { try { await garage.cerrar(); } finally { await base.cerrar(); } }
  };
  try {
    const crear = opciones.crear ?? crearAplicacionCompleta004 as unknown as typeof crearAplicacionCompleta005;
    app = await crear(config, { prestadores: { almacen: almacenEnMemoria003() }, solicitudes: { almacen, ...(ahora ? { ahora } : {}) },
      contrataciones: { ...(ahora ? { ahora } : {}), ...(opciones.plazoHoras === undefined ? {} : { plazoHoras: opciones.plazoHoras }) },
      ...(opciones.crear ? { seguimiento: { ...(ahora ? { ahora } : {}), ...opciones.seguimiento } } : {}), worker: opciones.worker ?? false });
    const datos: Datos003 = await sembrarDatos003(app, config.origen);
    const http = request(app.app.getHttpServer());
    const tokens = new Map<string, string>();
    const token = async (c: CuentaFicticia) => { let t = tokens.get(c.correo); if (!t) { t = await iniciarSesion003(app!, config.origen, c); tokens.set(c.correo, t); } return t; };
    const escritura = (t: request.Test, tk?: string, clave?: string) => { if (tk) t.set('Authorization', `Bearer ${tk}`); return t.set('Origin', config.origen).set('Idempotency-Key', clave ?? randomUUID()); };
    const lectura = (t: request.Test, tk?: string) => { if (tk) t.set('Authorization', `Bearer ${tk}`); return t; };
    const api = '/api/v1/solicitudes'; const con = '/api/v1/contrataciones';
    return {
      app, db: app.db, http, datos, config, base, cerrar, token, reloj,
      // Solicitudes y cotizaciones (003).
      crear: (tk: string | undefined, cuerpo: object, clave?: string) => escritura(http.post(api), tk, clave).send(cuerpo),
      publicar: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(http.post(`${api}/${id}/publicacion`), tk, clave).send(cuerpo),
      editar: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(http.patch(`${api}/${id}`), tk, clave).send(cuerpo),
      cerrarSolicitud: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(http.post(`${api}/${id}/cierre`), tk, clave).send(cuerpo),
      solicitud: (tk: string | undefined, id: string) => lectura(http.get(`${api}/${id}`), tk),
      solicitudes: (tk: string | undefined, consulta = '') => lectura(http.get(`${api}${consulta}`), tk),
      cotizar: (tk: string | undefined, solicitudId: string, cuerpo: object, clave?: string) => escritura(http.post(`${api}/${solicitudId}/cotizaciones`), tk, clave).send(cuerpo),
      actualizarCotizacion: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(http.post(`/api/v1/cotizaciones/${id}/versiones`), tk, clave).send(cuerpo),
      retirarCotizacion: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(http.post(`/api/v1/cotizaciones/${id}/retiro`), tk, clave).send(cuerpo),
      cotizacion: (tk: string | undefined, id: string) => lectura(http.get(`/api/v1/cotizaciones/${id}`), tk),
      misCotizaciones: (tk: string | undefined, consulta = '') => lectura(http.get(`/api/v1/cotizaciones${consulta}`), tk),
      cotizacionesDe: (tk: string | undefined, solicitudId: string, consulta = '') => lectura(http.get(`${api}/${solicitudId}/cotizaciones${consulta}`), tk),
      // Contratación (004).
      elegir: (tk: string | undefined, cuerpo: object, clave?: string) => escritura(http.post(`${con}/aceptaciones`), tk, clave).send(cuerpo),
      confirmar: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(http.post(`${con}/${id}/confirmacion`), tk, clave).send(cuerpo),
      rechazar: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(http.post(`${con}/${id}/rechazo`), tk, clave).send(cuerpo),
      retirar: (tk: string | undefined, id: string, cuerpo: object, clave?: string) => escritura(http.post(`${con}/${id}/retiro`), tk, clave).send(cuerpo),
      contrataciones: (tk: string | undefined, consulta = '') => lectura(http.get(`${con}${consulta}`), tk),
      contratacion: (tk: string | undefined, id: string) => lectura(http.get(`${con}/${id}`), tk),
      historial: (tk: string | undefined, id: string, consulta = '') => lectura(http.get(`${con}/${id}/historial${consulta}`), tk),
      /** Ejecuta una pasada del proceso de vencimiento (sin esperar al temporizador). */
      vencer: () => app!.app.get(CONTRATACIONES_004).vencerPendientes(),
    };
  } catch (error) { await cerrar(); throw error; }
}
export type Entorno004 = Awaited<ReturnType<typeof montar004>>;
import { CONTRATACIONES_004 } from '../../../src/composicion/contrataciones-004.js';

type NombrePrestador = keyof Datos003['prestadores'];
export interface CotizacionDelEscenario { readonly cotizacionId: string; readonly version: number; readonly prestador: PrestadorFicticio; readonly token: string; readonly cuerpo: Record<string, unknown> }
export interface Escenario004 {
  readonly clienteToken: string;
  readonly cliente: CuentaFicticia;
  readonly solicitudId: string;
  readonly versionTrabajo: number;
  readonly version: number;
  readonly cotizaciones: Readonly<Partial<Record<NombrePrestador, CotizacionDelEscenario>>>;
}
export interface OpcionesEscenario {
  /** Prestadores que cotizan, con el cuerpo de su cotización. Por omisión, Ana con una definitiva. */
  readonly cotizan?: Readonly<Partial<Record<NombrePrestador, 'DEFINITIVA' | 'ESTIMADA' | Record<string, unknown>>>>;
  readonly cliente?: 'clienteUno' | 'clienteDos';
}

/**
 * Constructor de escenarios: un cliente, una solicitud `ABIERTA` y las cotizaciones indicadas, creados con la API real (nada se inserta a mano en la base).
 * Cada escenario usa solicitudes nuevas: no comparte filas con otros, así que las pruebas no necesitan limpiar entre sí.
 */
export async function escenario004(e: Entorno004, opciones: OpcionesEscenario = {}): Promise<Escenario004> {
  const cliente = e.datos.clientes[opciones.cliente ?? 'clienteUno'];
  const clienteToken = await e.token(cliente);
  const creada = await e.crear(clienteToken, cuerpoPublicable({ datos: e.datos } as never, { categoriaId: e.datos.categorias.A })).expect(201);
  const publicada = await e.publicar(clienteToken, creada.body.solicitudId, { version: creada.body.version }).expect(200);
  const solicitudId = publicada.body.solicitudId as string; const versionTrabajo = publicada.body.versionTrabajo as number;
  const cotizaciones: Partial<Record<NombrePrestador, CotizacionDelEscenario>> = {};
  for (const [nombre, forma] of Object.entries(opciones.cotizan ?? { ana: 'DEFINITIVA' }) as [NombrePrestador, 'DEFINITIVA' | 'ESTIMADA' | Record<string, unknown>][]) {
    const prestador = e.datos.prestadores[nombre]; const tk = await e.token(prestador);
    const cuerpo = typeof forma === 'object' ? { ...cuerpoDefinitiva(versionTrabajo), ...forma } : forma === 'ESTIMADA' ? cuerpoEstimada(versionTrabajo) : cuerpoDefinitiva(versionTrabajo);
    const r = await e.cotizar(tk, solicitudId, cuerpo).expect(201);
    cotizaciones[nombre] = { cotizacionId: r.body.cotizacionId, version: r.body.version, prestador, token: tk, cuerpo };
  }
  return { clienteToken, cliente, solicitudId, versionTrabajo, version: publicada.body.version as number, cotizaciones };
}

/** Elige la cotización de un prestador del escenario. Devuelve la respuesta HTTP. */
export const elegirDe = (e: Entorno004, s: Escenario004, quien: NombrePrestador, clave?: string) => {
  const c = s.cotizaciones[quien]!;
  return e.elegir(s.clienteToken, { cotizacionId: c.cotizacionId, versionCotizacion: c.version }, clave);
};
