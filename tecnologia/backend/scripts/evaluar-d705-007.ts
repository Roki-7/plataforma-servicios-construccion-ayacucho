import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ClasificacionVigente007 } from '../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import type { CalibracionVocabulario007 } from '../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import { GeminiInteractions007 } from '../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { comprobarEntornoAislado007 } from '../src/composicion/evaluacion-aislada-007.js';
import { leerCorpusD705 } from '../test/soporte/asistente-ia/evaluacion-d705.js';
import { modeloCalibracion007 } from './calibracion-tokens-007.js';
import { calibracionVigente007 } from './contraste-interacciones-007.js';
import {
  comprobarAutorizacionD705, cupoTotalD705, type EjecucionD705, ejecutarEvaluacionD705, enviosConsumidosD705, evaluarAceptacionD705, huellaCorpusD705,
  huellaEvaluacionD705, type NumeroEjecucionD705, relojVirtualD705, resumenMarkdownD705, transporteSimuladoD705,
} from './evaluacion-d705-007.js';
import { adquirirBloqueo007, leerEvidencias007 } from './proteccion-calibracion-007.js';

/**
 * Uso (desde tecnologia/backend, con el Node 24 del proyecto y `WASIMAKI_ESPECIFICACION=007`):
 *   tsx scripts/evaluar-d705-007.ts plan                     → sin red: huella, cupo consumido y condiciones.
 *   tsx scripts/evaluar-d705-007.ts simular [escenario]      → sin red ni clave: las dos ejecuciones con el simulador y la aceptación (T053).
 *        escenarios: oraculo (por omisión), limite-18, bajo-umbral, saturacion. Evidencia en .local/evidencia/007/evaluacion-d705-simulada/.
 *   tsx scripts/evaluar-d705-007.ts ejecutar-1 | ejecutar-2  → 30 envíos reales a Gemini. **NO AUTORIZADO a 2026-12-12.** Requiere, solo en esta consola:
 *       GEMINI_CLAVE_EVALUACION_007                    clave restringida (variable temporal; nunca en archivos)
 *       CONFIRMO_SIN_FACTURACION_007=si                 nivel gratuito sin facturación, comprobado en AI Studio
 *       CONFIRMO_PROYECTO_007=Default Gemini Project
 *       AUTORIZO_EVALUACION_D705_007=<huella>           autorización expresa del PO para esta configuración
 *   tsx scripts/evaluar-d705-007.ts aceptacion               → sin red: T053 sobre las dos ejecuciones reales guardadas.
 */
const modo = process.argv[2] ?? 'plan';
const corpus = leerCorpusD705();
const vigentes: ClasificacionVigente007[] = corpus.catalogoReferencia.clasificaciones.map(c => ({ id: c.nombre, nombre: c.nombre, categoriaPadreId: c.padre, nombrePadre: c.padre }));
const rutaPropuesta = new URL('../../.local/evidencia/007/calibracion-tokens/propuesta-2026-12-10T22-50-31-542Z.json', import.meta.url);
const calibracion = calibracionVigente007((JSON.parse(readFileSync(rutaPropuesta, 'utf8')) as { calibracion: CalibracionVocabulario007 }).calibracion);
if (calibracion.modelo !== modeloCalibracion007) throw new Error('La propuesta de calibración corresponde a otro modelo.');
const huella = huellaEvaluacionD705(corpus, calibracion);
const base = fileURLToPath(new URL('../../.local/evidencia/007/', import.meta.url));
const carpetaReal = `${base}evaluacion-d705/`;
const sello = new Date().toISOString().replace(/[:.]/g, '-');
/** Controles simulados de SC-707: los 4 al 100 % en la ejecución 48875060811 de GitHub Actions (T038, 2026-12-11). */
const controles = { aprobados: true, fuente: 'T038 · GitHub Actions 48875060811 (2026-12-11), verificar-ci-007.mjs' };
const escribir = (carpeta: string, nombre: string, contenido: string) => {
  mkdirSync(carpeta, { recursive: true });
  const ruta = `${carpeta}${nombre}`;
  writeFileSync(ruta, contenido, { encoding: 'utf8', flag: 'wx' });
  return ruta;
};
const json = (d: unknown) => `${JSON.stringify(d, null, 2)}\n`;
const linea = (t: string) => process.stdout.write(`${t}\n`);
const consumidosReales = () => { mkdirSync(carpetaReal, { recursive: true }); return enviosConsumidosD705(leerEvidencias007(carpetaReal)); };

