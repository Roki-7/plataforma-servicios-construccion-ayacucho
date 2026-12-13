import { afterEach, beforeEach, expect, test } from '@jest/globals';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { conDiagnostico } from '../../../src/compartido/infraestructura/diagnostico-fallos.js';
import { CatalogoLocal } from '../../../src/modulos/usuarios-acceso/infraestructura/seguridad/catalogo-contrasenas.js';
import { politicaNuevaContrasena } from '../../../src/modulos/usuarios-acceso/dominio/politica-contrasena.js';

const sha256 = (t: string) => createHash('sha256').update(t).digest('hex');
const comunes = JSON.stringify(['contrasena comun de prueba']);
const comprometidas = [createHash('sha1').update('comprometida de prueba completa').digest('hex').toUpperCase(), 'F'.repeat(40)].sort().map(l => l + '\n').join('');
let carpeta = '';
const manifiesto = () => join(carpeta, 'manifest.json');
async function escribirCorpus(): Promise<void> {
  await writeFile(join(carpeta, 'comunes.json'), comunes);
  await writeFile(join(carpeta, 'comprometidas.sha1'), comprometidas);
  await writeFile(manifiesto(), JSON.stringify({ version: 'prueba-1', fecha: '2026-12-08', tipo: 'fixture', aprobado: true,
    comunes: { archivo: 'comunes.json', sha256: sha256(comunes) }, comprometidas: { archivo: 'comprometidas.sha1', sha256: sha256(comprometidas), registros: 2 } }));
}
beforeEach(async () => { carpeta = await mkdtemp(join(tmpdir(), 'catalogo-recuperacion-')); });
afterEach(async () => { await rm(carpeta, { recursive: true, force: true }); });

test('montaje tardío: el corpus ausente al arrancar se recupera al aparecer, sin reiniciar el proceso', async () => {
  const eventos: string[] = [];
  const catalogo = new CatalogoLocal(manifiesto(), true, 0);
  await conDiagnostico('POST', '/cuentas', v => eventos.push(v), async () => {
    await expect(catalogo.inicializar()).rejects.toMatchObject({ http: 503 });
    expect(await catalogo.preparada()).toBe(false);
    await escribirCorpus();
    expect(await catalogo.preparada()).toBe(true);
    await expect(politicaNuevaContrasena('contrasena valida de prueba', 'contrasena valida de prueba', catalogo)).resolves.toBeUndefined();
    await expect(catalogo.rechazada('comprometida de prueba completa')).resolves.toBe(true);
  });
  expect(eventos.map(v => JSON.parse(v).etapa)).toContain('catalogo.disponibilidad');
  expect(eventos.join('').includes(carpeta)).toBe(false);
});

test('mtime alterado sin cambiar el contenido: se registra la integridad y se recupera tras verificar SHA-256', async () => {
  await escribirCorpus();
  const eventos: string[] = [];
  const catalogo = new CatalogoLocal(manifiesto(), true, 0); await catalogo.inicializar();
  const futuro = new Date(Date.now() + 120000);
  await utimes(join(carpeta, 'comprometidas.sha1'), futuro, futuro);
  await conDiagnostico('POST', '/cuentas', v => eventos.push(v), async () => { expect(await catalogo.preparada()).toBe(true); });
  expect(eventos.map(v => JSON.parse(v).etapa)).toEqual(['catalogo.integridad']);
});

test('contenido alterado: la reverificación lo rechaza y el registro sigue en 503', async () => {
  await escribirCorpus();
  const catalogo = new CatalogoLocal(manifiesto(), true, 0); await catalogo.inicializar();
  await writeFile(join(carpeta, 'comunes.json'), JSON.stringify(['otra lista no aprobada']));
  await conDiagnostico('POST', '/cuentas', () => undefined, async () => {
    expect(await catalogo.preparada()).toBe(false);
    await expect(politicaNuevaContrasena('contrasena valida de prueba', 'contrasena valida de prueba', catalogo)).rejects.toMatchObject({ http: 503 });
  });
});

test('la reverificación es única ante peticiones concurrentes y se acota por intervalo', async () => {
  const catalogo = new CatalogoLocal(manifiesto(), true, 60000);
  await conDiagnostico('POST', '/cuentas', () => undefined, async () => {
    await expect(catalogo.inicializar()).rejects.toMatchObject({ http: 503 });
    expect(await Promise.all([catalogo.preparada(), catalogo.preparada(), catalogo.preparada()])).toEqual([false, false, false]);
    await escribirCorpus();
    // Dentro del intervalo no se relee el corpus: evita una reverificación completa por petición mientras dura la indisponibilidad.
    expect(await catalogo.preparada()).toBe(false);
  });
});
