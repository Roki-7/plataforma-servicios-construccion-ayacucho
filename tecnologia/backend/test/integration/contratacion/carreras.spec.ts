import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, hora, montar004, relojControlable, type Entorno004, type Escenario004 } from '../../soporte/contratacion/escenarios.js';

// T052 · Todas las parejas de operaciones sobre una selección pendiente, lanzadas a la vez con la API real y PostgreSQL real: confirmar, rechazar, retirar, vencer, editar la
// solicitud con un cambio relevante, cerrarla, actualizar la cotización y retirarla. Sea cual sea el orden de llegada, el resultado cumple los invariantes de FR-404 y
// FR-420: ninguna respuesta es un error del servidor, la contratación termina en un solo estado, la bandera de selección y la solicitud son coherentes con él y el historial
// tiene exactamente las transiciones de ese estado. No hay bloqueo indefinido: cada ronda termina dentro del límite de la prueba.
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

interface Respuesta { status: number; body: { codigo?: string } }
type Operacion = (s: Escenario004, contratacionId: string, ronda: number) => Promise<Respuesta>;
const operaciones: Record<string, Operacion> = {
  confirmar: (s, id) => e.confirmar(s.cotizaciones.ana!.token, id, { version: 1 }),
  rechazar: (s, id) => e.rechazar(s.cotizaciones.ana!.token, id, { version: 1 }),
  retirar: (s, id) => e.retirar(s.clienteToken, id, { version: 1 }),
  vencer: async () => { await e.vencer(); return { status: 200, body: {} }; },
  editar: (s, _id, ronda) => e.editar(s.clienteToken, s.solicitudId, { version: s.version, descripcion: `Cambio relevante de la ronda ${ronda} para el muro del patio.` }),
  cerrar: (s) => e.cerrarSolicitud(s.clienteToken, s.solicitudId, { version: s.version }),
  actualizarCotizacion: (s) => e.actualizarCotizacion(s.cotizaciones.ana!.token, s.cotizaciones.ana!.cotizacionId, { ...s.cotizaciones.ana!.cuerpo, alcance: 'Alcance ajustado durante la selección.', versionCotizacion: s.cotizaciones.ana!.version }),
  retirarCotizacion: (s) => e.retirarCotizacion(s.cotizaciones.ana!.token, s.cotizaciones.ana!.cotizacionId, { versionCotizacion: s.cotizaciones.ana!.version }),
};
const nombres = Object.keys(operaciones);
const parejas = nombres.flatMap((a, i) => nombres.slice(i + 1).map(b => [a, b] as const));
const causaPorOperacion: Record<string, string> = { retirar: 'SELECCION_RETIRADA', editar: 'SOLICITUD_EDITADA', cerrar: 'SOLICITUD_CERRADA' };
const RONDAS = 3;

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];

describe('parejas de operaciones sobre una selección pendiente', () => {
  test.each(parejas)('%s × %s: exactamente un resultado coherente, sin errores del servidor', async (a, b) => {
    for (let ronda = 0; ronda < RONDAS; ronda += 1) {
      const s = await escenario004(e);
      const elegida = await elegirDe(e, s, 'ana').expect(201);
      const id = elegida.body.contratacionId as string;
      // Con `vencer` en la pareja la carrera se corre en el último instante del plazo: ambas salidas son posibles y las dos deben ser coherentes.
      if (a === 'vencer' || b === 'vencer') reloj.avanzar(24 * hora - 1);
      const respuestas = await Promise.all([operaciones[a]!(s, id, ronda), operaciones[b]!(s, id, ronda)]);
      expect(respuestas.every(r => [200, 201, 409, 422].includes(r.status))).toBe(true);
      if (a === 'vencer' || b === 'vencer') { reloj.avanzar(2); await e.vencer(); }

      const [c] = await filas('SELECT estado, causa FROM contrataciones WHERE id = $1', id) as { estado: string; causa: string | null }[];
      const estado = c!.estado;
      expect(['EN_CONFIRMACION', 'CONFIRMADA', 'RECHAZADA', 'VENCIDA', 'CANCELADA']).toContain(estado);
      const pendiente = estado === 'EN_CONFIRMACION';
      const solicitud = ((await filas('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId))[0] as { estado: string }).estado;
      expect((await filas('SELECT id FROM cotizaciones WHERE solicitud_id = $1 AND seleccion_pendiente', s.solicitudId)).length).toBe(pendiente ? 1 : 0);
      expect((await filas("SELECT id FROM contrataciones WHERE solicitud_id = $1 AND estado IN ('EN_CONFIRMACION','CONFIRMADA')", s.solicitudId)).length).toBe(pendiente || estado === 'CONFIRMADA' ? 1 : 0);
      expect(solicitud === 'CONTRATADA').toBe(estado === 'CONFIRMADA');
      expect((await filas('SELECT id FROM contrataciones_transiciones WHERE contratacion_id = $1', id)).length).toBe(pendiente ? 1 : 2);
      if (estado === 'CANCELADA') expect([a, b].map(o => causaPorOperacion[o]).filter(Boolean)).toContain(c!.causa);
      if (estado === 'VENCIDA') expect([a, b]).toContain('vencer');
      if (estado === 'CONFIRMADA') expect([a, b]).toContain('confirmar');
      if (estado === 'RECHAZADA') expect([a, b]).toContain('rechazar');
      // Una cotización retirada o actualizada mientras la selección estaba pendiente solo es posible si la selección ya se había resuelto.
      const actualizadaOk = respuestas[[a, b].indexOf('actualizarCotizacion')]?.status === 200 && [a, b].includes('actualizarCotizacion');
      const retiradaOk = respuestas[[a, b].indexOf('retirarCotizacion')]?.status === 200 && [a, b].includes('retirarCotizacion');
      if (actualizadaOk || retiradaOk) expect(pendiente).toBe(false);
    }
  }, 240000);
});
