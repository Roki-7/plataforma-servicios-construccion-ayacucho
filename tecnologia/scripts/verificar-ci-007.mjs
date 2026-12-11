#!/usr/bin/env node
/**
 * T038 · Verificación de los controles obligatorios de SC-707 en la CI simulada de la 007.
 *
 * Uso: node scripts/verificar-ci-007.mjs <informe> [<informe> …]
 *   - Informes JSON de Jest (`--json --outputFile`): se identifican los archivos por su ruta.
 *   - Informes JUnit de Vitest o Playwright: se identifican por el atributo `name` del `<testsuite>`.
 *
 * Reglas:
 *   1. Ninguna prueba de ningún informe puede fallar.
 *   2. Cada control de SC-707 (privacidad, validación del catálogo, confirmación explícita y continuidad de la búsqueda manual) exige el 100 %:
 *      todos sus archivos deben estar presentes, con al menos una prueba aprobada y ninguna fallida, omitida o pendiente.
 *   3. En navegador, cada archivo obligatorio debe ejecutarse en los 9 proyectos (3 navegadores × 360, 768 y 1366 px).
 * No lee texto de pruebas ni salidas: solo nombres de archivo y recuentos.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const controles = {
  'Privacidad': ['backend:entrada-y-acceso.spec.ts', 'backend:privacidad-y-salida.spec.ts', 'e2e:accesibilidad.spec.ts'],
  'Validación del catálogo': ['backend:interpretacion.spec.ts#unit', 'backend:catalogo-y-confirmacion.spec.ts'],
  'Confirmación explícita': ['backend:confirmacion.spec.ts', 'frontend:asistente-busqueda.test.tsx', 'e2e:confirmacion.spec.ts'],
  'Continuidad de la búsqueda manual': ['backend:degradacion.spec.ts', 'backend:cuotas-y-circuito.spec.ts', 'frontend:oferta-asistencia.test.tsx', 'e2e:degradacion.spec.ts'],
};
const proyectosE2e = ['chromium', 'firefox', 'webkit'].flatMap(n => [360, 768, 1366].map(a => `${n}-${a}`));

/** clave → { aprobadas, fallidas, omitidas, proyectos:Set } */
const archivos = new Map();
const anotar = (clave, aprobadas, fallidas, omitidas, proyecto) => {
  const a = archivos.get(clave) ?? { aprobadas: 0, fallidas: 0, omitidas: 0, proyectos: new Set() };
  a.aprobadas += aprobadas; a.fallidas += fallidas; a.omitidas += omitidas; if (proyecto) a.proyectos.add(proyecto);
  archivos.set(clave, a);
};
const atributo = (etiqueta, nombre) => Number(new RegExp(`\\s${nombre}="([^"]*)"`).exec(etiqueta)?.[1] ?? 0) || 0;

const informes = process.argv.slice(2);
if (!informes.length) { console.error('Indique al menos un informe.'); process.exit(2); }
for (const ruta of informes) {
  const texto = readFileSync(ruta, 'utf8');
  if (ruta.endsWith('.json')) {
    const r = JSON.parse(texto);
    if (r.numRuntimeErrorTestSuites) anotar(`error:${basename(ruta)}`, 0, r.numRuntimeErrorTestSuites, 0);
    for (const s of r.testResults ?? []) {
      const p = s.name.replaceAll('\\', '/');
      const proyecto = /\/test\/(unit|contract|integration|architecture)\//.exec(p)?.[1];
      const estados = (s.assertionResults ?? []).map(t => t.status);
      const clave = `backend:${basename(p)}`;
      const fallo = s.status === 'failed' && !estados.includes('failed') ? 1 : 0; // fallo de la suite fuera de una prueba
      const args = [estados.filter(e => e === 'passed').length, estados.filter(e => e === 'failed').length + fallo, estados.filter(e => e !== 'passed' && e !== 'failed').length];
      anotar(clave, ...args);
      if (proyecto) anotar(`${clave}#${proyecto}`, ...args);
    }
  } else {
    const e2e = /playwright|e2e/i.test(basename(ruta)) || /hostname="(chromium|firefox|webkit)-/.test(texto);
    for (const [etiqueta] of texto.matchAll(/<testsuite\s[^>]*>/g)) {
      const nombre = /\sname="([^"]*)"/.exec(etiqueta)?.[1] ?? '';
      const total = atributo(etiqueta, 'tests'), fallidas = atributo(etiqueta, 'failures') + atributo(etiqueta, 'errors'), omitidas = atributo(etiqueta, 'skipped');
      anotar(`${e2e ? 'e2e' : 'frontend'}:${basename(nombre)}`, total - fallidas - omitidas, fallidas, omitidas, e2e ? /\shostname="([^"]*)"/.exec(etiqueta)?.[1] : undefined);
    }
  }
}

let correcto = true;
const fallidasTotales = [...archivos].filter(([c, a]) => !c.includes('#') && a.fallidas > 0);
if (fallidasTotales.length) {
  correcto = false;
  for (const [c, a] of fallidasTotales) console.log(`FALLO  ${c}: ${a.fallidas} fallida(s)`);
}
for (const [control, requeridos] of Object.entries(controles)) {
  const problemas = [];
  let aprobadas = 0;
  for (const clave of requeridos) {
    const a = archivos.get(clave);
    if (!a) { problemas.push(`${clave} ausente`); continue; }
    aprobadas += a.aprobadas;
    if (!a.aprobadas) problemas.push(`${clave} sin pruebas aprobadas`);
    if (a.fallidas) problemas.push(`${clave} con ${a.fallidas} fallida(s)`);
    if (a.omitidas) problemas.push(`${clave} con ${a.omitidas} omitida(s)`);
    if (clave.startsWith('e2e:')) {
      const faltan = proyectosE2e.filter(p => !a.proyectos.has(p));
      if (faltan.length) problemas.push(`${clave} sin ejecutar en ${faltan.join(', ')}`);
    }
  }
  if (problemas.length) { correcto = false; console.log(`NO     ${control}: ${problemas.join('; ')}`); }
  else console.log(`100 %  ${control}: ${requeridos.length} archivos, ${aprobadas} pruebas aprobadas, 0 fallidas, 0 omitidas`);
}
const resumen = [...archivos].filter(([c]) => !c.includes('#')).reduce((t, [, a]) => ({ a: t.a + a.aprobadas, f: t.f + a.fallidas, o: t.o + a.omitidas }), { a: 0, f: 0, o: 0 });
console.log(`Total: ${resumen.a} aprobadas, ${resumen.f} fallidas, ${resumen.o} omitidas en ${informes.length} informe(s).`);
process.exit(correcto ? 0 : 1);