if (modo === 'plan') {
  comprobarEntornoAislado007(process.env);
  linea(`Corpus ${corpus.version} · ${corpus.casos.length} casos · huella ${huellaCorpusD705(corpus)}`);
  linea(`Modelo ${modeloCalibracion007} · 2 ejecuciones × 30 = ${cupoTotalD705} envíos · ≤ 10/min · umbrales 18/20 y 9/10 en cada ejecución`);
  linea(`Envíos reales consumidos: ${consumidosReales()} de ${cupoTotalD705}.`);
  linea(`Huella de la evaluación: ${huella}`);
  linea('Autorización necesaria (no concedida): AUTORIZO_EVALUACION_D705_007=<huella>');
} else if (modo === 'simular') {
  const escenario = process.argv[3] ?? 'oraculo';
  const escenarios = {
    oraculo: [{}, {}],
    'limite-18': [{ errores: ['D705-01', 'D705-16'] }, { errores: ['D705-21'] }],
    'bajo-umbral': [{ errores: ['D705-01', 'D705-16', 'D705-19'] }, {}],
    saturacion: [{ http: { id: 'D705-12', status: 429 } }, {}],
  } as const;
  if (!Object.hasOwn(escenarios, escenario)) throw new Error(`Escenario no reconocido: ${Object.keys(escenarios).join(', ')}.`);
  const carpeta = `${base}evaluacion-d705-simulada/${sello}-${escenario}/`;
  const ejecuciones: EjecucionD705[] = [];
  for (const n of [1, 2] as const) {
    const transporte = transporteSimuladoD705(corpus, escenarios[escenario as keyof typeof escenarios][n - 1]);
    const reloj = relojVirtualD705();
    const e = await ejecutarEvaluacionD705(corpus, vigentes, {
      ejecucion: n, simulada: true, clave: 'CLAVE-FICTICIA-0123456789-NO-REAL', calibracion, huella, transporte, env: process.env, ...reloj,
    });
    ejecuciones.push(e);
    escribir(carpeta, `d705-e${n}.json`, json(e));
    linea(`Ejecución ${n} (simulada): envíos ${e.envios} (llamadas al simulador ${transporte.llamadas()}) · claras ${e.resumen.claras}/20 · tratamientos ${e.resumen.tratamientos}/10 · completa ${e.completa}${e.detenida ? ` · detenida en ${e.detenida.id} (${e.detenida.motivo})` : ''} · máx/min ${e.consumo.maximoEnviosEnUnMinuto}`);
  }
  const aceptacion = evaluarAceptacionD705(corpus, ejecuciones.map(e => ({ ...e, simulada: false })), controles);
  escribir(carpeta, 'aceptacion.json', json({ simulada: true, escenario, ...aceptacion }));
  escribir(carpeta, 'resumen.md', ejecuciones.map((e, i) => resumenMarkdownD705(e, `evaluacion-d705-simulada/${sello}-${escenario}/d705-e${i + 1}.json`)).join('\n'));
  linea(`Aceptación T053 (procedimiento simulado): ${aceptacion.aceptada ? 'ACEPTADA' : 'NO aceptada'}${aceptacion.motivos.length ? ` — ${aceptacion.motivos.join(' ')}` : ''}`);
  linea(`Envíos reales consumidos: ${consumidosReales()} de ${cupoTotalD705} (la simulación no consume cupo). Evidencia: ${carpeta}`);
} else if (modo === 'ejecutar-1' || modo === 'ejecutar-2') {
  const n = Number(modo.slice(-1)) as NumeroEjecucionD705;
  comprobarEntornoAislado007(process.env);
  const clave = process.env['GEMINI_CLAVE_EVALUACION_007'];
  delete process.env['GEMINI_CLAVE_EVALUACION_007'];
  mkdirSync(carpetaReal, { recursive: true });
  comprobarAutorizacionD705(leerEvidencias007(carpetaReal), huella, n, process.env['AUTORIZO_EVALUACION_D705_007']);
  if (!clave) throw new Error('Falta GEMINI_CLAVE_EVALUACION_007 en el entorno de esta consola.');
  if (process.env['CONFIRMO_SIN_FACTURACION_007'] !== 'si') throw new Error('Falta CONFIRMO_SIN_FACTURACION_007=si (nivel gratuito sin facturación).');
  if (process.env['CONFIRMO_PROYECTO_007'] !== 'Default Gemini Project') throw new Error('Falta CONFIRMO_PROYECTO_007=Default Gemini Project.');
  new GeminiInteractions007({ claveApi: clave, modelo: modeloCalibracion007, calibracion, transporte: async () => { throw new Error('sin red'); } });
  const liberar = adquirirBloqueo007(carpetaReal, huella);
  try {
    comprobarAutorizacionD705(leerEvidencias007(carpetaReal), huella, n, process.env['AUTORIZO_EVALUACION_D705_007']);
    // Marca previa al primer envío: si el proceso se interrumpe, la ejecución cuenta 30 envíos del cupo.
    escribir(carpetaReal, `d705-inicio-e${n}-${sello}.json`, json({ huellaConfiguracion: huella, ejecucion: n, inicio: new Date().toISOString(), envios: null }));
    const e = await ejecutarEvaluacionD705(corpus, vigentes, {
      ejecucion: n, simulada: false, clave, calibracion, huella, transporte: (url, peticion) => fetch(url, peticion), env: process.env,
    });
    const nombre = `d705-e${n}-${sello}.json`;
    const ruta = escribir(carpetaReal, nombre, json(e));
    escribir(carpetaReal, `resumen-e${n}-${sello}.md`, resumenMarkdownD705(e, `tecnologia/.local/evidencia/007/evaluacion-d705/${nombre}`));
    linea(`Ejecución ${n}: envíos ${e.envios} · claras ${e.resumen.claras}/20 · tratamientos ${e.resumen.tratamientos}/10 · umbrales ${e.resumen.umbralesCumplidos ? 'cumplidos' : 'NO cumplidos'}${e.detenida ? ` · detenida en ${e.detenida.id} (${e.detenida.motivo})` : ''}`);
    linea(`Envíos reales consumidos: ${consumidosReales()} de ${cupoTotalD705}. Evidencia: ${ruta}`);
  } finally {
    liberar();
  }
} else if (modo === 'aceptacion') {
  const archivos = leerEvidencias007(carpetaReal).filter(a => /^d705-e[12]-.+\.json$/.test(a.nombre));
  const ejecuciones = archivos.map(a => JSON.parse(a.contenido) as EjecucionD705).filter(e => e.huellaConfiguracion === huella);
  const r = evaluarAceptacionD705(corpus, ejecuciones, controles);
  escribir(carpetaReal, `aceptacion-${sello}.json`, json({ huellaConfiguracion: huella, evidencias: archivos.map(a => a.nombre), controles, ...r }));
  linea(`T053: ${r.aceptada ? 'ACEPTADA' : 'NO aceptada'}${r.motivos.length ? ` — ${r.motivos.join(' ')}` : ''}`);
} else {
  throw new Error('Modo no reconocido: plan, simular, ejecutar-1, ejecutar-2 o aceptacion.');
}
