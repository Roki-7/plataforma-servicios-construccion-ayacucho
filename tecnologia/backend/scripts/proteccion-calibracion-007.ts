import { createHash } from 'node:crypto';
import { closeSync, openSync, readdirSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Medicion007, maximoSolicitudes007, modeloCalibracion007, pausaEntreSolicitudesMs007, revisionApi007, urlCountTokens007,
} from './calibracion-tokens-007.js';

/**
 * Protección de la calibración T061 (decisión del PO del 2026-12-11, tras una segunda ejecución no autorizada de 73 solicitudes).
 *
 * - **Sin repetición.** Si ya existe una ejecución completa con la misma configuración (modelo, ruta, revisión, ritmo, tope y plan: instrucciones, esquema,
 *   catálogo y texto), no se vuelve a ejecutar. Repetir exige una autorización nueva y explícita: `AUTORIZO_REPETIR_CALIBRACION_007=<huella>`, con la
 *   huella completa de la configuración, que la propia negativa muestra.
 * - **Sin simultaneidad.** Un archivo de bloqueo creado de forma exclusiva (`wx`) impide dos ejecuciones a la vez. Si un proceso se interrumpe y el bloqueo
 *   queda huérfano, se retira a mano tras comprobar que no hay otra ejecución en curso: nunca se retira solo.
 * - Cierre seguro: una evidencia ilegible en la carpeta bloquea la ejecución.
 */
export const nombreBloqueo007 = 'ejecucion-en-curso.lock';

/** Huella SHA-256 de todo lo que determina las mediciones y su ritmo. */
export function huellaConfiguracion007(plan: readonly Medicion007[]): string {
  return createHash('sha256').update(JSON.stringify({
    modelo: modeloCalibracion007, url: urlCountTokens007, revision: revisionApi007, tope: maximoSolicitudes007, pausaMs: pausaEntreSolicitudesMs007,
    plan: plan.map(m => ({ id: m.id, tipo: m.tipo, cuerpo: m.cuerpo })),
  })).digest('hex');
}

export interface ArchivoEvidencia007 { readonly nombre: string; readonly contenido: string }

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Devuelve el nombre de una ejecución completa equivalente, o `null`.
 * - Ejecuciones nuevas: llevan `huellaConfiguracion` y se comparan con ella.
 * - Ejecuciones anteriores a esta protección (sin huella): cuentan como equivalentes si no tienen fallo, son del mismo modelo, sus mediciones coinciden
 *   una a una con el plan (identificador, tipo y etiqueta) y su propuesta del mismo sello lleva la huella vigente de instrucciones y esquema.
 */
export function ejecucionCompletada007(
  archivos: readonly ArchivoEvidencia007[], plan: readonly Medicion007[], huella: string, huellaBase: string,
): string | null {
  const leer = (a: ArchivoEvidencia007): unknown => {
    try { return JSON.parse(a.contenido); } catch { throw new Error(`Evidencia ilegible en ${a.nombre}: revísela antes de calibrar.`); }
  };
  const propuestas = new Map(archivos.filter(a => /^propuesta-.+\.json$/.test(a.nombre)).map(a => [a.nombre.slice('propuesta-'.length), a]));
  for (const a of archivos.filter(x => /^ejecucion-.+\.json$/.test(x.nombre))) {
    const e = leer(a);
    if (!objeto(e) || e['fallo'] !== undefined || e['modelo'] !== modeloCalibracion007 || !Array.isArray(e['resultados'])) continue;
    if (e['huellaConfiguracion'] !== undefined) {
      if (e['huellaConfiguracion'] === huella && e['resultados'].length === plan.length) return a.nombre;
      continue;
    }
    const resultados = e['resultados'] as unknown[];
    const coincide = resultados.length === plan.length && plan.every((m, i) => {
      const r = resultados[i];
      return objeto(r) && r['id'] === m.id && r['tipo'] === m.tipo && r['etiqueta'] === m.etiqueta;
    });
    if (!coincide) continue;
    const propuesta = propuestas.get(a.nombre.slice('ejecucion-'.length));
    const p = propuesta ? leer(propuesta) : undefined;
    if (objeto(p) && objeto(p['calibracion']) && p['calibracion']['huellaBase'] === huellaBase) return a.nombre;
  }
  return null;
}

/**
 * Calibración previa que obliga a pedir autorización: una completa equivalente o, si la configuración cambió (por ejemplo, el esquema), cualquier
 * ejecución anterior del mismo modelo. Así un cambio de configuración no abre por sí solo una nueva tanda de llamadas.
 */
export function calibracionPrevia007(archivos: readonly ArchivoEvidencia007[], plan: readonly Medicion007[], huella: string, huellaBase: string): string | null {
  const equivalente = ejecucionCompletada007(archivos, plan, huella, huellaBase);
  if (equivalente) return equivalente;
  for (const a of archivos.filter(x => /^ejecucion-.+\.json$/.test(x.nombre))) {
    const e = JSON.parse(a.contenido) as unknown;
    if (objeto(e) && e['modelo'] === modeloCalibracion007 && Array.isArray(e['resultados']) && e['resultados'].length > 0) return a.nombre;
  }
  return null;
}

/** Lanza un error si la configuración ya se calibró y no hay una autorización explícita de repetición para esta misma huella. */
export function comprobarRepeticion007(completada: string | null, huella: string, autorizacion: string | undefined): void {
  if (completada === null) return;
  if (autorizacion !== undefined && autorizacion === huella) return;
  throw new Error(
    `Calibración ya completada con esta configuración (${completada}). No se repite. `
    + `Para repetirla hace falta una autorización nueva y explícita del PO: AUTORIZO_REPETIR_CALIBRACION_007=${huella}`,
  );
}

/** Lee las evidencias JSON de la carpeta de calibración. */
export function leerEvidencias007(carpeta: string): ArchivoEvidencia007[] {
  return readdirSync(carpeta).filter(n => n.endsWith('.json')).map(nombre => ({ nombre, contenido: readFileSync(join(carpeta, nombre), 'utf8') }));
}

/** Adquiere el bloqueo exclusivo. Devuelve la función que lo libera. Si ya existe, lanza un error sin tocarlo. */
export function adquirirBloqueo007(carpeta: string, huella: string, ahora = new Date()): () => void {
  const ruta = join(carpeta, nombreBloqueo007);
  let fd: number;
  try {
    fd = openSync(ruta, 'wx');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(`Hay otra calibración en curso (${nombreBloqueo007}). Si no hay ninguna en ejecución, el bloqueo quedó huérfano: retírelo a mano.`);
    }
    throw e;
  }
  try { writeSync(fd, `${JSON.stringify({ pid: process.pid, inicio: ahora.toISOString(), huella })}\n`); } finally { closeSync(fd); }
  let liberado = false;
  return () => { if (!liberado) { liberado = true; unlinkSync(ruta); } };
}
