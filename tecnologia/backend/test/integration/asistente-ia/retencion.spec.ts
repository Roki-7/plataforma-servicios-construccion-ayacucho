import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { crearDataSource } from '../../../src/compartido/infraestructura/postgres/data-source.js';
import { UnidadDeTrabajoPostgres } from '../../../src/compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { aplicarMigracion007 } from '../../../src/composicion/persistencia-007.js';
import { AdmisionAsistenciaPostgres, crearDemostracion007 } from '../../../src/modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { cuentaSuprimida007, RetencionAsistencia007 } from '../../../src/modulos/catalogo/infraestructura/persistencia/retencion-asistencia-007.js';
import { baseAislada007 } from '../../soporte/asistente-ia/entorno.js';
import { sembrar007 } from '../../soporte/asistente-ia/fixtures.js';

/**
 * T054 · D4 (decisión del PO del 2026-12-11): retención de los datos de la asistencia 007 en PostgreSQL aislado, con datos ficticios y sin proveedor.
 * Cubre los siete puntos pedidos: vencimiento de cada plazo, ejecuciones simultáneas y reintentos, ausencia de efectos en otros módulos, huellas con HMAC,
 * métricas sin datos de personas, supresión por cuenta y conteos sin contenido.
 */
describe('retención de la asistencia 007 con PostgreSQL', () => {
  let base: Awaited<ReturnType<typeof baseAislada007>>;
  let replicaA: ReturnType<typeof crearDataSource>;
  let replicaB: ReturnType<typeof crearDataSource>;
  let datos: Awaited<ReturnType<typeof sembrar007>>;
  const llave = Buffer.alloc(32, 7);
  const descripcion = 'Reparar una fuga en una tubería';
  const horas = (n: number) => new Date(Date.now() + n * 3_600_000);

  beforeAll(async () => {
    base = await baseAislada007();
    expect(await aplicarMigracion007(base.url)).toBe(3);
    replicaA = await crearDataSource(base.url).initialize();
    replicaB = await crearDataSource(base.url).initialize();
    datos = await sembrar007(base.url);
  });
  afterAll(async () => {
    for (const db of [replicaA, replicaB]) if (db?.isInitialized) await db.destroy();
    if (base) await base.cerrar();
  });

  const nuevaDemo = async (eliminarEn?: Date) => {
    const demo = randomUUID();
    await crearDemostracion007(replicaA, demo, eliminarEn);
    return { demo, admision: new AdmisionAsistenciaPostgres(new UnidadDeTrabajoPostgres(replicaA), demo, llave) };
  };
  /** Intento completo por el camino real: admisión, despacho con un envío simulado y cierre con resultado. */
  const completar = async (admision: AdmisionAsistenciaPostgres, cuenta: string, clave = randomUUID()) => {
    const d = await admision.admitir(cuenta, clave, descripcion);
    if (d.tipo !== 'reservada') throw new Error(`Admisión inesperada: ${d.tipo}`);
    const envio = await admision.despachar(d.id, () => Promise.resolve('simulado'));
    expect(envio).toMatchObject({ enviado: true });
    await admision.finalizar(d.id, { tipo: 'propuesta', propuesta: { estado: 'SIN_CLASIFICACION', mensaje: 'Sin clasificación.' } }, 'exito');
    return { id: d.id, clave };
  };
  /** Intento cerrado insertado con antigüedad: solo para probar plazos sin esperar horas reales. */
  const insertarAntiguo = (demo: string, cuenta: string, antiguedadHoras: number) => replicaA.query(`INSERT INTO catalogo_asistencia_intentos
      (id,demostracion,cuenta,huella_clave,huella_peticion,admitido_en,vence_despacho,reserva,generacion,estado,resultado,vence_resultado)
    VALUES ($1,$2,$3,$4,$5, clock_timestamp() - $6::integer * interval '1 hour', clock_timestamp() - $6::integer * interval '1 hour' + interval '5 seconds',
      1254400, 0, 'cerrado', '{"tipo":"indisponible"}'::jsonb, clock_timestamp() - $6::integer * interval '1 hour' + interval '5 minutes')`,
  [randomUUID(), demo, cuenta, randomBytes(32), randomBytes(32), antiguedadHoras]);
  const fila = async (id: string) => (await replicaA.query(`SELECT cuenta, huella_peticion IS NULL AS sin_huella, resultado IS NULL AS sin_resultado
    FROM catalogo_asistencia_intentos WHERE id=$1`, [id]) as { cuenta: string; sin_huella: boolean; sin_resultado: boolean }[])[0];
  const intentosDe = async (demo: string) => (await replicaA.query('SELECT count(*)::int AS n FROM catalogo_asistencia_intentos WHERE demostracion=$1', [demo]) as { n: number }[])[0]!.n;
  /** Huella de cada tabla ajena a la 007 (001–006 y migraciones): contenido completo, ordenado. */
  const huellaOtrosModulos = async () => {
    const tablas = (await replicaA.query(`SELECT tablename FROM pg_tables WHERE schemaname = current_schema()
      AND tablename NOT LIKE 'catalogo_asistencia_%' ORDER BY 1`) as { tablename: string }[]).map(t => t.tablename);
    const huellas: Record<string, string> = {};
    for (const t of tablas) {
      const [h] = await replicaA.query(`SELECT md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM "${t}" x`) as { h: string }[];
      huellas[t] = h!.h;
    }
    return huellas;
  };

  it('la migración de retención es aditiva: huella anulable, fecha de eliminación por demostración e índice por antigüedad', async () => {
    expect(await aplicarMigracion007(base.url)).toBe(0);
    expect(await new RetencionAsistencia007(replicaA).disponible()).toBe(true);
    expect(await replicaA.query(`SELECT column_name AS c, is_nullable AS n FROM information_schema.columns
      WHERE table_name='catalogo_asistencia_intentos' AND column_name IN ('huella_peticion','huella_clave','cuenta') ORDER BY 1`))
      .toEqual([{ c: 'cuenta', n: 'NO' }, { c: 'huella_clave', n: 'NO' }, { c: 'huella_peticion', n: 'YES' }]);
    const { demo } = await nuevaDemo();
    const [d] = await replicaA.query(`SELECT eliminar_en > now() + interval '179 days' AS futura FROM catalogo_asistencia_demostraciones WHERE id=$1`, [demo]) as { futura: boolean }[];
    expect(d!.futura).toBe(true);
    const fijada = new Date('2027-06-30T23:59:59.000Z');
    const otra = await nuevaDemo(fijada);
    const [f] = await replicaA.query('SELECT eliminar_en FROM catalogo_asistencia_demostraciones WHERE id=$1', [otra.demo]) as { eliminar_en: Date }[];
    expect(f!.eliminar_en.toISOString()).toBe(fijada.toISOString());
    const indices = await replicaA.query(`SELECT indexname FROM pg_indexes WHERE tablename='catalogo_asistencia_intentos'`) as { indexname: string }[];
    expect(indices.map(i => i.indexname)).toContain('catalogo_asistencia_por_antiguedad');
  });

  it('(1) antes de 24 h no cambia nada; a las 24 h retira huella y resultado sin liberar cuota; a las 48 h elimina el intento', async () => {
    const { demo, admision } = await nuevaDemo();
    const cuenta = datos.cliente.id;
    const { id, clave } = await completar(admision, cuenta);
    expect(await admision.admitir(cuenta, clave, descripcion)).toMatchObject({ tipo: 'replay' });

    await new RetencionAsistencia007(replicaA, undefined, () => horas(23)).ejecutar();
    expect(await fila(id)).toEqual({ cuenta, sin_huella: false, sin_resultado: false });

    const a24 = await new RetencionAsistencia007(replicaA, undefined, () => horas(25)).ejecutar();
    expect(a24.huellasRetiradas).toBeGreaterThanOrEqual(1);
    expect(await fila(id)).toEqual({ cuenta, sin_huella: true, sin_resultado: true });
    // La misma clave ya no reproduce nada ni se confunde con un conflicto: queda consumida y vencida.
    expect(await admision.admitir(cuenta, clave, descripcion)).toEqual({ tipo: 'vencida' });
    expect(await admision.admitir(cuenta, clave, 'Otra descripción distinta')).toEqual({ tipo: 'vencida' });
    // El intento sigue contando en la ventana de 24 h real: retirar la huella no repone cupo.
    const [uso] = await replicaA.query(`SELECT count(*)::int AS n FROM catalogo_asistencia_intentos WHERE demostracion=$1 AND estado <> 'sin_envio'
      AND admitido_en > clock_timestamp() - interval '24 hours'`, [demo]) as { n: number }[];
    expect(uso!.n).toBe(1);

    await new RetencionAsistencia007(replicaA, undefined, () => horas(47)).ejecutar();
    expect(await fila(id)).toBeDefined();
    const a48 = await new RetencionAsistencia007(replicaA, undefined, () => horas(49)).ejecutar();
    expect(a48.intentosEliminados).toBeGreaterThanOrEqual(1);
    expect(await fila(id)).toBeUndefined();
    // Los acumulados de presupuesto de la demostración se conservan.
    expect(await replicaA.query('SELECT intentos, coste::text AS coste FROM catalogo_asistencia_demostraciones WHERE id=$1', [demo]))
      .toEqual([{ intentos: 1, coste: '1254400' }]);
  });

  it('(1) los contadores agregados se eliminan en su fecha: la demostración queda no disponible y no se reponen cuotas', async () => {
    const vencida = await nuevaDemo(horas(-0.001));
    const vigente = await nuevaDemo(horas(24));
    await completar(vencida.admision, datos.cliente.id);
    await completar(vigente.admision, datos.cliente.id);
    const r = await new RetencionAsistencia007(replicaA).ejecutar();
    expect(r.demostracionesEliminadas).toBeGreaterThanOrEqual(1);
    expect(await replicaA.query('SELECT id FROM catalogo_asistencia_demostraciones WHERE id = ANY($1::uuid[])', [[vencida.demo, vigente.demo]]))
      .toEqual([{ id: vigente.demo }]);
    expect(await intentosDe(vencida.demo)).toBe(0);
    expect(await intentosDe(vigente.demo)).toBe(1);
    expect(await vencida.admision.admitir(datos.cliente.id, randomUUID(), descripcion)).toEqual({ tipo: 'indisponible' });
  });

  it('(2) dos réplicas simultáneas y un reintento eliminan cada intento vencido una sola vez, sin errores', async () => {
    await new RetencionAsistencia007(replicaA).ejecutar();
    const { demo } = await nuevaDemo();
    for (let i = 0; i < 30; i += 1) await insertarAntiguo(demo, i % 2 ? datos.cliente.id : datos.doble.id, 49);
    for (let i = 0; i < 12; i += 1) await insertarAntiguo(demo, datos.cliente.id, 30);
    const opciones = { lote: 4, lotesPorPasada: 50 };
    const [a, b] = await Promise.all([new RetencionAsistencia007(replicaA, opciones).ejecutar(), new RetencionAsistencia007(replicaB, opciones).ejecutar()]);
    expect(a.intentosEliminados + b.intentosEliminados).toBe(30);
    // El paso de 24 h trata los 42 (también los 30 de 49 h, antes de eliminarlos).
    expect(a.huellasRetiradas + b.huellasRetiradas).toBe(42);
    expect(await intentosDe(demo)).toBe(12);
    expect(await new RetencionAsistencia007(replicaB, opciones).ejecutar()).toEqual({ huellasRetiradas: 0, intentosEliminados: 0, demostracionesEliminadas: 0 });
    // Una pasada acotada que no termina se completa en la siguiente.
    for (let i = 0; i < 10; i += 1) await insertarAntiguo(demo, datos.cliente.id, 49);
    expect((await new RetencionAsistencia007(replicaA, { lote: 3, lotesPorPasada: 2 }).ejecutar()).intentosEliminados).toBe(6);
    expect((await new RetencionAsistencia007(replicaA, { lote: 3, lotesPorPasada: 2 }).ejecutar()).intentosEliminados).toBe(4);
  });

  it('(3) no modifica ninguna tabla de otros módulos', async () => {
    const antes = await huellaOtrosModulos();
    expect(Object.keys(antes)).toEqual(expect.arrayContaining(['usuarios', 'sesiones', 'catalogo_clasificaciones']));
    const { demo, admision } = await nuevaDemo();
    await completar(admision, datos.cliente.id);
    await insertarAntiguo(demo, datos.cliente.id, 49);
    await new RetencionAsistencia007(replicaA, undefined, () => horas(72)).ejecutar();
    await new RetencionAsistencia007(replicaA).suprimirCuenta(datos.doble.id);
    expect(await huellaOtrosModulos()).toEqual(antes);
  });

  it('(4) la huella es un HMAC con la clave del servidor: un diccionario sin la clave no la reproduce', async () => {
    const { demo, admision } = await nuevaDemo();
    const { id } = await completar(admision, datos.cliente.id);
    const [f] = await replicaA.query('SELECT huella_peticion FROM catalogo_asistencia_intentos WHERE id=$1', [id]) as { huella_peticion: Buffer }[];
    const guardada = f!.huella_peticion;
    const diccionario = [descripcion, descripcion.toLowerCase(), 'Reparar una fuga', 'Pintar la sala'];
    for (const candidata of diccionario) {
      for (const sinClave of [createHash('sha256').update(candidata).digest(), createHash('sha256').update(JSON.stringify(['asistencia-007', 'peticion', demo, datos.cliente.id, candidata])).digest()]) {
        expect(sinClave.equals(guardada)).toBe(false);
      }
    }
    const conClave = createHmac('sha256', llave).update(JSON.stringify(['asistencia-007', 'peticion', demo, datos.cliente.id, descripcion])).digest();
    expect(conClave.equals(guardada)).toBe(true);
    const otraClave = createHmac('sha256', Buffer.alloc(32, 8)).update(JSON.stringify(['asistencia-007', 'peticion', demo, datos.cliente.id, descripcion])).digest();
    expect(otraClave.equals(guardada)).toBe(false);
  });

  it('(5) las tablas de la 007 no tienen columnas de texto libre ni de métricas por persona', async () => {
    const columnas = await replicaA.query(`SELECT table_name AS t, column_name AS c, data_type AS tipo FROM information_schema.columns
      WHERE table_name LIKE 'catalogo_asistencia_%' ORDER BY 1, 2`) as { t: string; c: string; tipo: string }[];
    expect(columnas.filter(c => c.tipo === 'text').map(c => `${c.t}.${c.c}`)).toEqual(['catalogo_asistencia_intentos.estado']);
    expect(columnas.filter(c => c.t === 'catalogo_asistencia_demostraciones').map(c => c.c)).toEqual(
      ['concesion_hasta', 'concesion_intento', 'coste', 'eliminar_en', 'fallos_consecutivos', 'generacion', 'id', 'intentos', 'pausa_hasta']);
  });

  it('(6) la supresión de una cuenta desvincula de inmediato sus intentos sin tocar los de otras cuentas ni reponer cuota global', async () => {
    const { demo, admision } = await nuevaDemo();
    const propio = await completar(admision, datos.doble.id);
    const ajeno = await completar(admision, datos.cliente.id);
    const global = async () => (await replicaA.query(`SELECT count(*)::int AS n FROM catalogo_asistencia_intentos WHERE demostracion=$1 AND estado <> 'sin_envio'
      AND admitido_en > clock_timestamp() - interval '24 hours'`, [demo]) as { n: number }[])[0]!.n;
    expect(await global()).toBe(2);
    expect(await new RetencionAsistencia007(replicaB).suprimirCuenta(datos.doble.id)).toBeGreaterThanOrEqual(1);
    expect(await fila(propio.id)).toEqual({ cuenta: cuentaSuprimida007, sin_huella: true, sin_resultado: true });
    expect(await fila(ajeno.id)).toEqual({ cuenta: datos.cliente.id, sin_huella: false, sin_resultado: false });
    expect(await global()).toBe(2);
    expect(await replicaA.query('SELECT count(*)::int AS n FROM catalogo_asistencia_intentos WHERE cuenta=$1', [datos.doble.id])).toEqual([{ n: 0 }]);
    // Reintento idempotente.
    expect(await new RetencionAsistencia007(replicaB).suprimirCuenta(datos.doble.id)).toBe(0);
  });

  it('(7) el resultado de una pasada solo contiene tres conteos numéricos, sin identificadores, huellas ni texto', async () => {
    const { demo, admision } = await nuevaDemo();
    await completar(admision, datos.cliente.id);
    await insertarAntiguo(demo, datos.cliente.id, 49);
    const r = await new RetencionAsistencia007(replicaA, undefined, () => horas(30)).ejecutar();
    expect(Object.keys(r).sort()).toEqual(['demostracionesEliminadas', 'huellasRetiradas', 'intentosEliminados']);
    expect(Object.values(r).every(v => Number.isSafeInteger(v) && v >= 0)).toBe(true);
    const texto = JSON.stringify(r);
    for (const prohibido of [demo, datos.cliente.id, descripcion, 'fuga']) expect(texto).not.toContain(prohibido);
  });
});
