import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import type { crearAplicacionCompleta005 } from '../../../src/composicion/aplicacion-005.js';
import { crearAplicacionCompleta007 } from '../../../src/composicion/aplicacion-007.js';
import { aplicarMigracion007 } from '../../../src/composicion/persistencia-007.js';
import type { InterpreteNecesidad007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { crearDemostracion007 } from '../../../src/modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { escenario004, elegirDe, montar004, type Entorno004 } from '../../soporte/contratacion/escenarios.js';
import { categorias003 } from '../../soporte/solicitudes-cotizaciones/datos.js';
import { interpreteSimulado } from '../../soporte/asistente-ia/interprete-simulado.js';

/**
 * T033 (opción B, ejecutada en T040) · CA-IA-19 / SC-706. La composición `oferta-007` se monta dos veces sobre el entorno integrado de la 003 (PostgreSQL y
 * Garage reales, base `ayacucho_003_test_*` y prefijo de pruebas propios), una con el adaptador A y otra con el B. Con cada adaptador se repite la misma
 * regresión definida: interpretación → confirmación de la búsqueda → solicitud, cotización, elección y confirmación de la contratación (004) → unicidad.
 * El resultado observable debe ser idéntico; un GET vacío de contrataciones no se considera suficiente.
 *
 * Requiere el proyecto `ayacucho-003-validacion` en marcha y autorización del PO (procedimiento-t040.md, fase A).
 */
const descripciones = { obra: 'Quiero reparar el muro de mi casa', sanitaria: 'Hay que revisar las tuberías del baño' } as const;

/** A: simulador tabular con los nombres exactos del catálogo de la 003. */
const adaptadorA = interpreteSimulado({ responder: texto => ({
  [descripciones.obra]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Construcción y obra' }] },
  [descripciones.sanitaria]: { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'Instalaciones sanitarias', padre: 'Construcción y obra' }] },
} as Record<string, unknown>)[texto] ?? { estado: 'SIN_CLASIFICACION' } });

/** B: otra implementación (palabras clave, grafías distintas, latencia y cota propias). WasiMaki normaliza y resuelve contra su catálogo. */
function adaptadorPorPalabras(): InterpreteNecesidad007 & { llamadas(): number } {
  let llamadas = 0;
  return {
    llamadas: () => llamadas,
    cotaEntrada: texto => 300 + 2 * texto.length,
    async interpretar(texto, { signal, plazoMs }) {
      signal.throwIfAborted();
      llamadas++;
      await esperar(Math.min(25, plazoMs), undefined, { signal });
      if (/tuber[ií]as/i.test(texto)) return { estado: 'PROPUESTA', sugerencias: [{ nombre: ' INSTALACIONES SANITARIAS ', padre: 'construccion y obra', filtro: 'categoria' }] };
      if (/muro/i.test(texto)) return { estado: 'PROPUESTA', sugerencias: [{ filtro: 'categoria', nombre: 'CONSTRUCCION Y OBRA' }] };
      return { estado: 'SIN_CLASIFICACION' };
    },
  };
}
const adaptadorB = adaptadorPorPalabras();

/** `oferta-007` con el adaptador indicado sobre la base de la 003 (migración 007 aditiva), en lugar de la composición por omisión de `montar004`. */
const con = (interprete: InterpreteNecesidad007) => (async (config: Parameters<typeof crearAplicacionCompleta007>[0], opciones: Omit<Parameters<typeof crearAplicacionCompleta007>[1], 'asistencia'>) => {
  await aplicarMigracion007(config.databaseUrl);
  const demostracion = randomUUID();
  const app = await crearAplicacionCompleta007(config, { ...opciones, asistencia: { modo: 'simulada', demostracion, interprete, limites: { minutoCuenta: 20, diaCuenta: 20 } } });
  await crearDemostracion007(app.db, demostracion);
  return app;
}) as unknown as typeof crearAplicacionCompleta005;

