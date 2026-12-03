import { describe, expect, test } from '@jest/globals';
import { ErrorAplicacion } from '../../../src/compartido/dominio/errores.js';
import { sqlstate } from '../../../src/compartido/dominio/condicion-bd.js';
import { solicitarCierre, finalizar, type Contratacion } from '../../../src/modulos/contrataciones/dominio/contratacion.js';
import { estadosDeContratacion, estadosTerminales } from '../../../src/modulos/contrataciones/dominio/estados.js';
import {
  atender, estadosDeObservacion, limitePorOmisionDeAbiertas, longitudMaximaDeTexto, longitudMinimaDeTexto, normalizarTexto, resolver, type Observacion,
} from '../../../src/modulos/seguimiento/dominio/observacion.js';
import { accionesPermitidas, rolesDeSeguimiento, type ConteoDeObservaciones } from '../../../src/modulos/seguimiento/dominio/acciones.js';
import { traducirCondicionSeguimiento, restriccionesDeSeguimiento } from '../../../src/modulos/seguimiento/dominio/errores.js';

// PR11 y reglas puras del dominio de Seguimiento (005): sin base de datos ni reloj real.
const t0 = new Date('2031-03-01T10:00:00.000Z'); const t1 = new Date('2031-03-01T11:00:00.000Z');
const contratacion: Contratacion = {
  id: '11111111-1111-4111-8111-111111111111', solicitudId: '22222222-2222-4222-8222-222222222222', cotizacionId: '33333333-3333-4333-8333-333333333333',
  clienteCuentaId: '44444444-4444-4444-8444-444444444444', prestadorId: '55555555-5555-4555-8555-555555555555', prestadorCuentaId: '66666666-6666-4666-8666-666666666666',
  estado: 'CONFIRMADA', causa: null, fechaLimite: t0, version: 2, creadaEn: t0, actualizadaEn: t0,
};
const abierta: Observacion = {
  id: '77777777-7777-4777-8777-777777777777', contratacionId: contratacion.id, numero: 1, autorCuentaId: contratacion.clienteCuentaId, texto: 'El zócalo quedó desnivelado.',
  estado: 'ABIERTA', respuesta: null, respondidaEn: null, respondidaPorCuentaId: null, resolucion: null, resueltaEn: null, resueltaPorCuentaId: null, version: 1, creadaEn: t0, actualizadaEn: t0,
};
const codigoDe = (f: () => unknown): string | undefined => { try { f(); } catch (e) { return e instanceof ErrorAplicacion ? e.codigo : `otro:${String(e)}`; } return undefined; };
const conteo = (abiertas: number, atendidas: number, resueltas = 0): ConteoDeObservaciones => ({ abiertas, atendidas, resueltas, total: abiertas + atendidas + resueltas });

describe('transiciones de la contratación (FR-501, FR-502)', () => {
  test('solicitar el cierre solo parte de CONFIRMADA, sube la versión y no muta el original', () => {
    const c = solicitarCierre(contratacion, t1);
    expect(c).toMatchObject({ estado: 'CIERRE_SOLICITADO', version: 3, actualizadaEn: t1 }); expect(contratacion.estado).toBe('CONFIRMADA');
    for (const estado of estadosDeContratacion.filter(e => e !== 'CONFIRMADA')) expect([estado, codigoDe(() => solicitarCierre({ ...contratacion, estado }, t1))]).toEqual([estado, 'ESTADO_INCOMPATIBLE']);
  });
  test('finalizar solo parte de CIERRE_SOLICITADO y deja la contratación FINALIZADA, terminal', () => {
    const c = finalizar({ ...contratacion, estado: 'CIERRE_SOLICITADO' }, t1);
    expect(c).toMatchObject({ estado: 'FINALIZADA', version: 3 }); expect(estadosTerminales).toContain(c.estado);
    for (const estado of estadosDeContratacion.filter(e => e !== 'CIERRE_SOLICITADO')) expect([estado, codigoDe(() => finalizar({ ...contratacion, estado }, t1))]).toEqual([estado, 'ESTADO_INCOMPATIBLE']);
  });
});

