/**
 * T036 · Evidencias y trazas seguras de la validación 007 en navegador.
 *
 * Los reportes de Playwright pueden copiar texto de la página (instantánea ARIA de `error-context.md`), mensajes de aserción con valores recibidos o
 * esperados y cabeceras. Este módulo:
 *   1. lleva un registro de los textos sensibles que escriben las pruebas (descripciones, credenciales de cuentas ficticias, token de control) fuera de
 *      la carpeta de evidencias;
 *   2. redacta errores de cada prueba en `onTestEnd`, antes de que `list` los imprima y de que JUnit los guarde (debe ir primero en `reporter`);
 *   3. redacta en `onEnd` los archivos de texto de evidencias (JUnit, `error-context.md`, JSON, Markdown) y elimina adjuntos binarios no redactables
 *      (trazas, capturas, vídeos) salvo que se pida conservarlos expresamente; después vuelve a escanear y marca la ejecución como fallida si queda algún
 *      sentinela (debe ir último en `reporter`).
 * Nada de esto cambia la aplicación: solo protege lo que se conserva como evidencia, también en pruebas fallidas.
 */
import { appendFileSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import type { FullConfig, FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

export const marcaRedaccion007 = '[REDACTADO-007]';
/** Credencial ficticia usada para comprobar que ninguna clave aparece en reportes. Nunca es una clave real. */
export const sentinelaCredencial007 = 'CREDENCIAL-FICTICIA-007-ZQX81';

/** Patrones que se redactan siempre, aunque nadie los haya registrado. */
export const patronesSensibles007: readonly RegExp[] = [
  /Bearer\s+[A-Za-z0-9._~+/-]{16,}=*/g,
  /x-goog-api-key[^\s"',;]*/gi,
  /CREDENCIAL-FICTICIA-007-[A-Z0-9]+/g,
  /__Host-[A-Za-z0-9_-]+=[^;\s"']+/g,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  /\b9\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/g,
  /\b\d{8}\b/g,
];

const variable = 'SENSIBLES_007_REGISTRO';
/** Archivo de registro compartido por el proceso principal y los trabajadores (fuera de evidencias). El proceso principal lo fija al cargar la configuración. */
export function prepararRegistro007(): string {
  const ruta = process.env[variable] ??= join(tmpdir(), `wasimaki-007-sensibles-${process.pid}-${Date.now()}.jsonl`);
  return ruta;
}

/** Registra un texto que la prueba va a escribir en la página o enviar, para redactarlo de cualquier reporte. */
export function registrarSensible007(texto: string): void {
  const ruta = process.env[variable];
  if (!ruta) throw new Error('El registro de textos sensibles 007 no está preparado: use playwright.007.config.ts.');
  if (texto.trim().length >= 4) appendFileSync(ruta, `${JSON.stringify(texto)}\n`);
}

function leerRegistro(): string[] {
  const ruta = process.env[variable];
  const registrados = ruta && existsSync(ruta) ? readFileSync(ruta, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as string) : [];
  const entorno = ['E2E_007_CONTRASENA', 'E2E_007_CONTROL'].map(k => process.env[k] ?? '');
  const cuentas = Object.values(JSON.parse(process.env['E2E_007_CUENTAS'] ?? '{}') as Record<string, string>);
  return [...new Set([...registrados, ...entorno, ...cuentas, sentinelaCredencial007])].filter(t => t.length >= 4);
}

const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Variantes en que un texto puede aparecer en un reporte: literal, escapado en JSON y en XML. */
function variantes(texto: string): string[] {
  const json = JSON.stringify(texto).slice(1, -1);
  const xml = texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  return [...new Set([texto, json, xml])];
}

/** Redacta textos registrados (de más largo a más corto) y patrones fijos. */
export function redactar007(contenido: string, sensibles: readonly string[] = leerRegistro()): string {
  let salida = contenido;
  for (const s of [...sensibles].sort((a, b) => b.length - a.length)) {
    for (const v of variantes(s)) salida = salida.replace(new RegExp(escapar(v), 'g'), marcaRedaccion007);
  }
  for (const p of patronesSensibles007) salida = salida.replace(p, marcaRedaccion007);
  return salida;
}

/** Hallazgos de un texto: sentinelas registrados o patrones fijos que siguen presentes. */
export function hallazgos007(contenido: string, sensibles: readonly string[] = leerRegistro()): string[] {
  const encontrados = sensibles.filter(s => variantes(s).some(v => contenido.includes(v))).map(() => 'texto-registrado');
  for (const p of patronesSensibles007) if (new RegExp(p.source, p.flags.replace('g', '')).test(contenido)) encontrados.push(`patron:${p.source.slice(0, 24)}`);
  return encontrados;
}

const textos = new Set(['.md', '.xml', '.txt', '.json', '.html', '.log', '.csv']);
const binarios = new Set(['.zip', '.png', '.jpg', '.jpeg', '.webm', '.webp']);
function archivos(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap(n => { const r = join(dir, n); return statSync(r).isDirectory() ? archivos(r) : [r]; });
}

/** Redacta en disco los archivos de texto de las rutas indicadas y elimina los adjuntos binarios (salvo `conservarBinarios`). Devuelve lo que no pudo limpiar. */
export function limpiarEvidencias007(rutas: readonly string[], opciones: { readonly conservarBinarios?: boolean; readonly sensibles?: readonly string[] } = {}) {
  const sensibles = opciones.sensibles ?? leerRegistro();
  const pendientes: string[] = [];
  let redactados = 0; let eliminados = 0;
  for (const f of rutas.flatMap(r => existsSync(r) && statSync(r).isDirectory() ? archivos(r) : existsSync(r) ? [r] : [])) {
    const ext = extname(f).toLowerCase();
    if (binarios.has(ext)) {
      if (!opciones.conservarBinarios) { rmSync(f, { force: true }); eliminados++; }
      continue;
    }
    if (!textos.has(ext)) continue;
    const original = readFileSync(f, 'utf8');
    const limpio = redactar007(original, sensibles);
    if (limpio !== original) { writeFileSync(f, limpio); redactados++; }
    if (hallazgos007(limpio, sensibles).length) pendientes.push(f);
  }
  return { redactados, eliminados, pendientes };
}

type Fase = 'inicio' | 'fin';
/**
 * Reportero de dos fases. `inicio` (primero en la lista) redacta errores, salidas y adjuntos en memoria; `fin` (último) limpia y escanea las evidencias en disco.
 * Opciones: `rutas` (archivos o carpetas a limpiar) y `conservarBinarios` (solo diagnóstico explícito, p. ej. `CONSERVAR_TRAZAS_007=1`).
 */
export default class ReporteSeguro007 implements Reporter {
  private config?: FullConfig;
  constructor(private readonly opciones: { readonly fase: Fase; readonly rutas?: readonly string[]; readonly conservarBinarios?: boolean }) {}
  printsToStdio() { return false; }
  onBegin(config: FullConfig) { this.config = config; }

  onTestEnd(_test: TestCase, result: TestResult) {
    if (this.opciones.fase !== 'inicio') return;
    const sensibles = leerRegistro();
    for (const e of result.errors) {
      for (const k of ['message', 'stack', 'value', 'snippet'] as const) if (typeof e[k] === 'string') (e as Record<string, unknown>)[k] = redactar007(e[k], sensibles);
    }
    result.stdout.splice(0, result.stdout.length, ...result.stdout.map(s => typeof s === 'string' ? redactar007(s, sensibles) : Buffer.from(redactar007(s.toString('utf8'), sensibles))));
    result.stderr.splice(0, result.stderr.length, ...result.stderr.map(s => typeof s === 'string' ? redactar007(s, sensibles) : Buffer.from(redactar007(s.toString('utf8'), sensibles))));
    for (const a of result.attachments) if (a.body && (a.contentType.startsWith('text/') || a.contentType.includes('json'))) {
      (a as { body?: Buffer }).body = Buffer.from(redactar007(a.body.toString('utf8'), sensibles));
    }
  }

  async onEnd(result: FullResult): Promise<{ status?: FullResult['status'] } | undefined> {
    if (this.opciones.fase !== 'fin') return undefined;
    const rutas = [...(this.opciones.rutas ?? []), ...(this.config ? this.config.projects.map(p => p.outputDir) : [])].map(r => resolve(r));
    const { redactados, eliminados, pendientes } = limpiarEvidencias007([...new Set(rutas)], { conservarBinarios: this.opciones.conservarBinarios === true });
    const registro = process.env[variable];
    if (registro) rmSync(registro, { force: true });
    console.log(`reporte-seguro-007: ${redactados} archivo(s) redactado(s), ${eliminados} adjunto(s) binario(s) eliminado(s), ${pendientes.length} pendiente(s).`);
    if (pendientes.length) {
      console.error(`reporte-seguro-007: quedan sentinelas en ${pendientes.length} archivo(s) de evidencia.`);
      return { status: 'failed' };
    }
    return result.status === 'passed' ? undefined : { status: result.status };
  }
}
