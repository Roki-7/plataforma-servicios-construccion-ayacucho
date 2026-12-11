import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ClasificacionVigente007 } from '../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import type { CalibracionVocabulario007 } from '../src/modulos/catalogo/infraestructura/asistente-ia/cota-tokens-gemini-007.js';
import { GeminiInteractions007 } from '../src/modulos/catalogo/infraestructura/asistente-ia/gemini-interactions-007.js';
import { seleccionarVocabulario007 } from '../src/modulos/catalogo/aplicacion/vocabulario-asistido-007.js';
import { leerCorpusD705 } from '../test/soporte/asistente-ia/evaluacion-d705.js';
import { modeloCalibracion007 } from './calibracion-tokens-007.js';
import {
  calibracionVigente007, comprobarContinuacion007, interaccionesConsumidas007, comprobarNoRepetida007, ejecutarContraste007, esModoContraste007, huellaContraste007, maximoInteracciones007,
  modosContraste007, planContraste007, planModo007, referenciaC1007, topeModo007,
} from './contraste-interacciones-007.js';
import { adquirirBloqueo007, leerEvidencias007 } from './proteccion-calibracion-007.js';

/**
 * Uso (desde tecnologia/backend, con Node 24):
 *   tsx scripts/contrastar-interacciones-007.ts plan       → sin red: muestra los 5 casos, el vocabulario que se enviaría y su cota.
 *   tsx scripts/contrastar-interacciones-007.ts diagnostico-c1   → una sola interacción (C1), dentro del cupo acumulado de 5 (ya ejecutado: no se repite).
 *   tsx scripts/contrastar-interacciones-007.ts contraste-c3-c2  → C3 y después C2: máximo 2, conserva 1 de reserva, se detiene ante el primer error.
 *   tsx scripts/contrastar-interacciones-007.ts ejecutar   → como máximo 5 interacciones reales. Requiere, solo en la consola de esta ejecución:
 *       GEMINI_CLAVE_CALIBRACION_007            clave restringida (variable temporal; nunca en archivos)
 *       CONFIRMO_SIN_FACTURACION_007=si          nivel gratuito sin facturación, comprobado en AI Studio
 *       CONFIRMO_PROYECTO_007=Default Gemini Project   proyecto comprobado en AI Studio
 * Cupo total de 5 entre todas las ejecuciones. Tras una ejecución previa, continuar con las restantes exige AUTORIZO_CONTINUAR_CONTRASTE_007=<huella>.
 * Sin ejecuciones simultáneas.
 */
