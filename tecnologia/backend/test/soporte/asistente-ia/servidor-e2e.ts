/**
 * Entorno de navegador de la validación 007 (T016). Solo para pruebas locales con datos ficticios:
 *   - base propia en el PostgreSQL desechable `wasimaki007-aislado` (se elimina al terminar);
 *   - composición `oferta-007` con intérprete SIMULADO (nunca Gemini, sin claves ni red externa);
 *   - origen HTTPS dedicado `https://localhost:8457` con el certificado local de validación, que reenvía `/api/v1` a la API y sirve la compilación web;
 *   - canal de control en loopback (`127.0.0.1:8458`, token por ejecución) para desactivar una clasificación durante CA-IA-06 y, en US2 (T025), fijar el
 *     modo del simulador, retener la interpretación en el proxy, restablecer el circuito, agotar el presupuesto y elegir la API servida: `007`,
 *     `deshabilitada` (oferta-007 sin intérprete) o `006` (composición anterior), todas sobre la misma base y sesiones.
 *
 * Entrada por entorno: `DATABASE_URL_007_PRUEBAS`, `E2E_007_CONTRASENA` (contraseña ficticia por ejecución), `E2E_007_CONTROL` (token del canal de control)
 * y `E2E_007_WEB` (carpeta de la compilación web). Escribe `LISTO` en la salida estándar cuando acepta conexiones y se cierra al cerrarse su entrada estándar.
 */
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer as crearHttp, request as pedirHttp, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as crearHttps } from 'node:https';
import type { AddressInfo } from 'node:net';
import { extname, resolve, sep } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import argon2 from 'argon2';
import { crearAplicacionCompleta006 } from '../../../src/composicion/aplicacion-006.js';
import { crearAplicacionCompleta007 } from '../../../src/composicion/aplicacion-007.js';
import { aplicarMigracion007 } from '../../../src/composicion/persistencia-007.js';
import { type InterpreteNecesidad007, SaturacionProveedor007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { crearDemostracion007 } from '../../../src/modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { baseAislada007, configuracion007, opcionesPrueba007, raizTecnologia007 } from './entorno.js';
import { catalogoFicticio007, sembrar007 } from './fixtures.js';
import { responderPorCatalogo007 } from './respuestas-simuladas.js';

export const origenE2e007 = 'https://localhost:8457';
export const puertoControl007 = 8458;
/** Descripción ficticia cuya interpretación simulada tarda 4 s (dentro del plazo de 5 s): permite cerrar sesión con la respuesta en vuelo. */
export const descripcionLenta007 = 'Revisar con calma las goteras del techo';
const demoraLentaMs = 4000;

const exigir = (nombre: string) => { const v = process.env[nombre]; if (!v) throw new Error(`Falta ${nombre}.`); return v; };
const contrasena = exigir('E2E_007_CONTRASENA');
const tokenControl = Buffer.from(exigir('E2E_007_CONTROL'));
const web = resolve(exigir('E2E_007_WEB'));
if (contrasena.length < 16 || tokenControl.length < 32) throw new Error('Credenciales de prueba demasiado cortas.');
if (!existsSync(resolve(web, 'index.html'))) throw new Error('Falta la compilación web de la 007.');
const tls = resolve(raizTecnologia007, '.local/tls');

/** Simulador local: respuestas por catálogo ficticio y un caso lento. Cuenta las llamadas para la evidencia. US2 fija un modo de fallo global. */
type ModoE2e = 'normal' | 'colgar' | 'fallo' | 'saturar' | 'invalida';
const modos: readonly ModoE2e[] = ['normal', 'colgar', 'fallo', 'saturar', 'invalida'];
let modo: ModoE2e = 'normal';
let llamadas = 0;
const interprete: InterpreteNecesidad007 = {
  cotaEntrada: texto => 128 + [...texto].length,
  async interpretar(texto, { signal, plazoMs }) {
    signal.throwIfAborted();
    llamadas++;
    if (modo === 'colgar') return new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason), { once: true }));
    if (modo === 'fallo') throw new Error('Fallo técnico simulado.');
    if (modo === 'saturar') throw new SaturacionProveedor007(null);
    if (modo === 'invalida') return { estado: 'PROPUESTA', sugerencias: [], accion: 'simulada' };
    if (texto === descripcionLenta007) {
      await esperar(Math.min(demoraLentaMs, plazoMs - 100), undefined, { signal });
      return { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Construcción' }] };
    }
    return responderPorCatalogo007(texto);
  },
};

