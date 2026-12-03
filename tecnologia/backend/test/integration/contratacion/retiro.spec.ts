import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { escenario004, elegirDe, montar004, relojControlable, type Entorno004 } from '../../soporte/contratacion/escenarios.js';

// Retirar una selección pendiente (US3, FR-412 y FR-413): por el cliente, por una edición con cambio relevante y por el cierre de la solicitud.
const reloj = relojControlable();
let e: Entorno004;
beforeAll(async () => { e = await montar004({ reloj }); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const fila = async (sql: string, ...p: unknown[]) => (await e.db.query(sql, p) as Record<string, unknown>[])[0]!;
const historial = async (id: string, token: string) => ((await e.historial(token, id).expect(200)).body.elementos as { hacia: string; causa: string | null; actor: string }[]).map(t => `${t.hacia}:${t.causa}:${t.actor}`);

describe('retiro por el cliente', () => {
  test('deja la contratación CANCELADA con la causa SELECCION_RETIRADA, libera la cotización y avisa al prestador', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const r = await e.retirar(s.clienteToken, elegida.body.contratacionId, { version: 1 }).expect(200);
    expect(r.body).toMatchObject({ estado: 'CANCELADA', causa: 'SELECCION_RETIRADA', version: 2, acciones: [], rol: 'CLIENTE' });
    expect(await fila('SELECT estado, seleccion_pendiente FROM cotizaciones WHERE id = $1', s.cotizaciones.ana!.cotizacionId)).toEqual({ estado: 'ACTIVA', seleccion_pendiente: false });
    expect(await fila('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual({ estado: 'ABIERTA' });
    expect(await historial(elegida.body.contratacionId, s.clienteToken)).toEqual(['EN_CONFIRMACION:null:CLIENTE', 'CANCELADA:SELECCION_RETIRADA:CLIENTE']);
    expect(await e.db.query("SELECT cuenta_destinatario_id FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'SELECCION_RETIRADA'", [elegida.body.contratacionId])).toEqual([{ cuenta_destinatario_id: s.cotizaciones.ana!.prestador.cuentaId }]);
    // La cotización vuelve a poder modificarse y a elegirse.
    await e.actualizarCotizacion(s.cotizaciones.ana!.token, s.cotizaciones.ana!.cotizacionId, { versionTrabajoSolicitud: s.versionTrabajo, tipo: 'DEFINITIVA', alcance: 'Alcance revisado del muro.', precioCentimos: 200000,
      plazoDias: 5, condicionesPago: 'Todo al entregar.', vigenteHasta: '2031-12-31T00:00:00.000Z', versionCotizacion: s.cotizaciones.ana!.version }).expect(201);
  });

  test('solo el cliente dueño retira y solo una selección pendiente: otra cuenta 404, el prestador 403, una confirmada 409', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    const id = elegida.body.contratacionId;
    const otro = await e.token(e.datos.clientes.clienteDos);
    expect((await e.retirar(otro, id, { version: 1 }).expect(404)).body.codigo).toBe('RECURSO_NO_DISPONIBLE');
    expect((await e.retirar(s.cotizaciones.ana!.token, id, { version: 1 }).expect(403)).body.codigo).toBe('SIN_PERMISO');
    expect((await e.retirar(s.clienteToken, id, { version: 9 }).expect(409)).body.codigo).toBe('VERSION_DESACTUALIZADA');
    await e.confirmar(s.cotizaciones.ana!.token, id, { version: 1 }).expect(200);
    expect((await e.retirar(s.clienteToken, id, { version: 2 }).expect(409)).body.codigo).toBe('SELECCION_NO_PENDIENTE');
  });
});

describe('retiro automático', () => {
  test('editar con cambio relevante cancela la selección (SOLICITUD_EDITADA) en la misma transacción y la cotización queda pendiente de revisión', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await e.editar(s.clienteToken, s.solicitudId, { version: s.version, descripcion: 'Necesito levantar un muro de ladrillo de 5 x 2 m en el patio delantero.' }).expect(200);
    expect(await historial(elegida.body.contratacionId, s.clienteToken)).toEqual(['EN_CONFIRMACION:null:CLIENTE', 'CANCELADA:SOLICITUD_EDITADA:CLIENTE']);
    expect(await fila('SELECT seleccion_pendiente FROM cotizaciones WHERE id = $1', s.cotizaciones.ana!.cotizacionId)).toEqual({ seleccion_pendiente: false });
    expect((await e.cotizacion(s.cotizaciones.ana!.token, s.cotizaciones.ana!.cotizacionId).expect(200)).body).toMatchObject({ estado: 'PENDIENTE_REVISION', seleccionPendiente: false });
    expect(await e.db.query("SELECT 1 FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'SELECCION_RETIRADA'", [elegida.body.contratacionId])).toHaveLength(1);
  });

  test('editar sin cambio relevante (solo privacidad) no toca la selección', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await e.editar(s.clienteToken, s.solicitudId, { version: s.version, compartirFotografias: true }).expect(200);
    expect(await fila('SELECT estado FROM contrataciones WHERE id = $1', elegida.body.contratacionId)).toEqual({ estado: 'EN_CONFIRMACION' });
    expect(await fila('SELECT seleccion_pendiente FROM cotizaciones WHERE id = $1', s.cotizaciones.ana!.cotizacionId)).toEqual({ seleccion_pendiente: true });
  });

  test('cerrar la solicitud cancela la selección (SOLICITUD_CERRADA) y libera la cotización', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await e.cerrarSolicitud(s.clienteToken, s.solicitudId, { version: s.version }).expect(200);
    expect(await historial(elegida.body.contratacionId, s.clienteToken)).toEqual(['EN_CONFIRMACION:null:CLIENTE', 'CANCELADA:SOLICITUD_CERRADA:CLIENTE']);
    expect(await fila('SELECT estado, seleccion_pendiente FROM cotizaciones WHERE id = $1', s.cotizaciones.ana!.cotizacionId)).toEqual({ estado: 'ACTIVA', seleccion_pendiente: false });
    expect(await fila('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual({ estado: 'CERRADA' });
  });

  test('si el retiro falla, la edición y el cierre se revierten juntos', async () => {
    const s = await escenario004(e);
    const elegida = await elegirDe(e, s, 'ana').expect(201);
    await e.db.query(`CREATE FUNCTION fallar_cancelacion_prueba() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN
      IF NEW.hacia = 'CANCELADA' THEN RAISE EXCEPTION 'fallo inyectado' USING ERRCODE = 'XX000'; END IF; RETURN NEW; END; $f$`);
    await e.db.query('CREATE TRIGGER fallar_cancelacion_prueba BEFORE INSERT ON contrataciones_transiciones FOR EACH ROW EXECUTE FUNCTION fallar_cancelacion_prueba()');
    try {
      const antes = await fila('SELECT version, version_trabajo, descripcion FROM solicitudes WHERE id = $1', s.solicitudId);
      expect((await e.editar(s.clienteToken, s.solicitudId, { version: s.version, descripcion: 'Necesito levantar un muro de ladrillo de 6 x 2 m en el patio.' })).status).toBeGreaterThanOrEqual(500);
      expect((await e.cerrarSolicitud(s.clienteToken, s.solicitudId, { version: s.version })).status).toBeGreaterThanOrEqual(500);
      expect(await fila('SELECT version, version_trabajo, descripcion FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual(antes);
      expect(await fila('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual({ estado: 'ABIERTA' });
      expect(await fila('SELECT estado FROM contrataciones WHERE id = $1', elegida.body.contratacionId)).toEqual({ estado: 'EN_CONFIRMACION' });
      expect(await fila('SELECT seleccion_pendiente FROM cotizaciones WHERE id = $1', s.cotizaciones.ana!.cotizacionId)).toEqual({ seleccion_pendiente: true });
      expect(await fila("SELECT count(*)::int AS n FROM avisos_negocio WHERE contratacion_id = $1 AND tipo = 'SELECCION_RETIRADA'", elegida.body.contratacionId)).toEqual({ n: 0 });
    } finally {
      await e.db.query('DROP TRIGGER fallar_cancelacion_prueba ON contrataciones_transiciones');
      await e.db.query('DROP FUNCTION fallar_cancelacion_prueba()');
    }
  });
});
