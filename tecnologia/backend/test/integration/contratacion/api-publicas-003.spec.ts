import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { UnidadDeTrabajoPostgres } from '../../../src/compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { ApiSeleccionDeCotizaciones } from '../../../src/modulos/cotizaciones/api-publica.js';
import { RepositorioCotizacionesPostgres } from '../../../src/modulos/cotizaciones/infraestructura/persistencia/cotizaciones.js';
import { ApiSolicitudes } from '../../../src/modulos/solicitudes/aplicacion/api-solicitudes.js';
import { RepositorioSolicitudesPostgres } from '../../../src/modulos/solicitudes/infraestructura/persistencia/solicitudes.js';
import { escenario004, montar004, type Entorno004 } from '../../soporte/contratacion/escenarios.js';

// T020 y T022 · las APIs públicas que la 004 añadió a Solicitudes y a Cotizaciones, probadas directamente con PostgreSQL real (las usa solo Contrataciones).
let e: Entorno004; let uow: UnidadDeTrabajoPostgres; let solicitudes: ApiSolicitudes; let seleccion: ApiSeleccionDeCotizaciones;
beforeAll(async () => {
  e = await montar004();
  uow = new UnidadDeTrabajoPostgres(e.db);
  solicitudes = new ApiSolicitudes(new RepositorioSolicitudesPostgres(uow));
  seleccion = new ApiSeleccionDeCotizaciones(new RepositorioCotizacionesPostgres(uow), solicitudes);
}, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const una = async (sql: string, ...p: unknown[]) => ((await e.db.query(sql, p)) as Record<string, unknown>[])[0]!;
const codigo = async (trabajo: () => Promise<unknown>): Promise<string | undefined> => { try { await trabajo(); } catch (error) { return (error as { codigo?: string }).codigo ?? String(error); } return undefined; };

describe('Solicitudes · bloquearExclusivo y registrarContratacion', () => {
  test('bloquearExclusivo devuelve el resumen vigente, null si no existe, y retiene la fila hasta el commit', async () => {
    const s = await escenario004(e);
    await uow.ejecutar(async tx => {
      expect(await solicitudes.bloquearExclusivo(randomUUID(), tx)).toBeNull();
      expect(await solicitudes.bloquearExclusivo(s.solicitudId, tx)).toMatchObject({ solicitudId: s.solicitudId, estado: 'ABIERTA', versionTrabajo: s.versionTrabajo });
      // Otra conexión no puede tomar la fila mientras dure la transacción.
      const otra = e.db.createQueryRunner(); await otra.connect(); await otra.startTransaction();
      try { await expect(otra.query('SELECT 1 FROM solicitudes WHERE id = $1 FOR UPDATE NOWAIT', [s.solicitudId])).rejects.toMatchObject({ code: '55P03' }); }
      finally { await otra.rollbackTransaction(); await otra.release(); }
    });
    // Tras el commit la fila vuelve a estar libre.
    await uow.ejecutar(async tx => { expect(await solicitudes.bloquearExclusivo(s.solicitudId, tx)).not.toBeNull(); });
  });

  test('registrarContratacion pasa ABIERTA → CONTRATADA una sola vez: sube la versión de control, deja la bitácora y no crea versión de trabajo', async () => {
    const s = await escenario004(e);
    const antes = await una('SELECT version, version_trabajo FROM solicitudes WHERE id = $1', s.solicitudId);
    const versiones = (await una('SELECT count(*)::int AS n FROM solicitudes_versiones WHERE solicitud_id = $1', s.solicitudId)).n;
    const actor = e.datos.clientes.clienteUno.cuentaId;
    await uow.ejecutar(async tx => { await solicitudes.bloquearExclusivo(s.solicitudId, tx); await solicitudes.registrarContratacion(s.solicitudId, actor, tx); });
    expect(await una('SELECT estado, version, version_trabajo FROM solicitudes WHERE id = $1', s.solicitudId)).toEqual({ estado: 'CONTRATADA', version: Number(antes.version) + 1, version_trabajo: antes.version_trabajo });
    expect((await una('SELECT count(*)::int AS n FROM solicitudes_versiones WHERE solicitud_id = $1', s.solicitudId)).n).toBe(versiones);
    expect(await una("SELECT count(*)::int AS n FROM solicitudes_bitacora WHERE solicitud_id = $1 AND tipo = 'CONTRATADA'", s.solicitudId)).toEqual({ n: 1 });
    expect(await codigo(() => uow.ejecutar(async tx => { await solicitudes.registrarContratacion(s.solicitudId, actor, tx); }))).toBe('SOLICITUD_NO_ABIERTA');
    expect(await codigo(() => uow.ejecutar(async tx => { await solicitudes.registrarContratacion(randomUUID(), actor, tx); }))).toBe('RECURSO_NO_DISPONIBLE');
  });

  test('una solicitud cerrada no se puede contratar', async () => {
    const s = await escenario004(e);
    await e.cerrarSolicitud(s.clienteToken, s.solicitudId, { version: s.version }).expect(200);
    expect(await codigo(() => uow.ejecutar(async tx => { await solicitudes.registrarContratacion(s.solicitudId, e.datos.clientes.clienteUno.cuentaId, tx); }))).toBe('SOLICITUD_NO_ABIERTA');
    expect((await una('SELECT estado FROM solicitudes WHERE id = $1', s.solicitudId)).estado).toBe('CERRADA');
  });
});

describe('Cotizaciones · selección', () => {
  test('referenciaDe y bloquearParaSeleccion devuelven la identidad, la autora y los datos de la versión vigente', async () => {
    const s = await escenario004(e);
    const c = s.cotizaciones.ana!;
    await uow.ejecutar(async tx => {
      expect(await seleccion.referenciaDe(c.cotizacionId, tx)).toEqual({ solicitudId: s.solicitudId, prestadorCuentaId: c.prestador.cuentaId });
      expect(await seleccion.referenciaDe(randomUUID(), tx)).toBeNull();
      expect(await seleccion.bloquearParaSeleccion(randomUUID(), 1, tx)).toBeNull();
      const b = await seleccion.bloquearParaSeleccion(c.cotizacionId, c.version, tx);
      expect(b).toMatchObject({ cotizacionId: c.cotizacionId, solicitudId: s.solicitudId, prestadorCuentaId: c.prestador.cuentaId, estado: 'ACTIVA', seleccionPendiente: false, versionEsperadaCoincide: true, motivosNoAceptable: [] });
      expect(b!.datos).toMatchObject({ tipo: 'DEFINITIVA', precioCentimos: 250000 });
      expect((await seleccion.bloquearParaSeleccion(c.cotizacionId, c.version + 5, tx))!.versionEsperadaCoincide).toBe(false);
    });
  });

  test('bloquear y liberar la selección activan y quitan la guarda: mientras está pendiente no se puede modificar ni retirar (COTIZACION_BLOQUEADA)', async () => {
    const s = await escenario004(e);
    const c = s.cotizaciones.ana!;
    await uow.ejecutar(async tx => { await seleccion.bloquearPorSeleccion(c.cotizacionId, tx); });
    expect((await una('SELECT seleccion_pendiente FROM cotizaciones WHERE id = $1', c.cotizacionId)).seleccion_pendiente).toBe(true);
    const versionAntes = (await una('SELECT version FROM cotizaciones WHERE id = $1', c.cotizacionId)).version;
    expect((await e.retirarCotizacion(c.token, c.cotizacionId, { versionCotizacion: c.version }).expect(409)).body.codigo).toBe('COTIZACION_BLOQUEADA');
    expect((await e.actualizarCotizacion(c.token, c.cotizacionId, { ...c.cuerpo, precioCentimos: 111111, versionCotizacion: c.version }).expect(409)).body.codigo).toBe('COTIZACION_BLOQUEADA');
    expect((await una('SELECT version FROM cotizaciones WHERE id = $1', c.cotizacionId)).version).toBe(versionAntes);
    await uow.ejecutar(async tx => { await seleccion.liberarSeleccion(c.cotizacionId, tx); });
    await e.retirarCotizacion(c.token, c.cotizacionId, { versionCotizacion: c.version }).expect(200);
  });

  test('la bandera solo se puede fijar sobre una cotización ACTIVA: una retirada la rechaza la base de datos', async () => {
    const s = await escenario004(e);
    const c = s.cotizaciones.ana!;
    await e.retirarCotizacion(c.token, c.cotizacionId, { versionCotizacion: c.version }).expect(200);
    await expect(uow.ejecutar(async tx => { await seleccion.bloquearPorSeleccion(c.cotizacionId, tx); })).rejects.toBeDefined();
    expect((await una('SELECT seleccion_pendiente FROM cotizaciones WHERE id = $1', c.cotizacionId)).seleccion_pendiente).toBe(false);
  });

  test('marcarSeleccionada y marcarNoSeleccionadas dejan SELECCIONADA a la elegida y NO_SELECCIONADA a las demás no retiradas, sin tocar las retiradas', async () => {
    const s = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA', gema: 'DEFINITIVA' } });
    const { ana, beto, gema } = s.cotizaciones as Record<'ana' | 'beto' | 'gema', NonNullable<typeof s.cotizaciones.ana>>;
    await e.retirarCotizacion(gema.token, gema.cotizacionId, { versionCotizacion: gema.version }).expect(200);
    const afectadas = await uow.ejecutar(async tx => {
      await seleccion.bloquearPorSeleccion(ana.cotizacionId, tx);
      await seleccion.marcarSeleccionada(ana.cotizacionId, tx);
      return seleccion.marcarNoSeleccionadas(s.solicitudId, ana.cotizacionId, tx);
    });
    expect(afectadas).toEqual([{ cotizacionId: beto.cotizacionId, prestadorCuentaId: beto.prestador.cuentaId }]);
    expect(await una('SELECT estado, seleccion_pendiente FROM cotizaciones WHERE id = $1', ana.cotizacionId)).toEqual({ estado: 'SELECCIONADA', seleccion_pendiente: false });
    expect((await una('SELECT estado FROM cotizaciones WHERE id = $1', beto.cotizacionId)).estado).toBe('NO_SELECCIONADA');
    expect((await una('SELECT estado FROM cotizaciones WHERE id = $1', gema.cotizacionId)).estado).toBe('RETIRADA');
    // Los estados terminales no admiten más cambios.
    await expect(e.db.query("UPDATE cotizaciones SET estado = 'ACTIVA' WHERE id = $1", [ana.cotizacionId])).rejects.toBeDefined();
    await expect(e.db.query("UPDATE cotizaciones SET estado = 'RETIRADA' WHERE id = $1", [beto.cotizacionId])).rejects.toBeDefined();
  });
});
