/**
 * INC-007-04: las mediciones de US2 (T025/T030) de cada ejecución de Playwright 007 van a una carpeta propia derivada del JUnit explícito de esa ejecución
 * (`<junit>-us2-mediciones`), nunca a la carpeta compartida `evidencia/007/us2-mediciones`, que conserva la evidencia anterior. Cada archivo se crea con `wx`:
 * si ya existe, la escritura falla en lugar de sobrescribirlo.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';

const proyectoValido = /^(chromium|firefox|webkit)-\d{3,4}$/;

/** Carpeta de mediciones de esta ejecución: hermana del JUnit pedido y dentro de la evidencia 007. */
export function carpetaMediciones007(junit: string | undefined, raiz: string): string {
  if (!junit) throw new Error('Las mediciones de US2 requieren PLAYWRIGHT_JUNIT_OUTPUT_FILE para derivar una carpeta nueva y exclusiva.');
  const archivo = resolve(junit);
  const carpeta = resolve(dirname(archivo), `${basename(archivo, extname(archivo))}-us2-mediciones`);
  const relativa = relative(resolve(raiz), carpeta);
  if (relativa === '' || isAbsolute(relativa) || relativa === '..' || relativa.startsWith(`..${sep}`)) {
    throw new Error('Las mediciones de US2 deben quedar dentro de la evidencia 007.');
  }
  return carpeta;
}

/** Guarda las mediciones de un proyecto sin sobrescribir nada; devuelve la ruta creada. */
export function guardarMediciones007(carpeta: string, proyecto: string, datos: unknown): string {
  if (!proyectoValido.test(proyecto)) throw new Error('Proyecto de Playwright no válido para las mediciones de US2.');
  mkdirSync(carpeta, { recursive: true });
  const destino = resolve(carpeta, `${proyecto}.json`);
  writeFileSync(destino, JSON.stringify(datos, null, 2), { flag: 'wx' });
  return destino;
}
