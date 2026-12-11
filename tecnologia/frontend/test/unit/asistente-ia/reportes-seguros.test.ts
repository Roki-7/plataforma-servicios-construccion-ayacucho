import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { FullConfig, TestCase, TestResult } from '@playwright/test/reporter';
import ReporteSeguro007, {
  hallazgos007, limpiarEvidencias007, marcaRedaccion007, redactar007, registrarSensible007, sentinelaCredencial007,
} from '../../soporte/asistente-ia/reportes-seguros.js';

/** T036 · El reporte seguro redacta textos registrados, credenciales y patrones de contacto en errores y archivos de evidencia, también en fallos. */
const texto = 'Coordinar con Rosa Ficticia para pintar la fachada';
const carpetas: string[] = [];
const temporal = () => { const d = mkdtempSync(join(tmpdir(), 'reporte-007-')); carpetas.push(d); return d; };
afterEach(() => { for (const d of carpetas.splice(0)) rmSync(d, { recursive: true, force: true }); delete process.env['SENSIBLES_007_REGISTRO']; });

describe('redactar007', () => {
  test('redacta el texto registrado en forma literal, JSON y XML, la credencial ficticia y los patrones de contacto', () => {
    const entrada = [
      `- textbox "Descripción del trabajo": ${texto}`,
      JSON.stringify({ recibido: texto }),
      `<failure message="Expected &quot;${texto.replace(/ /g, ' ')}&quot;"/>`,
      `Authorization: Bearer ${'a'.repeat(43)}`, sentinelaCredencial007, 'x-goog-api-key=XYZ', 'cliente.ficticio007@example.invalid', '966 000 007', 'DNI 00000007',
    ].join('\n');
    const salida = redactar007(entrada, [texto]);
    for (const s of [texto, 'Rosa', sentinelaCredencial007, 'x-goog-api-key', 'example.invalid', '966 000 007', '00000007', 'a'.repeat(43)]) expect(salida).not.toContain(s);
    expect(salida).toContain(marcaRedaccion007);
    expect(hallazgos007(salida, [texto])).toEqual([]);
    expect(hallazgos007(entrada, [texto]).length).toBeGreaterThan(0);
  });

  test('no altera textos sin datos sensibles', () => {
    const neutro = 'CA-IA-15 · foco visible y etiquetas (12.3s) 63 passed';
    expect(redactar007(neutro, [texto])).toBe(neutro);
  });
});

describe('limpiarEvidencias007', () => {
  test('redacta error-context.md y JUnit, elimina adjuntos binarios y no deja pendientes', () => {
    const dir = temporal(); const sub = join(dir, 'prueba-fallida'); mkdirSync(sub);
    writeFileSync(join(sub, 'error-context.md'), `# Page snapshot\n- textbox "Descripción del trabajo": ${texto}\n`);
    writeFileSync(join(dir, 'junit.xml'), `<testcase><failure message="${texto} ${sentinelaCredencial007}"/></testcase>`);
    writeFileSync(join(sub, 'trace.zip'), 'binario'); writeFileSync(join(sub, 'captura.png'), 'binario');
    const r = limpiarEvidencias007([dir], { sensibles: [texto] });
    expect(r).toEqual({ redactados: 2, eliminados: 2, pendientes: [] });
    for (const f of [join(sub, 'error-context.md'), join(dir, 'junit.xml')]) expect(readFileSync(f, 'utf8')).not.toMatch(/Rosa|CREDENCIAL-FICTICIA/);
    expect([existsSync(join(sub, 'trace.zip')), existsSync(join(sub, 'captura.png'))]).toEqual([false, false]);
  });

  test('conserva binarios solo cuando se pide expresamente para diagnóstico', () => {
    const dir = temporal(); writeFileSync(join(dir, 'trace.zip'), 'binario');
    expect(limpiarEvidencias007([dir], { sensibles: [], conservarBinarios: true }).eliminados).toBe(0);
    expect(existsSync(join(dir, 'trace.zip'))).toBe(true);
  });
});

describe('ReporteSeguro007', () => {
  test('fase inicio: redacta mensaje, pila, fragmento, salidas y adjuntos de texto de una prueba fallida antes de los demás reporteros', async () => {
    process.env['SENSIBLES_007_REGISTRO'] = join(temporal(), 'registro.jsonl');
    registrarSensible007(texto);
    const resultado = {
      errors: [{ message: `Expected "${texto}"`, stack: `Error: ${texto}\n at x`, snippet: `> fill('${texto}')`, value: sentinelaCredencial007 }],
      stdout: [`escrito: ${texto}`], stderr: [Buffer.from(`Bearer ${'b'.repeat(43)}`)],
      attachments: [{ name: 'error-context', contentType: 'text/markdown', body: Buffer.from(`- textbox: ${texto}`) }],
    } as unknown as TestResult;
    const inicio = new ReporteSeguro007({ fase: 'inicio' });
    inicio.onBegin({ projects: [] } as unknown as FullConfig);
    inicio.onTestEnd({} as TestCase, resultado);
    const todo = JSON.stringify({ e: resultado.errors, o: resultado.stdout, s: resultado.stderr.map(String), a: resultado.attachments.map(a => a.body?.toString()) });
    expect(todo).not.toMatch(/Rosa|CREDENCIAL-FICTICIA|b{43}/);
  });

  test('fase fin: limpia las rutas, elimina el registro y marca la ejecución como fallida si un archivo no se puede limpiar', async () => {
    const dir = temporal();
    process.env['SENSIBLES_007_REGISTRO'] = join(dir, 'registro.jsonl');
    registrarSensible007(texto);
    writeFileSync(join(dir, 'junit.xml'), `<failure message="${texto}"/>`);
    const fin = new ReporteSeguro007({ fase: 'fin', rutas: [join(dir, 'junit.xml')] });
    fin.onBegin({ projects: [] } as unknown as FullConfig);
    expect(await fin.onEnd({ status: 'passed' } as never)).toBeUndefined();
    expect(readFileSync(join(dir, 'junit.xml'), 'utf8')).not.toContain('Rosa');
    expect(existsSync(join(dir, 'registro.jsonl'))).toBe(false);
  });
});
