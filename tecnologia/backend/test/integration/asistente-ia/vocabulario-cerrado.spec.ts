import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { CandidataVocabulario007, ControlInterpretacion007, InterpreteNecesidad007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { montar007, validador007, type Entorno007 } from '../../soporte/asistente-ia/aplicacion.js';
import { catalogoFicticio007 as c } from '../../soporte/asistente-ia/fixtures.js';

/**
 * Decisión I-4, opción A · Vocabulario cerrado sobre PostgreSQL aislado y la composición `oferta-007` con un simulador. Verifica que la lista enviada
 * sale del catálogo vigente (sin inactivas ni hijas de inactivas), que la respuesta se valida contra esa lista y contra los identificadores oficiales,
 * que sin clasificación válida se pide aclarar o se ofrece la vía manual, y que el consumo y la concurrencia respetan D-704a (896 000 por intento).
 */
const vocabularios: (readonly CandidataVocabulario007[])[] = [];
let respuesta: (texto: string, control: ControlInterpretacion007) => unknown = () => ({ estado: 'SIN_CLASIFICACION' });
let llamadas = 0;
const simulador: InterpreteNecesidad007 = {
  cotaEntrada: (texto, v) => 128 + [...texto].length + 4 * (v?.length ?? 0),
  async interpretar(texto, control) {
    llamadas++;
    vocabularios.push(control.vocabulario ?? []);
    await new Promise(r => setTimeout(r, 20));
    return respuesta(texto, control);
  },
};

let e: Entorno007; let validar: Awaited<ReturnType<typeof validador007>>;
beforeAll(async () => { e = await montar007({ interprete: simulador }); validar = await validador007(); }, 180000);
afterAll(async () => { await e?.cerrar(); });
beforeEach(async () => {
  vocabularios.length = 0; llamadas = 0;
  respuesta = () => ({ estado: 'SIN_CLASIFICACION' });
  await e.aplicacion.db.query('DELETE FROM catalogo_asistencia_intentos WHERE demostracion=$1', [e.demostracion]);
  await e.aplicacion.db.query(`UPDATE catalogo_asistencia_demostraciones SET intentos=0, coste=0, fallos_consecutivos=0, pausa_hasta=NULL,
    concesion_intento=NULL, concesion_hasta=NULL WHERE id=$1`, [e.demostracion]);
  await e.aplicacion.db.query('UPDATE catalogo_clasificaciones SET activa=true WHERE id=$1', [c.pintura]);
});
const consumo = async () => (await e.aplicacion.db.query('SELECT intentos, coste FROM catalogo_asistencia_demostraciones WHERE id=$1', [e.demostracion]))[0] as { intentos: number; coste: string };
const conforme = (cuerpo: unknown) => { const r = validar('C007Interpretacion', cuerpo); expect([r.valido, r.errores.slice(0, 2)]).toEqual([true, []]); };

describe('lista cerrada construida con el catálogo vigente', () => {
  it('envía exactamente las 8 clasificaciones vigentes con su padre oficial, sin inactivas ni hijas de una categoría inactiva', async () => {
    const r = await e.interpretar('Necesito pintar la sala');
    expect(r.status).toBe(200);
    expect(vocabularios).toHaveLength(1);
    const enviados = [...vocabularios[0]!].map(v => `${v.nombre}|${v.padre ?? ''}`).sort();
    expect(enviados).toEqual(['Albañilería|Construcción', 'Construcción|', 'Electricidad|', 'Mantenimiento|', 'Pintura|', 'Plomería|',
      'Reparación|Construcción', 'Reparación|Mantenimiento'].sort());
  });

  it('el vocabulario sigue al catálogo: una clasificación desactivada deja de enviarse en la siguiente solicitud', async () => {
    await e.aplicacion.db.query('UPDATE catalogo_clasificaciones SET activa=false WHERE id=$1', [c.pintura]);
    await e.interpretar('Necesito pintar la sala');
    expect(vocabularios[0]!.some(v => v.nombre === 'Pintura')).toBe(false);
  });
});

describe('validación de la respuesta contra la lista y los identificadores oficiales', () => {
  it('un homónimo con su padre se resuelve al identificador oficial vigente', async () => {
    respuesta = () => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Reparación', padre: 'Mantenimiento' }] });
    const r = await e.interpretar('Hay que reparar la casa por mantenimiento');
    expect(r.status).toBe(200); conforme(r.body);
    expect(r.body).toEqual({ estado: 'PROPUESTA', alternativas: [{ filtro: 'categoria', clasificacionId: c.reparacionMantenimiento, nombre: 'Reparación',
      categoriaPadreId: c.mantenimiento, nombrePadre: 'Mantenimiento' }] });
  });

  it('una clasificación existente pero inactiva (fuera de la lista) no se aplica: sin clasificación, con la vía manual, y el intento cuenta', async () => {
    respuesta = () => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Trabajo retirado' }, { filtro: 'categoria', nombre: 'Trabajo heredado', padre: 'Rama cerrada' }] });
    const r = await e.interpretar('Un trabajo de una rama retirada');
    expect(r.status).toBe(200); conforme(r.body);
    expect(r.body.estado).toBe('SIN_CLASIFICACION');
    expect(r.body.mensaje).toMatch(/filtros de búsqueda/);
    expect(await consumo()).toEqual({ intentos: 1, coste: '1254400' });
  });

  it('una descripción insuficiente pide aclaración', async () => {
    respuesta = () => ({ estado: 'ACLARACION_NECESARIA' });
    const r = await e.interpretar('Necesito que vengan a ver');
    expect([r.status, r.body.estado]).toEqual([200, 'ACLARACION_NECESARIA']); conforme(r.body);
  });

  it('un error del intérprete responde 503 con la búsqueda manual disponible y el intento queda contabilizado', async () => {
    respuesta = () => { throw new Error('fallo simulado'); };
    const r = await e.interpretar('Arreglar el caño de la cocina');
    expect([r.status, r.body.codigo]).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE']);
    expect(await consumo()).toEqual({ intentos: 1, coste: '1254400' });
    expect((await e.manual('servicios', `categoria=${c.plomeria}`)).status).toBe(200);
  });
});

describe('consumo y concurrencia (D-704a)', () => {
  it('seis solicitudes simultáneas de la misma cuenta en dos sesiones: solo 3 llegan al intérprete y se reservan 3 × 896 000', async () => {
    respuesta = () => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería' }] });
    const tokens = [e.datos.tokens.cliente, e.datos.tokens.segunda];
    const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => e.interpretar(`Gotea el caño número ${i}`, tokens[i % 2])));
    expect(rs.filter(r => r.status === 200)).toHaveLength(3);
    expect(rs.filter(r => r.status === 429).map(r => r.body.codigo)).toEqual(Array(3).fill('LIMITE_ASISTENCIA_ALCANZADO'));
    expect(llamadas).toBe(3);
    expect(vocabularios.every(v => v.length === 8)).toBe(true);
    expect(await consumo()).toEqual({ intentos: 3, coste: '3763200' });
  });

  it('el corte económico de US$2 llega antes de 3 000 intentos con la reserva de D-704a: el intento 1 594 es el último', async () => {
    respuesta = () => ({ estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Plomería' }] });
    await e.aplicacion.db.query('UPDATE catalogo_asistencia_demostraciones SET intentos=1593, coste=$2 WHERE id=$1', [e.demostracion, 1593 * 1_254_400]);
    expect((await e.interpretar('Gotea el caño')).status).toBe(200);
    const r = await e.interpretar('Gotea la ducha', e.datos.tokens.doble);
    expect([r.status, r.body.codigo]).toEqual([429, 'PRESUPUESTO_ASISTENCIA_AGOTADO']);
    expect(llamadas).toBe(1);
    expect(await consumo()).toEqual({ intentos: 1594, coste: String(1594 * 1_254_400) });
    expect(1594 * 1_254_400 + 1_254_400).toBeGreaterThan(2_000_000_000);
  });

  it('un rechazo previo (texto con datos personales) no lee la lista, no reserva ni llama', async () => {
    const r = await e.interpretar('Llamar a Juan Pérez Quispe al 987 654 321');
    expect(r.status).toBe(422);
    expect(llamadas).toBe(0);
    expect(await consumo()).toEqual({ intentos: 0, coste: '0' });
  });
});
