import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anchos003, navegadores003 } from './independencia-003.mjs';

const [archivo, modo] = process.argv.slice(2);
const listado = modo === '--listado';
const reporte = JSON.parse(readFileSync(archivo, 'utf8'));
const esperados = navegadores003.flatMap(navegador => anchos003.map(ancho => navegador + '-' + ancho)).sort();
assert.equal(esperados.length, 9);
assert.deepEqual(reporte.config.projects.map(proyecto => proyecto.name).sort(), esperados);
assert.equal(reporte.suites.length, 1, 'T053 debe seleccionar un solo archivo.');
assert.match(reporte.suites[0].file, /^notificaciones[\\/]notificaciones\.spec\.ts$/);

function leerCasos(suite) {
  return [...(suite.specs ?? []), ...(suite.suites ?? []).flatMap(leerCasos)];
}

const especificaciones = leerCasos(reporte.suites[0]);
assert.equal(especificaciones.length, 6);
assert.equal(especificaciones.filter(caso => /^(Sesión vencida|Destino que ya no está disponible):/.test(caso.title)).length, 2);
for (const especificacion of especificaciones) {
  assert.deepEqual(especificacion.tests.map(caso => caso.projectName).sort(), esperados);
  if (listado) continue;
  for (const caso of especificacion.tests) {
    assert.equal(caso.status, 'expected');
    assert.deepEqual(caso.results.map(ejecucion => ejecucion.status), ['passed']);
  }
}
for (const proyecto of esperados) console.log(proyecto + (listado ? ': 6 seleccionadas' : ': 6/6 aprobadas'));
console.log(listado ? 'T053: 54 seleccionadas en 9 proyectos.' : 'T053: 54/54 aprobadas en 9 proyectos.');
