import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { inventarioOpenApi, type DocumentoOpenApi } from './componer-openapi.js';

/**
 * Documentación interactiva de la API (Swagger UI) para desarrollo y demostración académica.
 *
 * - Está APAGADA por omisión. Solo se enciende con `API_DOCS=true` y nunca en producción (`NODE_ENV=production` hace fallar el arranque).
 * - Muestra el MISMO contrato con el que la API valida las peticiones: no define operaciones propias ni modifica el contrato. Solo cambia la etiqueta de cada
 *   operación por la de su funcionalidad (001 a 006, y 007 en `oferta-007`), para que la interfaz presente un grupo por funcionalidad; la etiqueta original queda en `x-etiquetas-originales`.
 * - Las rutas viven bajo `/api/v1/`, el único prefijo que el proxy HTTPS de validación reenvía a la API (`/api/v1/docs` y `/api/v1/openapi.json`).
 * - Los recursos de Swagger UI salen de `swagger-ui-dist` (dependencia de desarrollo), sin CDN y sin scripts en línea, con una CSP estricta.
 * - No persiste credenciales: el token del botón «Authorize» vive solo en la memoria de la pestaña.
 */
export const RUTA_DOCUMENTACION = '/api/v1/docs';
export const RUTA_OPENAPI = '/api/v1/openapi.json';

export const funcionalidadesDocumentadas = [
  { id: '001', nombre: 'Usuarios y acceso', detalle: 'Registro, sesión, recuperación de acceso, perfil, correo, contraseña y fotografía. RF01–RF05 (HU01, HU02).' },
  { id: '002', nombre: 'Prestadores y catálogo', detalle: 'Perfil profesional y portafolio, servicios, búsqueda pública y categorías. RF06, RF08–RF10, RF39 (HU03, HU04, HU05, HU25).' },
  { id: '003', nombre: 'Solicitudes y cotizaciones', detalle: 'Solicitudes de trabajo, cotizaciones, comparación y selección. RF12–RF14, RF17–RF19 (HU07, HU08, HU10, HU11).' },
  { id: '004', nombre: 'Contratación', detalle: 'Elección de la cotización, confirmación del prestador y vencimiento. RF20–RF22, RF26 (HU12, HU13).' },
  { id: '005', nombre: 'Finalización y conformidad', detalle: 'Cierre del trabajo y conformidad del cliente. RF30–RF32 (HU18, HU19).' },
  { id: '006', nombre: 'Notificaciones', detalle: 'Bandeja de avisos, resumen de la campana y marca de lectura. RF35 (HU22).' },
  { id: '007', nombre: 'Asistente de búsqueda', detalle: 'Interpretación asistida de la necesidad y confirmación de criterios del catálogo. RF11 (HU06). Solo en la composición oferta-007.' },
] as const;

const etiquetaDe = (id: string) => {
  const f = funcionalidadesDocumentadas.find(x => x.id === id);
  if (!f) throw new Error(`Funcionalidad documentada desconocida: ${id}.`);
  return `${f.id} · ${f.nombre}`;
};

/** `API_DOCS=true` enciende la documentación; en producción es un error de configuración, no una opción. */
export function documentacionHabilitada(env: NodeJS.ProcessEnv): boolean {
  if (env['API_DOCS'] !== 'true') return false;
  if (env['NODE_ENV'] === 'production') throw new Error('La documentación interactiva de la API no puede habilitarse en producción.');
  return true;
}

const descripcion = (operaciones: number, alcance: string) => [
  `Documentación **interactiva** de las ${operaciones} operaciones REST de la composición en ejecución (funcionalidades ${alcance} de WasiMaki). Es una herramienta de desarrollo y de demostración académica: use solo datos ficticios.`,
  '',
  '**Cómo probar una operación protegida.** 1) Ejecute `POST /sesiones` (001) con una cuenta ficticia de validación. 2) Copie el valor de `tokenAcceso` de la respuesta. 3) Pulse **Authorize**, pegue el token en `bearerAuth` y confirme. Las operaciones con candado ya llevarán el encabezado `Authorization: Bearer …`.',
  '',
  '**Operaciones públicas** (sin candado): `GET /salud`, `GET /categorias`, `GET /servicios`, `GET /prestadores`, entre otras. Una operación protegida sin token responde `401`.',
  '',
  '**Cookie y CSRF.** La renovación de sesión usa la cookie `__Secure-renovacion` y el encabezado `X-CSRF-Token`; esas operaciones se prueban mejor desde la aplicación web.',
  '',
  'El contrato es el mismo con el que el servidor valida cada petición; esta página no añade ni cambia operaciones.',
].join('\n');

/**
 * Vista del contrato para Swagger UI. Respeta cada operación, esquema y referencia; solo sustituye `tags` por la etiqueta de su funcionalidad.
 * Falla si alguna operación no tiene funcionalidad conocida: no se publica una operación sin clasificar.
 */
