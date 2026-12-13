import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { partesFijas007 } from '../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { leerCorpusD705 } from '../test/soporte/asistente-ia/evaluacion-d705.js';
import {
  ejecutarCalibracion007, maximoSolicitudes007, modeloCalibracion007, planCalibracion007, proponerCalibracion007, urlCountTokens007,
} from './calibracion-tokens-007.js';
import {
  adquirirBloqueo007, calibracionPrevia007, comprobarRepeticion007, huellaConfiguracion007, leerEvidencias007,
} from './proteccion-calibracion-007.js';

/**
 * Uso (desde tecnologia/backend, con Node 24):
 *   tsx scripts/calibrar-tokens-007.ts plan       → sin red: muestra y guarda el plan de mediciones.
 *   tsx scripts/calibrar-tokens-007.ts ejecutar   → hasta 90 llamadas a countTokens. Requiere, solo en la consola de esta ejecución:
 *       GEMINI_CLAVE_CALIBRACION_007   clave restringida a la Generative Language API (nunca en archivos del repositorio)
 *       CONFIRMO_SIN_FACTURACION_007=si   el PO confirmó en AI Studio que el proyecto no tiene facturación vinculada
 * Datos: catálogo de referencia y descripción sintética del corpus D-705. Ninguna persona real.
 * Salida: tecnologia/.local/evidencia/007/calibracion-tokens/ con nombres nuevos (nunca sobrescribe).
 * Protección (2026-12-11): no repite una calibración completa con la misma configuración salvo AUTORIZO_REPETIR_CALIBRACION_007=<huella>, y no admite
 * dos ejecuciones simultáneas (bloqueo exclusivo `ejecucion-en-curso.lock`).
 */
const modo = process.argv[2] ?? 'plan';
const corpus = leerCorpusD705();
const vocabulario = corpus.catalogoReferencia.clasificaciones.map(c => ({ nombre: c.nombre, padre: c.padre }));
const texto = corpus.casos.map(c => c.descripcion).reduce((a, b) => (b.length > a.length ? b : a));
const plan = planCalibracion007(vocabulario, texto);
const carpeta = new URL('../../.local/evidencia/007/calibracion-tokens/', import.meta.url);
mkdirSync(carpeta, { recursive: true });
const huella = huellaConfiguracion007(plan);
const sello = new Date().toISOString().replace(/[:.]/g, '-');
const guardar = (nombre: string, datos: unknown) => {
  const ruta = new URL(`${nombre}-${sello}.json`, carpeta);
  writeFileSync(ruta, `${JSON.stringify(datos, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  return ruta.pathname;
};

if (modo === 'plan') {
  const resumen = {
    modelo: modeloCalibracion007, url: urlCountTokens007, huellaConfiguracion: huella, solicitudes: plan.length, tope: maximoSolicitudes007, corpus: corpus.version,
    mediciones: plan.map(m => ({ id: m.id, tipo: m.tipo, ...(m.etiqueta ? { etiqueta: m.etiqueta } : {}), bytes: Buffer.byteLength(JSON.stringify(m.cuerpo)) })),
  };
  process.stdout.write(`Plan: ${plan.length} solicitudes (tope ${maximoSolicitudes007}) a ${urlCountTokens007}. Guardado en ${guardar('plan', resumen)}\n`);
} else if (modo === 'ejecutar') {
  const clave = process.env['GEMINI_CLAVE_CALIBRACION_007'];
  delete process.env['GEMINI_CLAVE_CALIBRACION_007'];
  const rutaCarpeta = fileURLToPath(carpeta);
  // Antes de usar la clave: sin repetición de una calibración completa y sin ejecuciones simultáneas.
  comprobarRepeticion007(calibracionPrevia007(leerEvidencias007(rutaCarpeta), plan, huella, partesFijas007().huella), huella,
    process.env['AUTORIZO_REPETIR_CALIBRACION_007']);
  if (!clave) throw new Error('Falta GEMINI_CLAVE_CALIBRACION_007 en el entorno de esta consola.');
  if (process.env['CONFIRMO_SIN_FACTURACION_007'] !== 'si') throw new Error('Falta CONFIRMO_SIN_FACTURACION_007=si (proyecto sin facturación vinculada).');
  const liberar = adquirirBloqueo007(rutaCarpeta, huella);
  let ejecucion: Awaited<ReturnType<typeof ejecutarCalibracion007>>;
  let rutaEjecucion: string;
  try {
    // Se vuelve a comprobar con el bloqueo tomado: otra ejecución pudo terminar entre la primera comprobación y el bloqueo.
    comprobarRepeticion007(calibracionPrevia007(leerEvidencias007(rutaCarpeta), plan, huella, partesFijas007().huella), huella,
      process.env['AUTORIZO_REPETIR_CALIBRACION_007']);
    ejecucion = await ejecutarCalibracion007(plan, clave, (url, init) => fetch(url, init));
    rutaEjecucion = guardar('ejecucion', { ...ejecucion, huellaConfiguracion: huella });
  } finally {
    liberar();
  }
  process.stdout.write(`Solicitudes enviadas: ${ejecucion.solicitudes}. Resultados: ${ejecucion.resultados.length}. ${ejecucion.fallo ? `Detenida en ${ejecucion.fallo.id} (${ejecucion.fallo.motivo}).` : 'Sin fallos.'}\n`);
  if (!ejecucion.fallo || ejecucion.fallo.id === 'M04' || ejecucion.fallo.id === 'M05') {
    try {
      const propuesta = proponerCalibracion007(ejecucion, vocabulario, texto, `tecnologia/.local/evidencia/007/calibracion-tokens/ejecucion-${sello}.json`);
      process.stdout.write(`Propuesta provisional guardada en ${guardar('propuesta', propuesta)}\n${JSON.stringify(propuesta.analisis, null, 2)}\n`);
    } catch (e) { process.stdout.write(`${(e as Error).message}\n`); }
  }
  process.stdout.write(`Ejecución guardada en ${rutaEjecucion}\n`);
} else {
  throw new Error('Modo no reconocido: use «plan» o «ejecutar».');
}