/** Recorrido de búsqueda y contratación definido. Devuelve solo valores estables entre bases (sin identificadores aleatorios). */
async function recorrido(e: Entorno004) {
  const cliente = await e.token(e.datos.clientes.clienteUno);
  const interpretar = (descripcion: string) => e.http.post('/api/v1/busquedas/interpretacion').set('Origin', e.config.origen)
    .set('Authorization', `Bearer ${cliente}`).set('Idempotency-Key', randomUUID()).send({ descripcion });
  const obra = await interpretar(descripciones.obra);
  const sanitaria = await interpretar(descripciones.sanitaria);
  const alternativa = obra.body.alternativas?.[0] as { filtro: 'categoria'; clasificacionId: string } | undefined;
  const confirmada = await e.http.post('/api/v1/busquedas/confirmacion').set('Origin', e.config.origen).set('Authorization', `Bearer ${cliente}`)
    .send({ tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: alternativa?.clasificacionId } });
  const manual = await e.http.get(`/api/v1/servicios?categoria=${categorias003.A}`);

  // Contratación (004) en la clasificación confirmada: solicitud abierta, dos cotizaciones, elección, confirmación del prestador y unicidad.
  const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
  const solicitud = await e.solicitud(s.clienteToken, s.solicitudId);
  const elegida = await elegirDe(e, s, 'ana');
  const confirmacion = await e.confirmar(s.cotizaciones.ana!.token, elegida.body.contratacionId, { version: elegida.body.version });
  const segunda = await elegirDe(e, s, 'beto');
  const despues = await e.solicitud(s.clienteToken, s.solicitudId);
  const listaCliente = await e.contrataciones(s.clienteToken);
  const listaPrestador = await e.contrataciones(s.cotizaciones.ana!.token);
  const propia = (listaCliente.body.elementos as { contratacionId: string; estado: string }[]).filter(c => c.contratacionId === elegida.body.contratacionId);
  return {
    interpretacion: [obra.status, obra.body.estado, obra.body.alternativas, sanitaria.status, sanitaria.body.estado, sanitaria.body.alternativas],
    confirmacionBusqueda: [confirmada.status, confirmada.body.tipo, JSON.stringify(confirmada.body.resultados) === JSON.stringify(manual.body), confirmada.body.resultados?.total],
    solicitudEnClasificacionConfirmada: solicitud.body.categoriaId === alternativa?.clasificacionId,
    eleccion: [elegida.status, elegida.body.estado],
    confirmacionPrestador: [confirmacion.status, confirmacion.body.estado, confirmacion.body.rol],
    unicidad: [segunda.status, segunda.body.codigo],
    solicitudFinal: despues.body.estado,
    listas: [listaCliente.status, propia.map(c => c.estado), listaPrestador.status, (listaPrestador.body.elementos as { contratacionId: string }[]).some(c => c.contratacionId === elegida.body.contratacionId)],
  };
}

let a: Entorno004; let b: Entorno004;
beforeAll(async () => {
  [a, b] = await Promise.all([montar004({ crear: con(adaptadorA) }), montar004({ crear: con(adaptadorB) })]);
}, 300000);
afterAll(async () => { await Promise.all([a?.cerrar(), b?.cerrar()]); }, 120000);

describe('CA-IA-19 · regresión de búsqueda y contratación con cada adaptador', () => {
  test('ambos adaptadores producen el mismo recorrido completo y correcto, con un envío por interpretación', async () => {
    const [ra, rb] = await Promise.all([recorrido(a), recorrido(b)]);
    expect(ra).toEqual({
      interpretacion: [200, 'PROPUESTA', [expect.objectContaining({ filtro: 'categoria', clasificacionId: categorias003.A, nombre: 'Construcción y obra' })],
        200, 'PROPUESTA', [expect.objectContaining({ clasificacionId: categorias003.A1, nombre: 'Instalaciones sanitarias', nombrePadre: 'Construcción y obra' })]],
      confirmacionBusqueda: [200, 'servicios', true, expect.any(Number)],
      solicitudEnClasificacionConfirmada: true,
      eleccion: [201, 'EN_CONFIRMACION'],
      confirmacionPrestador: [200, 'CONFIRMADA', 'PRESTADOR'],
      unicidad: [409, 'CONTRATACION_ACTIVA_EXISTENTE'],
      solicitudFinal: 'CONTRATADA',
      listas: [200, ['CONFIRMADA'], 200, true],
    });
    expect(rb).toEqual(ra);
    expect([adaptadorA.llamadas(), adaptadorB.llamadas()]).toEqual([2, 2]);
  }, 240000);
});
