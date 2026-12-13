import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { crearDataSource } from '../../../src/compartido/infraestructura/postgres/data-source.js';
import { UnidadDeTrabajoPostgres } from '../../../src/compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { aplicarMigracion007 } from '../../../src/composicion/persistencia-007.js';
import { AdmisionAsistenciaPostgres, crearDemostracion007 } from '../../../src/modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { baseAislada007 } from '../../soporte/asistente-ia/entorno.js';
import { catalogoFicticio007, sembrar007 } from '../../soporte/asistente-ia/fixtures.js';

describe('admisión duradera 007 con PostgreSQL', () => {
  let base: Awaited<ReturnType<typeof baseAislada007>>;
  let db: ReturnType<typeof crearDataSource>;
  let datos: Awaited<ReturnType<typeof sembrar007>>;
  const clave = () => randomUUID();
  const descripcion = 'Reparar una fuga en una tubería';
  beforeAll(async () => {
    base = await baseAislada007();
    await aplicarMigracion007(base.url);
    db = await crearDataSource(base.url).initialize();
    datos = await sembrar007(base.url);
  });
  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
    if (base) await base.cerrar();
  });

  const preparar = async (opciones?: ConstructorParameters<typeof AdmisionAsistenciaPostgres>[3]) => {
    const demo = randomUUID();
    const uow = new UnidadDeTrabajoPostgres(db);
    const llave = Buffer.alloc(32, 7);
    await crearDemostracion007(db, demo);
    return { demo, admision: new AdmisionAsistenciaPostgres(uow, demo, llave, opciones), uow, llave };
  };
  const reservar = (admision: AdmisionAsistenciaPostgres, cuenta = datos.cliente.id) => admision.admitir(cuenta, clave(), descripcion);

  it('siembra catálogo, perfiles, sesiones independientes y oferta ficticia en una base exclusiva', async () => {
    expect(base.url).toMatch(/\/wasimaki007_[a-f0-9]{32}$/);
    expect(datos.cliente.perfiles).toEqual(['cliente']);
    expect(datos.doble.perfiles).toEqual(['cliente', 'prestador']);
    expect(datos.prestador.perfiles).toEqual(['prestador']);
    expect(new Set(Object.values(datos.tokens)).size).toBe(5);
    expect(await db.query('SELECT count(*)::int AS n FROM sesiones')).toEqual([{ n: 5 }]);
    expect(await db.query('SELECT count(*)::int AS n FROM catalogo_clasificaciones WHERE nombre_normalizado=$1', ['reparacion']))
      .toEqual([{ n: 2 }]);
    expect(await db.query('SELECT activa,categoria_padre_id FROM catalogo_clasificaciones WHERE id=$1', [catalogoFicticio007.hijoDeInactiva]))
      .toEqual([{ activa: true, categoria_padre_id: catalogoFicticio007.padreInactivo }]);
  });

  it('migra una fila de control por demostración, unicidad por demostración, cuenta y huella e índices por tiempo sin columnas de texto libre', async () => {
    expect(await aplicarMigracion007(base.url)).toBe(0);
    const columnas = await db.query(`SELECT table_name AS tabla, column_name AS columna FROM information_schema.columns
      WHERE table_name IN ('catalogo_asistencia_demostraciones','catalogo_asistencia_intentos') ORDER BY 1, 2`) as { tabla: string; columna: string }[];
    expect(columnas.filter(x => x.tabla === 'catalogo_asistencia_demostraciones').map(x => x.columna)).toEqual(
      ['concesion_hasta', 'concesion_intento', 'coste', 'eliminar_en', 'fallos_consecutivos', 'generacion', 'id', 'intentos', 'pausa_hasta']);
    expect(columnas.filter(x => x.tabla === 'catalogo_asistencia_intentos').map(x => x.columna).sort()).toEqual(
      ['admitido_en', 'cuenta', 'demostracion', 'estado', 'generacion', 'huella_clave', 'huella_peticion', 'id', 'reserva', 'resultado', 'vence_despacho', 'vence_resultado']);
    const indices = await db.query(`SELECT indexdef FROM pg_indexes WHERE tablename='catalogo_asistencia_intentos' ORDER BY indexname`) as { indexdef: string }[];
    const definiciones = indices.map(i => i.indexdef.replace(/^.* USING btree /, ''));
    expect(definiciones).toEqual(expect.arrayContaining(['(demostracion, cuenta, huella_clave)', "(demostracion, admitido_en) WHERE (estado <> 'sin_envio'::text)",
      "(demostracion, cuenta, admitido_en) WHERE (estado <> 'sin_envio'::text)"]));
    const demo = randomUUID();
    await crearDemostracion007(db, demo);
    await expect(crearDemostracion007(db, demo)).rejects.toThrow();
  });

  it('serializa cuentas y sesiones y permite exactamente tres reservas por minuto', async () => {
    const { admision } = await preparar();
    const resultados = await Promise.all(Array.from({ length: 8 }, () => reservar(admision)));
    expect(resultados.filter(r => r.tipo === 'reservada')).toHaveLength(3);
    expect(resultados.filter(r => r.tipo === 'limite')).toHaveLength(5);
    expect(await reservar(admision, datos.doble.id)).toMatchObject({ tipo: 'reservada' });
  });

  it.each([
    { previa: 15, porCuenta: true },
    { previa: 150, porCuenta: false },
  ])('aplica el tope diario de $previa reservas', async ({ previa, porCuenta }) => {
    const { demo, admision } = await preparar();
    await db.query(`INSERT INTO catalogo_asistencia_intentos
      (id,demostracion,cuenta,huella_clave,huella_peticion,admitido_en,vence_despacho,reserva,generacion,estado)
      SELECT gen_random_uuid(),$1,CASE WHEN $2::boolean THEN $3::uuid ELSE gen_random_uuid() END,
        decode(md5(n::text)||md5(n::text),'hex'),decode(md5(n::text)||md5(n::text),'hex'),
        clock_timestamp()-interval '2 minutes',clock_timestamp()-interval '1 minute',1254400,0,'cerrado'
      FROM generate_series(1,$4::int) n`, [demo, porCuenta, datos.cliente.id, previa]);
    expect(await reservar(admision)).toMatchObject({ tipo: 'limite' });
  });

  it.each([
    { intentos: 3000, coste: 1_920_000_000 },
    { intentos: 100, coste: 1_999_999_999 },
  ])('frena antes de superar el tope acumulado o económico %#', async ({ intentos, coste }) => {
    const { demo, admision } = await preparar();
    await db.query('UPDATE catalogo_asistencia_demostraciones SET intentos=$2, coste=$3 WHERE id=$1', [demo, intentos, coste]);
    expect(await reservar(admision)).toEqual({ tipo: 'presupuesto' });
  });

  it('preserva una intención única, el resultado y los acumulados al reconstruir el adaptador', async () => {
    const { demo, admision, uow, llave } = await preparar();
    const k = clave();
    const peticiones = Array.from({ length: 6 }, () => admision.admitir(datos.cliente.id, k, descripcion));
    const resultados = await Promise.all(peticiones);
    const admitida = resultados.find(r => r.tipo === 'reservada');
    expect(resultados.filter(r => r.tipo === 'en_curso')).toHaveLength(5);
    if (!admitida) throw Error('Falta la reserva esperada.');
    const envio = await admision.despachar(admitida.id, () => Promise.resolve('simulado'));
    expect(envio).toMatchObject({ enviado: true });
    await admision.finalizar(admitida.id, { tipo: 'propuesta', propuesta: { estado: 'SIN_CLASIFICACION', mensaje: 'Sin clasificación.' } }, 'exito');
    const reiniciado = new AdmisionAsistenciaPostgres(uow, demo, llave);
    expect(await reiniciado.admitir(datos.cliente.id, k, descripcion)).toMatchObject({ tipo: 'replay' });
    expect(await reiniciado.admitir(datos.cliente.id, k, 'Otra descripción')).toEqual({ tipo: 'conflicto' });
    await db.query("UPDATE catalogo_asistencia_intentos SET vence_resultado=clock_timestamp()-interval '1 second' WHERE id=$1", [admitida.id]);
    expect(await reiniciado.admitir(datos.cliente.id, k, descripcion)).toEqual({ tipo: 'vencida' });
    expect(await db.query('SELECT intentos, coste FROM catalogo_asistencia_demostraciones WHERE id=$1', [demo]))
      .toEqual([{ intentos: 1, coste: '1254400' }]);
    expect(JSON.stringify(await db.query('SELECT * FROM catalogo_asistencia_intentos WHERE demostracion=$1', [demo])))
      .not.toContain(descripcion);
  });

  it('no vuelve a despachar una reserva cuyo envío ya empezó', async () => {
    const { admision } = await preparar();
    const reserva = await reservar(admision);
    if (reserva.tipo !== 'reservada') throw Error('Falta la reserva esperada.');
    let envios = 0;
    const iniciar = () => Promise.resolve(++envios);
    expect(await admision.despachar(reserva.id, iniciar)).toMatchObject({ enviado: true });
    expect(await admision.despachar(reserva.id, iniciar)).toEqual({ enviado: false });
    expect(envios).toBe(1);
  });
});