describe('texto de observaciones y respuestas (R-04)', () => {
  test('acepta de 10 a 1000 caracteres, recorta y normaliza saltos de línea', () => {
    expect(normalizarTexto('texto', '  1234567890  ')).toBe('1234567890');
    expect(normalizarTexto('texto', 'primera línea\r\nsegunda línea')).toBe('primera línea\nsegunda línea');
    expect(normalizarTexto('texto', 'a'.repeat(longitudMaximaDeTexto))).toHaveLength(longitudMaximaDeTexto);
  });
  test('rechaza menos de 10, más de 1000, vacío, no texto, marcado y caracteres de control, con DATOS_INVALIDOS sin reflejar el valor', () => {
    const rechazos: unknown[] = ['corto', '         ', '', 'a'.repeat(longitudMaximaDeTexto + 1), 12345678901, null, undefined, '<b>texto con marcado</b>', 'texto con control \u0007 dentro'];
    for (const v of rechazos) {
      let error: unknown; try { normalizarTexto('texto', v); } catch (e) { error = e; }
      expect([String(v).slice(0, 20), error instanceof ErrorAplicacion && error.codigo]).toEqual([String(v).slice(0, 20), 'DATOS_INVALIDOS']);
      if (typeof v === 'string' && v.trim().length > 5) expect(JSON.stringify((error as ErrorAplicacion).detalles) + (error as ErrorAplicacion).message).not.toContain(v.trim().slice(0, 12));
    }
    expect(longitudMinimaDeTexto).toBe(10);
  });
  test('cuenta caracteres, no unidades UTF-16: nueve emojis son nueve caracteres y diez, válidos', () => {
    expect(codigoDe(() => normalizarTexto('texto', '😀'.repeat(9)))).toBe('DATOS_INVALIDOS');
    expect(codigoDe(() => normalizarTexto('texto', '😀'.repeat(10)))).toBeUndefined();
  });
});

describe('ciclo de la observación (FR-504 a FR-507)', () => {
  test('ABIERTA → ATENDIDA con una sola respuesta, sube la versión y no muta el original', () => {
    const a = atender(abierta, 'Corregido el desnivel.', 1, contratacion.prestadorCuentaId, t1);
    expect(a).toMatchObject({ estado: 'ATENDIDA', respuesta: 'Corregido el desnivel.', respondidaEn: t1, respondidaPorCuentaId: contratacion.prestadorCuentaId, version: 2, texto: abierta.texto, autorCuentaId: abierta.autorCuentaId });
    expect(abierta.estado).toBe('ABIERTA');
    expect(codigoDe(() => atender(a, 'otra respuesta distinta', 2, contratacion.prestadorCuentaId, t1))).toBe('OBSERVACION_NO_ABIERTA');
  });
  test('atender con una versión vieja es VERSION_DESACTUALIZADA', () => {
    expect(codigoDe(() => atender(abierta, 'Corregido el desnivel.', 0, contratacion.prestadorCuentaId, t1))).toBe('VERSION_DESACTUALIZADA');
  });
  test('ATENDIDA → RESUELTA por el cliente; no hay reapertura ni se resuelve lo abierto o lo ya resuelto', () => {
    const a = atender(abierta, 'Corregido el desnivel.', 1, contratacion.prestadorCuentaId, t1);
    const r = resolver(a, 2, contratacion.clienteCuentaId, t1);
    expect(r).toMatchObject({ estado: 'RESUELTA', resolucion: 'CLIENTE', resueltaPorCuentaId: contratacion.clienteCuentaId, version: 3, respuesta: 'Corregido el desnivel.' });
    expect(codigoDe(() => resolver(abierta, 1, contratacion.clienteCuentaId, t1))).toBe('OBSERVACION_NO_ATENDIDA');
    expect(codigoDe(() => resolver(r, 3, contratacion.clienteCuentaId, t1))).toBe('OBSERVACION_NO_ATENDIDA');
    expect(codigoDe(() => resolver(a, 1, contratacion.clienteCuentaId, t1))).toBe('VERSION_DESACTUALIZADA');
  });
  test('los estados son exactamente tres y el límite por omisión de abiertas es 10, sin tope del total', () => {
    expect(estadosDeObservacion).toEqual(['ABIERTA', 'ATENDIDA', 'RESUELTA']);
    expect(limitePorOmisionDeAbiertas).toBe(10);
  });
});