export function prepararDocumentoSwagger(contrato: DocumentoOpenApi, funcionalidadPorOperacion: ReadonlyMap<string, string>): DocumentoOpenApi {
  const documento = structuredClone(contrato) as DocumentoOpenApi & { info?: Record<string, unknown> };
  const usadas = new Set<string>();
  for (const { operacion } of inventarioOpenApi(documento)) {
    const funcionalidad = funcionalidadPorOperacion.get(operacion.operationId);
    if (!funcionalidad) throw new Error(`La operación ${operacion.operationId} no tiene funcionalidad documentada.`);
    const originales = operacion['tags'];
    if (Array.isArray(originales) && originales.length) operacion['x-etiquetas-originales'] = originales;
    operacion['tags'] = [etiquetaDe(funcionalidad)];
    usadas.add(funcionalidad);
  }
  documento.tags = funcionalidadesDocumentadas.filter(f => usadas.has(f.id)).map(f => ({ name: etiquetaDe(f.id), description: f.detalle }));
  // El alcance es el de la composición: 001 a 006 sin la 007 (como antes) y 001 a 007 con `oferta-007`.
  const alcance = usadas.has('007') ? '001 a 007' : '001 a 006';
  documento.info = { title: `WasiMaki · API REST (funcionalidades ${alcance})`, version: 'MVP', description: descripcion(inventarioOpenApi(documento).length, alcance) };
  documento.servers = [{ url: '/api/v1', description: 'Mismo origen HTTPS de la aplicación.' }];
  return documento;
}

const pagina = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>WasiMaki · API REST</title>
<link rel="stylesheet" href="${RUTA_DOCUMENTACION}/swagger-ui.css"><link rel="icon" href="${RUTA_DOCUMENTACION}/favicon-32x32.png"></head>
<body><main id="swagger-ui"></main>
<script src="${RUTA_DOCUMENTACION}/swagger-ui-bundle.js"></script><script src="${RUTA_DOCUMENTACION}/iniciar.js"></script></body></html>`;

const iniciar = `window.ui = SwaggerUIBundle({
  url: '${RUTA_OPENAPI}', dom_id: '#swagger-ui', deepLinking: true, docExpansion: 'none', filter: true, displayRequestDuration: true,
  persistAuthorization: false, tryItOutEnabled: false, presets: [SwaggerUIBundle.presets.apis], layout: 'BaseLayout',
});`;

const politica = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const recursos = new Map([
  ['swagger-ui.css', 'text/css; charset=utf-8'], ['swagger-ui-bundle.js', 'text/javascript; charset=utf-8'], ['favicon-32x32.png', 'image/png'],
]);

/** Contrato que se publicará: el compuesto de la oferta o, en la composición base, el archivo de la 001. */
export async function documentoDeLaApi(contrato: DocumentoOpenApi | string, funcionalidadPorOperacion?: ReadonlyMap<string, string>): Promise<DocumentoOpenApi> {
  const documento: DocumentoOpenApi = typeof contrato === 'string' ? JSON.parse(await readFile(contrato, 'utf8')) : contrato;
  const origen = funcionalidadPorOperacion ?? new Map(inventarioOpenApi(documento).map(({ operacion }) => [operacion.operationId, '001'] as const));
  return prepararDocumentoSwagger(documento, origen);
}

/** Debe llamarse ANTES de `configurarApi`: sus rutas se atienden aquí y no llegan al contrato, a la sesión ni al router de Nest. */
export async function montarDocumentacionApi(app: INestApplication, documento: DocumentoOpenApi): Promise<void> {
  const carpeta = dirname(createRequire(import.meta.url).resolve('swagger-ui-dist/package.json'));
  const cuerpoOpenApi = JSON.stringify(documento);
  const estaticos = new Map<string, Buffer>();
  for (const nombre of recursos.keys()) estaticos.set(nombre, await readFile(resolve(carpeta, nombre)));
  const responder = (res: Response, tipo: string, cuerpo: string | Buffer, csp: boolean) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    if (csp) res.setHeader('Content-Security-Policy', politica);
    res.status(200).type(tipo).send(cuerpo);
  };
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const ruta = req.path.replace(/\/+$/, '');
    if (ruta === RUTA_OPENAPI) return responder(res, 'application/json; charset=utf-8', cuerpoOpenApi, false);
    if (ruta === RUTA_DOCUMENTACION) return responder(res, 'text/html; charset=utf-8', pagina, true);
    if (!ruta.startsWith(`${RUTA_DOCUMENTACION}/`)) return next();
    const nombre = ruta.slice(RUTA_DOCUMENTACION.length + 1);
    if (nombre === 'iniciar.js') return responder(res, 'text/javascript; charset=utf-8', iniciar, true);
    const contenido = estaticos.get(nombre);
    return contenido ? responder(res, recursos.get(nombre)!, contenido, true) : next();
  });
}
