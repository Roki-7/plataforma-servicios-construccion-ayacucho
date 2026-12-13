import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';


const base = {
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  transform: {
    '^.+\\.tsx?$': [
      '@swc/jest',
      {
        jsc: {
          parser: { syntax: 'typescript', decorators: true },
          transform: {
            legacyDecorator: true,
            decoratorMetadata: true
          },
          target: 'es2023'
        },
        module: { type: 'es6' }
      }
    ]
  },
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  setupFilesAfterEnv: ['<rootDir>/test/soporte/jest.ts'],
};

const seleccionado = process.argv[process.argv.indexOf('--selectProjects') + 1];
const grupos = ['unit', 'integration', 'contract', 'architecture'];
const grupo = grupos.includes(seleccionado) ? seleccionado : 'todos';

/**
 * Aislamiento de evidencias por especificación (incidente 007 del 2026-12-08: ejecuciones de la 007 sin `EVIDENCIA_JEST` sobrescribieron JUnit de
 * `evidencia/001` y una integración completa sobrescribió `evidencia/003/t090/matriz-pr04.json`). Sin contexto 007 el comportamiento de 001–006 no cambia.
 * En contexto 007 (`WASIMAKI_ESPECIFICACION=007` o rutas `asistente-ia` en la orden):
 *   - el destino por omisión es `evidencia/007` y se rechaza cualquier destino dentro de la evidencia de 001–006;
 *   - se rechaza la integración sin filtro `asistente-ia`, porque suites de 002/003 escriben evidencia propia en rutas fijas (regresión T040, con autorización).
 */
const raizEvidencias = fileURLToPath(new URL('../.local/evidencia/', import.meta.url));
const argumentos = process.argv.slice(2);
const contexto007 = process.env['WASIMAKI_ESPECIFICACION'] === '007' || argumentos.some((a) => a.includes('asistente-ia'));
const dentroDe = (raiz, ruta) => { const d = relative(raiz, ruta); return d === '' || !(isAbsolute(d) || d === '..' || d.startsWith(`..${sep}`)); };
function destinoEvidencia() {
  const pedido = process.env['EVIDENCIA_JEST'];
  if (!contexto007) return pedido ?? '../.local/evidencia/001';
  const destino = resolve(pedido || join(raizEvidencias, '007'));
  for (const n of ['001', '002', '003', '004', '005', '006']) {
    if (dentroDe(join(raizEvidencias, n), destino)) throw new Error(`Evidencia 007: el destino ${destino} pertenece a la evidencia histórica ${n}.`);
  }
  const conIntegracion = !argumentos.includes('--selectProjects') || argumentos.includes('integration');
  const filtrada = argumentos.some((a) => a.includes('asistente-ia'));
  if (conIntegracion && !filtrada) {
    throw new Error('Evidencia 007: la integración solo se ejecuta filtrada por asistente-ia; la regresión de 001–006 (T040) requiere autorización y sus propios destinos.');
  }
  return destino;
}

export default {
  projects: grupos.map((name) => ({
    ...base,
    displayName: name,
    testMatch: [`<rootDir>/test/${name}/**/*.spec.ts`]
  })),
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: destinoEvidencia(),
      outputName: `backend-${grupo}-junit.xml`,
      includeConsoleOutput: false
    }]
  ],
};