const modo = process.argv[2] ?? 'plan';
const corpus = leerCorpusD705();
const textoCorpus = (id: string) => {
  const c = corpus.casos.find(x => x.id === id);
  if (!c) throw new Error(`Falta el caso ${id} del corpus.`);
  return c.descripcion;
};
const vigentes: ClasificacionVigente007[] = corpus.catalogoReferencia.clasificaciones.map(c => ({
  id: c.nombre, nombre: c.nombre, categoriaPadreId: c.padre, nombrePadre: c.padre,
}));
const rutaPropuesta = new URL('../../.local/evidencia/007/calibracion-tokens/propuesta-2026-12-10T22-50-31-542Z.json', import.meta.url);
const calibracion = calibracionVigente007((JSON.parse(readFileSync(rutaPropuesta, 'utf8')) as { calibracion: CalibracionVocabulario007 }).calibracion);
if (calibracion.modelo !== modeloCalibracion007) throw new Error('La propuesta de calibración corresponde a otro modelo.');
const planCompleto = planContraste007(textoCorpus);
const huellaDe = (m: keyof typeof modosContraste007) => huellaContraste007(planModo007(planCompleto, m), calibracion);
const carpeta = fileURLToPath(new URL('../../.local/evidencia/007/contraste-interacciones/', import.meta.url));
mkdirSync(carpeta, { recursive: true });
const sello = new Date().toISOString().replace(/[:.]/g, '-');
const guardar = (nombre: string, datos: unknown) => {
  const ruta = `${carpeta}${nombre}-${sello}.json`;
  writeFileSync(ruta, `${JSON.stringify(datos, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  return ruta;
};

if (modo === 'plan') {
  const local = new GeminiInteractions007({ claveApi: 'CLAVE-FICTICIA-0123456789-NO-REAL', modelo: modeloCalibracion007, calibracion, transporte: async () => { throw new Error('sin red'); } });
  for (const c of planCompleto) {
    const cota = (v: readonly { nombre: string; padre: string | null }[]) => local.cotaEntrada(c.texto, v);
    const s = c.vocabulario === 'categorias'
      ? { vocabulario: vigentes.filter(v => v.categoriaPadreId === null).map(v => ({ nombre: v.nombre, padre: null })), completo: false }
      : seleccionarVocabulario007(vigentes, cota);
    const v = s ? s.vocabulario : [];
    process.stdout.write(`${c.id} · ${[...c.texto].length} caracteres · ${v.length} etiquetas${s?.completo ? ' (completo)' : ''} · cota ${s ? cota(v) : '—'} · ${c.proposito}\n`);
  }
  const restantesAhora = Math.max(0, maximoInteracciones007 - interaccionesConsumidas007(leerEvidencias007(carpeta)));
  process.stdout.write(`Máximo ${maximoInteracciones007} interacciones en total; quedan ${restantesAhora}.\n`);
  for (const m of Object.keys(modosContraste007) as (keyof typeof modosContraste007)[]) {
    const d = modosContraste007[m];
    process.stdout.write(`Modo ${m}: casos ${d.casos.join(' → ')}, máximo ${d.maximo}, reserva ${d.reserva}. Huella: ${huellaDe(m)}\n`);
  }
} else if (esModoContraste007(modo)) {
  const plan = planModo007(planCompleto, modo);
  const huella = huellaDe(modo);
  const clave = process.env['GEMINI_CLAVE_CALIBRACION_007'];
  delete process.env['GEMINI_CLAVE_CALIBRACION_007'];
  comprobarNoRepetida007(leerEvidencias007(carpeta), huella);
  topeModo007(comprobarContinuacion007(leerEvidencias007(carpeta), huella, process.env['AUTORIZO_CONTINUAR_CONTRASTE_007']), modo);
  if (!clave) throw new Error('Falta GEMINI_CLAVE_CALIBRACION_007 en el entorno de esta consola.');
  if (process.env['CONFIRMO_SIN_FACTURACION_007'] !== 'si') throw new Error('Falta CONFIRMO_SIN_FACTURACION_007=si (nivel gratuito sin facturación).');
  if (process.env['CONFIRMO_PROYECTO_007'] !== 'Default Gemini Project') throw new Error('Falta CONFIRMO_PROYECTO_007=Default Gemini Project.');
  // El formato de la clave se valida antes de la marca de inicio: una clave mal pegada no debe consumir la autorización sin enviar nada.
  new GeminiInteractions007({ claveApi: clave, modelo: modeloCalibracion007, calibracion, transporte: async () => { throw new Error('sin red'); } });
  const liberar = adquirirBloqueo007(carpeta, huella);
  try {
    comprobarNoRepetida007(leerEvidencias007(carpeta), huella);
    const restantes = comprobarContinuacion007(leerEvidencias007(carpeta), huella, process.env['AUTORIZO_CONTINUAR_CONTRASTE_007']);
    const tope = topeModo007(restantes, modo);
    const referenciaC1 = referenciaC1007(leerEvidencias007(carpeta));
    // Marca previa al primer envío: si el proceso se interrumpe sin guardar el resultado, el presupuesto de 5 se considera consumido.
    guardar('contraste-inicio', { huellaConfiguracion: huella, modo, tope, inicio: new Date().toISOString(), interacciones: null });
    const ejecucion = await ejecutarContraste007(plan, vigentes, {
      clave, calibracion, huella, restantes: tope, transporte: (url, peticion) => fetch(url, peticion),
    });
    const ruta = guardar('contraste', { ...ejecucion, modo, ...(referenciaC1 ? { referenciaC1 } : {}) });
    process.stdout.write(`Interacciones enviadas: ${ejecucion.interacciones} (quedaban ${restantes} de ${maximoInteracciones007}). ${ejecucion.fallo ? `Detenido en ${ejecucion.fallo.id} (${ejecucion.fallo.motivo}).` : 'Sin fallos.'}\n`);
    for (const r of ejecucion.resultados) {
      process.stdout.write(`${r.id}: HTTP ${r.http} · ${r.estadoInteraccion ?? '—'} · entrada ${r.uso['total_input_tokens'] ?? '—'} (cota ${r.cotaCalibrada}) · salida ${r.uso['total_output_tokens'] ?? '—'} · pensamiento ${r.uso['total_thought_tokens'] ?? '—'}${r.error ? ` · error ${r.error.codigo ?? '—'} ${r.error.estado ?? ''} ${r.error.motivos.join(',')}: ${r.error.mensaje ?? '—'}` : ''}\n`);
    }
    const c2 = ejecucion.resultados.find(r => r.id === 'C2')?.uso['total_input_tokens'];
    if (referenciaC1 && typeof c2 === 'number') process.stdout.write(`C2 − C1 (entrada informada): ${c2 - referenciaC1.totalInputTokens} (C1 = ${referenciaC1.totalInputTokens}, ${referenciaC1.evidencia})\n`);
    for (const r of ejecucion.resultados) if (r.validacion) process.stdout.write(`${r.id}: salida ${r.validacion.valida ? 'válida' : 'NO válida'} · ${r.validacion.estado ?? '—'} · ${r.validacion.enCatalogo}/${r.validacion.sugerencias} en el catálogo · ${r.validacion.enVocabularioEnviado}/${r.validacion.sugerencias} en la lista enviada\n`);
    process.stdout.write(`Interacciones restantes: ${restantes - ejecucion.interacciones} de ${maximoInteracciones007}.\n`);
    process.stdout.write(`Evidencia guardada en ${ruta}\n`);
  } finally {
    liberar();
  }
} else {
  throw new Error(`Modo no reconocido: use «plan» o uno de ${Object.keys(modosContraste007).join(', ')}.`);
}