describe('PR11 · acciones permitidas por estado × papel × observaciones', () => {
  test('matriz completa de los siete estados: solo CONFIRMADA y CIERRE_SOLICITADO ofrecen acciones', () => {
    for (const estado of estadosDeContratacion) for (const rol of rolesDeSeguimiento) {
      const acciones = accionesPermitidas(estado, rol, conteo(1, 1), 10);
      if (estado === 'CONFIRMADA') expect(acciones).toEqual(rol === 'PRESTADOR' ? ['SOLICITAR_CIERRE'] : []);
      else if (estado === 'CIERRE_SOLICITADO') expect(acciones.length).toBeGreaterThan(0);
      else expect([estado, rol, acciones]).toEqual([estado, rol, []]);
    }
  });
  test('en CIERRE_SOLICITADO el prestador solo atiende si hay abiertas y nunca da conformidad ni observa', () => {
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'PRESTADOR', conteo(2, 0), 10)).toEqual(['ATENDER_OBSERVACION']);
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'PRESTADOR', conteo(0, 3), 10)).toEqual([]);
  });
  test('el cliente observa mientras haya menos abiertas que el límite, resuelve si hay atendidas y da conformidad solo sin abiertas', () => {
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'CLIENTE', conteo(0, 0), 10)).toEqual(['REGISTRAR_OBSERVACION', 'DAR_CONFORMIDAD']);
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'CLIENTE', conteo(0, 2, 5), 10)).toEqual(['REGISTRAR_OBSERVACION', 'RESOLVER_OBSERVACION', 'DAR_CONFORMIDAD']);
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'CLIENTE', conteo(1, 0), 10)).toEqual(['REGISTRAR_OBSERVACION']);
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'CLIENTE', conteo(10, 1), 10)).toEqual(['RESOLVER_OBSERVACION']);
  });
  test('sin tope del total: con cientos de resueltas el cliente sigue pudiendo observar y dar conformidad', () => {
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'CLIENTE', conteo(0, 0, 500), 10)).toEqual(['REGISTRAR_OBSERVACION', 'DAR_CONFORMIDAD']);
  });
  test('un límite configurado distinto se respeta', () => {
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'CLIENTE', conteo(3, 0), 3)).toEqual([]);
    expect(accionesPermitidas('CIERRE_SOLICITADO', 'CLIENTE', conteo(2, 0), 3)).toEqual(['REGISTRAR_OBSERVACION']);
  });
});

describe('traducción de condiciones de base de datos', () => {
  test('55P03 y la violación del número único se traducen a CONFLICTO_CONCURRENTE; lo demás no se oculta', () => {
    expect(traducirCondicionSeguimiento({ sqlstate: sqlstate.bloqueoNoDisponible })?.codigo).toBe('CONFLICTO_CONCURRENTE');
    expect(traducirCondicionSeguimiento({ sqlstate: sqlstate.violacionUnica, restriccion: restriccionesDeSeguimiento.numeroUnico })?.codigo).toBe('CONFLICTO_CONCURRENTE');
    expect(traducirCondicionSeguimiento({ sqlstate: sqlstate.violacionUnica, restriccion: 'otra_restriccion' })).toBeUndefined();
    expect(traducirCondicionSeguimiento({ sqlstate: sqlstate.violacionCheck, restriccion: 'seguimiento_observaciones_texto' })).toBeUndefined();
  });
});