const base = await baseAislada007();
let cerrarTodo = async () => { await base.cerrar(); };
try {
  await aplicarMigracion007(base.url);
  const datos = await sembrar007(base.url, await argon2.hash(contrasena, { type: argon2.argon2id }));
  const config = configuracion007(base.url, origenE2e007);
  const demostracion = randomUUID();
  // US1 recorre nueve combinaciones de navegador y ancho con las mismas cuentas ficticias: solo en este entorno se amplían los topes por cuenta y global.
  // Los valores D-704 de la demostración no cambian; cuotas y cortes se verifican en US2 (T024, T025).
  const limites = { minutoCuenta: 1000, minutoGlobal: 1000, diaCuenta: 1000, diaGlobal: 5000 };
  const aplicacion = await crearAplicacionCompleta007(config, { ...opcionesPrueba007, asistencia: { modo: 'simulada', demostracion, interprete, limites } });
  await crearDemostracion007(aplicacion.db, demostracion);
  await aplicacion.app.listen(0, '127.0.0.1');
  // D-706B: la misma base servida por oferta-007 deshabilitada y por la composición 006, para comprobar la retirada del panel con la marca desincronizada.
  const deshabilitada = await crearAplicacionCompleta007(config, { ...opcionesPrueba007, asistencia: { modo: 'deshabilitada' } });
  await deshabilitada.app.listen(0, '127.0.0.1');
  const anterior = await crearAplicacionCompleta006(config, opcionesPrueba007);
  await anterior.app.listen(0, '127.0.0.1');
  const puerto = (a: typeof aplicacion | typeof anterior) => (a.app.getHttpServer().address() as AddressInfo).port;
  const puertos = { '007': puerto(aplicacion), deshabilitada: puerto(deshabilitada), '006': puerto(anterior) } as const;
  let destino: keyof typeof puertos = '007';
  let retenerInterpretacion = false;
  const retenidas = new Set<ServerResponse>();

  const tipos: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
  const servirWeb = (req: IncomingMessage, res: ServerResponse) => {
    const ruta = decodeURIComponent(new URL(req.url ?? '/', origenE2e007).pathname);
    const candidato = resolve(web, '.' + ruta);
    const archivo = candidato.startsWith(web + sep) && existsSync(candidato) && statSync(candidato).isFile() ? candidato : resolve(web, 'index.html');
    res.writeHead(200, { 'Content-Type': tipos[extname(archivo)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    createReadStream(archivo).pipe(res);
  };
  const reenviarApi = (req: IncomingMessage, res: ServerResponse) => {
    if (retenerInterpretacion && req.method === 'POST' && (req.url ?? '').startsWith('/api/v1/busquedas/interpretacion')) {
      // Red o servidor que no responden: la petición queda abierta hasta que el navegador la cancele.
      retenidas.add(res); res.on('close', () => retenidas.delete(res)); req.resume(); return;
    }
    const salida = pedirHttp({ host: '127.0.0.1', port: puertos[destino], method: req.method, path: req.url,
      headers: { ...req.headers, 'x-forwarded-proto': 'https', 'x-forwarded-for': req.socket.remoteAddress ?? '127.0.0.1' } }, respuesta => {
      res.writeHead(respuesta.statusCode ?? 502, respuesta.headers);
      respuesta.pipe(res);
    });
    salida.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(salida);
  };
  const https = crearHttps({ key: readFileSync(resolve(tls, 'localhost.key')), cert: readFileSync(resolve(tls, 'localhost.crt')) }, (req, res) => {
    if ((req.url ?? '').startsWith('/api/v1/') || req.url === '/api/v1') reenviarApi(req, res); else servirWeb(req, res);
  });
  await new Promise<void>((ok, no) => { https.once('error', no); https.listen(8457, '127.0.0.1', ok); });

  // Canal de control: solo loopback, token por ejecución, una única operación sobre el catálogo ficticio.
  const autorizado = (req: IncomingMessage) => {
    const recibido = Buffer.from((req.headers.authorization ?? '').replace(/^Bearer /, ''));
    return recibido.length === tokenControl.length && timingSafeEqual(recibido, tokenControl);
  };
  const ficticias = new Set<string>(Object.values(catalogoFicticio007));
  const control = crearHttp(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (!autorizado(req)) { res.writeHead(401).end(); return; }
      if (req.method === 'GET' && url.pathname === '/estado') {
        const [demo] = await aplicacion.db.query(`SELECT intentos, fallos_consecutivos AS fallos, pausa_hasta IS NOT NULL AS protegido
          FROM catalogo_asistencia_demostraciones WHERE id=$1`, [demostracion]) as unknown[];
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ llamadas, modo, destino, retenerInterpretacion, demo })); return;
      }
      const valor = url.searchParams.get('valor') ?? '';
      if (req.method === 'POST' && url.pathname === '/modo' && (modos as readonly string[]).includes(valor)) { modo = valor as ModoE2e; res.writeHead(204).end(); return; }
      if (req.method === 'POST' && url.pathname === '/destino' && Object.hasOwn(puertos, valor)) { destino = valor as keyof typeof puertos; res.writeHead(204).end(); return; }
      if (req.method === 'POST' && url.pathname === '/retener' && ['si', 'no'].includes(valor)) {
        retenerInterpretacion = valor === 'si';
        if (!retenerInterpretacion) for (const r of retenidas) r.destroy();
        res.writeHead(204).end(); return;
      }
      if (req.method === 'POST' && url.pathname === '/presupuesto' && ['agotar', 'restaurar'].includes(valor)) {
        await aplicacion.db.query('UPDATE catalogo_asistencia_demostraciones SET intentos=$2 WHERE id=$1', [demostracion, valor === 'agotar' ? 3000 : 0]);
        res.writeHead(204).end(); return;
      }
      if (req.method === 'POST' && url.pathname === '/restablecer') {
        // Estado inicial de US2 en la base desechable: simulador normal, API 007, circuito abierto y presupuesto disponible.
        modo = 'normal'; destino = '007'; retenerInterpretacion = false; for (const r of retenidas) r.destroy();
        await aplicacion.db.query(`UPDATE catalogo_asistencia_demostraciones SET intentos=0, coste=0, fallos_consecutivos=0, pausa_hasta=NULL,
          concesion_intento=NULL, concesion_hasta=NULL WHERE id=$1`, [demostracion]);
        res.writeHead(204).end(); return;
      }
      const id = url.searchParams.get('id') ?? '';
      if (req.method === 'POST' && (url.pathname === '/desactivar' || url.pathname === '/activar') && ficticias.has(id)) {
        const activa = url.pathname === '/activar';
        await aplicacion.db.transaction(async m => {
          await m.query('SELECT revision FROM catalogo_revision_oferta WHERE unica FOR UPDATE');
          await m.query('UPDATE catalogo_clasificaciones SET activa=$2 WHERE id=$1', [id, activa]);
          await m.query('UPDATE catalogo_revision_oferta SET revision=revision+1 WHERE unica');
        });
        res.writeHead(204).end(); return;
      }
      res.writeHead(404).end();
    } catch { res.writeHead(500).end(); }
  });
  await new Promise<void>((ok, no) => { control.once('error', no); control.listen(puertoControl007, '127.0.0.1', ok); });

  cerrarTodo = async () => {
    await new Promise<void>(ok => control.close(() => ok()));
    https.closeAllConnections(); await new Promise<void>(ok => https.close(() => ok()));
    for (const a of [aplicacion, deshabilitada, anterior]) await a.app.close().catch(() => undefined);
    await base.cerrar();
  };
  process.stdout.write(`LISTO ${JSON.stringify({ cuentas: { cliente: datos.cliente.correo, doble: datos.doble.correo, prestador: datos.prestador.correo }, clasificaciones: catalogoFicticio007 })}\n`);
} catch (error) {
  await cerrarTodo().catch(() => undefined);
  throw error;
}

let cerrando = false;
const terminar = () => { if (cerrando) return; cerrando = true; void cerrarTodo().finally(() => process.exit(0)); };
process.stdin.on('end', terminar); process.stdin.on('close', terminar); process.stdin.resume();
process.on('SIGINT', terminar); process.on('SIGTERM', terminar);
