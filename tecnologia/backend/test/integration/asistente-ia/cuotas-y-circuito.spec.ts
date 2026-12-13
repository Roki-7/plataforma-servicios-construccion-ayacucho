import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { crearDataSource } from '../../../src/compartido/infraestructura/postgres/data-source.js';
import { UnidadDeTrabajoPostgres } from '../../../src/compartido/infraestructura/postgres/unidad-de-trabajo.js';
import { aplicarMigracion007 } from '../../../src/composicion/persistencia-007.js';
import { InterpretarBusqueda } from '../../../src/modulos/catalogo/aplicacion/interpretar-busqueda.js';
import type { AdmisionAsistencia007, DecisionAdmision007 } from '../../../src/modulos/catalogo/aplicacion/puertos/asistencia-ia.js';
import { ResolverClasificacionesAsistidas } from '../../../src/modulos/catalogo/aplicacion/resolver-clasificaciones-asistidas.js';
import { AdmisionAsistenciaPostgres, crearDemostracion007 } from '../../../src/modulos/catalogo/infraestructura/persistencia/admision-asistencia-007.js';
import { CatalogoVigentePostgres } from '../../../src/modulos/catalogo/infraestructura/persistencia/catalogo-vigente-007.js';
import { evaluarPrivacidad } from '../../../src/modulos/catalogo/infraestructura/privacidad-descripcion.js';
import { admisionIntervenida007, proveedorControlable007, transaccionesAbiertas007 } from '../../soporte/asistente-ia/control-proveedor.js';
import { baseAislada007 } from '../../soporte/asistente-ia/entorno.js';
import { sembrar007 } from '../../soporte/asistente-ia/fixtures.js';
import { casos007 } from '../../soporte/asistente-ia/respuestas-simuladas.js';

/**
 * US2 (T024, T026 y T027) contra PostgreSQL real aislado con los límites reales de D-704: 3 por minuto y 15 por día y cuenta, 10 por minuto y 150 por día globales,
 * 3000 intentos y 2 000 000 000 nanodólares con reservas de 896 000. Dos fuentes de datos independientes representan dos réplicas.
 */
describe('cuota y circuito compartidos 007 (D-704)', () => {
  let base: Awaited<ReturnType<typeof baseAislada007>>;
  let replicaA: ReturnType<typeof crearDataSource>;
  let replicaB: ReturnType<typeof crearDataSource>;
  let datos: Awaited<ReturnType<typeof sembrar007>>;
  const llave = Buffer.alloc(32, 9);
  const clave = () => randomUUID();
  const descripcion = casos007.fuga;

  beforeAll(async () => {
    base = await baseAislada007();
    expect(await aplicarMigracion007(base.url)).toBe(3); // control, circuito y retención (T054, D4)
    replicaA = await crearDataSource(base.url).initialize();
    replicaB = await crearDataSource(base.url).initialize();
    datos = await sembrar007(base.url);
  });
  afterAll(async () => {
    for (const db of [replicaA, replicaB]) if (db?.isInitialized) await db.destroy();
    if (base) await base.cerrar();
  });

  const nuevaDemo = async () => { const demo = randomUUID(); await crearDemostracion007(replicaA, demo); return demo; };
  const adaptador = (demo: string, db = replicaA) => new AdmisionAsistenciaPostgres(new UnidadDeTrabajoPostgres(db), demo, llave);
  const estado = async (demo: string) => {
    const [fila] = await replicaA.query(`SELECT intentos, coste::text AS coste, generacion::int AS generacion, fallos_consecutivos AS fallos,
        concesion_intento IS NOT NULL AS concesion, pausa_hasta IS NOT NULL AS protegido,
        COALESCE(round(extract(epoch FROM pausa_hasta - clock_timestamp()) * 1000), 0)::int AS pausa_ms
      FROM catalogo_asistencia_demostraciones WHERE id=$1`, [demo]) as {
      intentos: number; coste: string; generacion: number; fallos: number; concesion: boolean; protegido: boolean; pausa_ms: number;
    }[];
    if (!fila) throw Error('Falta la demostración.');
    return fila;
  };
  const estadoIntento = async (id: string) => ((await replicaA.query('SELECT estado FROM catalogo_asistencia_intentos WHERE id=$1', [id])) as { estado: string }[])[0]?.estado;
  const reservada = (d: DecisionAdmision007) => { if (d.tipo !== 'reservada') throw Error(`Se esperaba reserva y se obtuvo ${d.tipo}.`); return d.id; };
  const enviar = async (a: AdmisionAsistencia007, cuenta = randomUUID()) => {
    const id = reservada(await a.admitir(cuenta, clave(), descripcion));
    expect(await a.despachar(id, () => Promise.resolve('simulado'))).toMatchObject({ enviado: true });
    return id;
  };
  const vencerPausa = (demo: string) => replicaA.query("UPDATE catalogo_asistencia_demostraciones SET pausa_hasta=clock_timestamp()-interval '1 second' WHERE id=$1", [demo]);
  const casoDeUso = (admision: AdmisionAsistencia007, proveedor = proveedorControlable007(), esperaExternaMs?: number) => ({
    proveedor,
    caso: new InterpretarBusqueda({
      interprete: proveedor.interprete, admision, privacidad: evaluarPrivacidad,
      resolver: new ResolverClasificacionesAsistidas(new CatalogoVigentePostgres(new UnidadDeTrabajoPostgres(replicaA))),
      ...(esperaExternaMs ? { esperaExternaMs } : {}),
    }),
  });

  describe('cuotas concurrentes (CA-IA-11)', () => {
    it('una cuenta con sesiones en dos réplicas comparte 3 reservas por minuto; la cuarta recibe una espera calculable ≤ 60 s', async () => {
      const demo = await nuevaDemo();
      const [a, b] = [adaptador(demo, replicaA), adaptador(demo, replicaB)];
      const inicio = performance.now();
      const decisiones = await Promise.all(Array.from({ length: 10 }, (_, i) => (i % 2 ? a : b).admitir(datos.cliente.id, clave(), descripcion)));
      // La espera calculada es 60 s menos lo transcurrido desde la reserva más antigua; bajo carga el lote puede tardar varios segundos.
      const transcurrido = performance.now() - inicio;
      expect(decisiones.filter(d => d.tipo === 'reservada')).toHaveLength(3);
      const limites = decisiones.filter(d => d.tipo === 'limite');
      expect(limites).toHaveLength(7);
      for (const l of limites) expect(l).toEqual({ tipo: 'limite', reintentarEnMs: expect.any(Number) });
      for (const l of limites) {
        if (l.tipo !== 'limite') continue;
        expect(l.reintentarEnMs).toBeGreaterThanOrEqual(60_000 - transcurrido - 1000);
        expect(l.reintentarEnMs).toBeLessThanOrEqual(60_000);
      }
      expect(await estado(demo)).toMatchObject({ intentos: 3, coste: '3763200' });
    });

    it('la última reserva global del día la obtiene una sola de varias cuentas simultáneas', async () => {
      const demo = await nuevaDemo();
      await replicaA.query(`INSERT INTO catalogo_asistencia_intentos
        (id,demostracion,cuenta,huella_clave,huella_peticion,admitido_en,vence_despacho,reserva,generacion,estado)
        SELECT gen_random_uuid(),$1,gen_random_uuid(),decode(md5(n::text)||md5(n::text),'hex'),decode(md5(n::text)||md5(n::text),'hex'),
          clock_timestamp()-interval '23 hours'+n*interval '1 second',clock_timestamp()-interval '22 hours',1254400,0,'cerrado'
        FROM generate_series(1,149) n`, [demo]);
      const cuentas = Array.from({ length: 8 }, () => randomUUID());
      const decisiones = await Promise.all(cuentas.map((c, i) => adaptador(demo, i % 2 ? replicaA : replicaB).admitir(c, clave(), descripcion)));
      expect(decisiones.filter(d => d.tipo === 'reservada')).toHaveLength(1);
      const limites = decisiones.filter((d): d is Extract<DecisionAdmision007, { tipo: 'limite' }> => d.tipo === 'limite');
      expect(limites).toHaveLength(7);
      // Libera cupo la reserva más antigua de la ventana (23 h atrás + 1 s): sale en 1 h + 1 s menos lo transcurrido.
      for (const l of limites) {
        expect(l.reintentarEnMs).toBeGreaterThan(3_590_000);
        expect(l.reintentarEnMs).toBeLessThanOrEqual(3_601_000);
      }
    });

    it('tope global de 10 por minuto (T044, 15 RPM del proyecto): 16 cuentas simultáneas en dos réplicas obtienen 10 reservas; el resto, una espera ≤ 60 s', async () => {
      const demo = await nuevaDemo();
      const inicio = performance.now();
      const decisiones = await Promise.all(Array.from({ length: 16 }, (_, i) => adaptador(demo, i % 2 ? replicaA : replicaB).admitir(randomUUID(), clave(), descripcion)));
      const transcurrido = performance.now() - inicio;
      expect(decisiones.filter(d => d.tipo === 'reservada')).toHaveLength(10);
      const limites = decisiones.filter((d): d is Extract<DecisionAdmision007, { tipo: 'limite' }> => d.tipo === 'limite');
      expect(limites).toHaveLength(6);
      for (const l of limites) {
        expect(l.reintentarEnMs).toBeGreaterThanOrEqual(60_000 - transcurrido - 1000);
        expect(l.reintentarEnMs).toBeLessThanOrEqual(60_000);
      }
      expect(await estado(demo)).toMatchObject({ intentos: 10, coste: String(10 * 1_254_400) });
      // Al salir de la ventana de un minuto se libera el cupo global; las reservas sin envío no cuentan.
      await replicaA.query("UPDATE catalogo_asistencia_intentos SET admitido_en=admitido_en-interval '61 seconds' WHERE demostracion=$1", [demo]);
      expect(await adaptador(demo).admitir(randomUUID(), clave(), descripcion)).toMatchObject({ tipo: 'reservada' });
    });

    it('las reservas cerradas sin envío no consumen el tope global por minuto', async () => {
      const demo = await nuevaDemo();
      await replicaA.query(`INSERT INTO catalogo_asistencia_intentos
        (id,demostracion,cuenta,huella_clave,huella_peticion,admitido_en,vence_despacho,reserva,generacion,estado)
        SELECT gen_random_uuid(),$1,gen_random_uuid(),decode(md5(n::text)||md5(n::text),'hex'),decode(md5(n::text)||md5(n::text),'hex'),
          clock_timestamp()-interval '5 seconds',clock_timestamp(),1254400,0,'sin_envio'
        FROM generate_series(1,10) n`, [demo]);
      expect(await adaptador(demo).admitir(randomUUID(), clave(), descripcion)).toMatchObject({ tipo: 'reservada' });
    });

    it('la cuenta con 15 reservas en el día recibe 429 aunque su minuto esté libre', async () => {
      const demo = await nuevaDemo();
      await replicaA.query(`INSERT INTO catalogo_asistencia_intentos
        (id,demostracion,cuenta,huella_clave,huella_peticion,admitido_en,vence_despacho,reserva,generacion,estado)
        SELECT gen_random_uuid(),$1,$2,decode(md5(n::text)||md5(n::text),'hex'),decode(md5(n::text)||md5(n::text),'hex'),
          clock_timestamp()-interval '2 hours',clock_timestamp()-interval '1 hour',1254400,0,'cerrado'
        FROM generate_series(1,15) n`, [demo, datos.doble.id]);
      const d = await adaptador(demo).admitir(datos.doble.id, clave(), descripcion);
      expect(d).toEqual({ tipo: 'limite', reintentarEnMs: expect.any(Number) });
      expect(await adaptador(demo).admitir(datos.cliente.id, clave(), descripcion)).toMatchObject({ tipo: 'reservada' });
    });

    it.each([
      { nombre: 'presupuesto económico', intentos: 0, coste: 2_000_000_000 - 2 * 1_254_400, reservas: 2 },
      { nombre: 'intentos acumulados', intentos: 2999, coste: 0, reservas: 1 },
    ])('corta exactamente en el borde del $nombre con cuentas simultáneas, sin Retry-After', async ({ intentos, coste, reservas }) => {
      const demo = await nuevaDemo();
      await replicaA.query('UPDATE catalogo_asistencia_demostraciones SET intentos=$2, coste=$3 WHERE id=$1', [demo, intentos, coste]);
      const decisiones = await Promise.all(Array.from({ length: 6 }, (_, i) => adaptador(demo, i % 2 ? replicaA : replicaB).admitir(randomUUID(), clave(), descripcion)));
      expect(decisiones.filter(d => d.tipo === 'reservada')).toHaveLength(reservas);
      expect(decisiones.filter(d => d.tipo !== 'reservada')).toEqual(Array(6 - reservas).fill({ tipo: 'presupuesto' }));
    });

    it('los intentos enviados que fallan cuentan una vez y no se reembolsan', async () => {
      const demo = await nuevaDemo();
      const { caso, proveedor } = casoDeUso(adaptador(demo));
      proveedor.programar({ tipo: 'fallo' });
      // Dos fallos (no tres, para no pausar) y una salida inválida que también es fallo técnico: el circuito pausa al tercero.
      for (let i = 0; i < 2; i++) await expect(caso.ejecutar(datos.cliente.id, clave(), { descripcion })).rejects.toMatchObject({ http: 503 });
      expect(await estado(demo)).toMatchObject({ intentos: 2, coste: '2508800', fallos: 2, protegido: false });
      proveedor.programar({ tipo: 'responder' });
      expect(await caso.ejecutar(datos.cliente.id, clave(), { descripcion })).toMatchObject({ estado: 'PROPUESTA' });
      await expect(caso.ejecutar(datos.cliente.id, clave(), { descripcion })).rejects.toMatchObject({ http: 429, codigo: 'LIMITE_ASISTENCIA_ALCANZADO' });
      expect(proveedor.llamadas()).toBe(3);
      expect(await estado(demo)).toMatchObject({ intentos: 3, coste: '3763200', fallos: 0 });
    });
  });

  describe('reinicio, restauración y resultado incierto', () => {
    it('reconstruir el adaptador en otra réplica conserva acumulados y cuotas; la fila de control no se recrea ni se repone al purgar intentos', async () => {
      const demo = await nuevaDemo();
      for (let i = 0; i < 3; i++) await enviar(adaptador(demo), datos.cliente.id);
      expect(await adaptador(demo, replicaB).admitir(datos.cliente.id, clave(), descripcion)).toMatchObject({ tipo: 'limite' });
      await expect(crearDemostracion007(replicaB, demo)).rejects.toThrow();
      await replicaA.query('UPDATE catalogo_asistencia_demostraciones SET intentos=3000 WHERE id=$1', [demo]);
      // Una purga o restauración parcial de intentos libera las ventanas por cuenta, pero no el acumulado de la demostración.
      await replicaA.query('DELETE FROM catalogo_asistencia_intentos WHERE demostracion=$1', [demo]);
      expect(await adaptador(demo, replicaB).admitir(datos.cliente.id, clave(), descripcion)).toEqual({ tipo: 'presupuesto' });
      expect(await estado(demo)).toMatchObject({ intentos: 3000, coste: '3763200' });
    });

    it('si se pierde el cierre tras el envío conserva la reserva, no repite la llamada y no reutiliza la clave', async () => {
      const demo = await nuevaDemo();
      const intervenida = admisionIntervenida007(adaptador(demo));
      const { caso, proveedor } = casoDeUso(intervenida.admision);
      intervenida.fallarCierres(1);
      const k = clave();
      // La respuesta llega pero el almacenamiento no registra el cierre: el cliente recibe la propuesta y el intento queda enviado (incierto).
      expect(await caso.ejecutar(datos.cliente.id, k, { descripcion })).toMatchObject({ estado: 'PROPUESTA' });
      await expect(caso.ejecutar(datos.cliente.id, k, { descripcion })).rejects.toMatchObject({ http: 409, codigo: 'INTERPRETACION_EN_CURSO' });
      await replicaA.query("UPDATE catalogo_asistencia_intentos SET vence_despacho=clock_timestamp()-interval '1 second' WHERE demostracion=$1", [demo]);
      await expect(caso.ejecutar(datos.cliente.id, k, { descripcion })).rejects.toMatchObject({ http: 409, codigo: 'PROPUESTA_NO_VIGENTE' });
      expect(proveedor.llamadas()).toBe(1);
      expect(await estado(demo)).toMatchObject({ intentos: 1, coste: '1254400' });
      expect(await replicaA.query('SELECT estado FROM catalogo_asistencia_intentos WHERE demostracion=$1', [demo])).toEqual([{ estado: 'enviado' }]);
    });
  });

  describe('pausa y generaciones (CA-IA-12, I-01)', () => {
    it.each([
      { senal: null, esperado: 60_000 },
      { senal: 30_000, esperado: 60_000 },
      { senal: 90_000, esperado: 90_000 },
      { senal: 25 * 3_600_000, esperado: 60_000 },
    ])('un 429 del proveedor con espera $senal pausa desde la primera respuesta durante $esperado ms y no admite durante la pausa', async ({ senal, esperado }) => {
      const demo = await nuevaDemo();
      const { caso, proveedor } = casoDeUso(adaptador(demo));
      proveedor.programar({ tipo: 'saturacion', esperaMs: senal });
      await expect(caso.ejecutar(datos.cliente.id, clave(), { descripcion })).rejects.toMatchObject({ http: 503, codigo: 'ASISTENCIA_NO_DISPONIBLE' });
      const pausado = await estado(demo);
      expect(pausado).toMatchObject({ generacion: 1, protegido: true, intentos: 1 });
      expect(pausado.pausa_ms).toBeGreaterThan(esperado - 2000);
      expect(pausado.pausa_ms).toBeLessThanOrEqual(esperado);
      proveedor.programar({ tipo: 'responder' });
      const durante = await Promise.all(Array.from({ length: 4 }, () => caso.ejecutar(randomUUID(), clave(), { descripcion }).catch((e: { http: number }) => e.http)));
      expect(durante).toEqual([503, 503, 503, 503]);
      expect(proveedor.llamadas()).toBe(1);
      expect((await estado(demo)).intentos).toBe(1);
    });

    it('tres fallos técnicos consecutivos pausan al menos 60 s; un éxito intermedio reinicia la cuenta', async () => {
      const demo = await nuevaDemo();
      const a = adaptador(demo);
      const cerrarCon = async (senal: 'exito' | 'fallo') => a.finalizar(await enviar(a), { tipo: 'indisponible' }, senal);
      await cerrarCon('fallo'); await cerrarCon('fallo'); await cerrarCon('exito');
      await cerrarCon('fallo'); await cerrarCon('fallo');
      expect(await estado(demo)).toMatchObject({ fallos: 2, protegido: false, generacion: 0 });
      await cerrarCon('fallo');
      const pausado = await estado(demo);
      expect(pausado).toMatchObject({ fallos: 0, protegido: true, generacion: 1 });
      expect(pausado.pausa_ms).toBeGreaterThan(58_000);
    });

    it('I-01: una reserva detenida antes del despacho no se envía tras la pausa activada por otro intento, ni su clave se reutiliza', async () => {
      const demo = await nuevaDemo();
      const intervenida = admisionIntervenida007(adaptador(demo));
      const { caso, proveedor } = casoDeUso(intervenida.admision);
      const retenida = intervenida.retenerDespacho();
      const k = clave();
      const primera = caso.ejecutar(datos.cliente.id, k, { descripcion }).catch((e: { http: number; codigo: string }) => [e.http, e.codigo]);
      await retenida.alcanzado;
      proveedor.programar({ tipo: 'saturacion', esperaMs: null });
      await expect(caso.ejecutar(datos.doble.id, clave(), { descripcion })).rejects.toMatchObject({ http: 503 });
      expect(proveedor.llamadas()).toBe(1);
      proveedor.programar({ tipo: 'responder' });
      retenida.soltar();
      expect(await primera).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE']);
      expect(proveedor.llamadas()).toBe(1);
      await expect(caso.ejecutar(datos.cliente.id, k, { descripcion })).rejects.toMatchObject({ http: 409, codigo: 'PROPUESTA_NO_VIGENTE' });
      expect(proveedor.llamadas()).toBe(1);
      // La reserva sin envío se reembolsa: solo cuenta el intento enviado que recibió el 429.
      expect(await estado(demo)).toMatchObject({ intentos: 1, coste: '1254400', generacion: 1 });
    });

    it('una reserva de una generación anterior no se despacha aunque el circuito vuelva a estar abierto dentro de su ventana', async () => {
      const demo = await nuevaDemo();
      const a = adaptador(demo);
      const antigua = reservada(await a.admitir(randomUUID(), clave(), descripcion));
      await a.finalizar(await enviar(a), { tipo: 'indisponible' }, { saturacion: null });
      // Reapertura operativa de la pausa (sin pasar por la recuperación) mientras la reserva antigua sigue en su ventana de despacho.
      await replicaA.query('UPDATE catalogo_asistencia_demostraciones SET pausa_hasta=NULL WHERE id=$1', [demo]);
      let envios = 0;
      expect(await a.despachar(antigua, () => Promise.resolve(++envios))).toEqual({ enviado: false });
      expect([envios, await estadoIntento(antigua)]).toEqual([0, 'sin_envio']);
    });

    it('las respuestas tardías de una generación anterior no reabren ni acortan la pausa; una saturación tardía solo puede prolongarla', async () => {
      const demo = await nuevaDemo();
      const a = adaptador(demo);
      const [tardiaExito, tardiaFallo, tardiaSaturada, tardiaBreve, activa] = [await enviar(a), await enviar(a), await enviar(a), await enviar(a), await enviar(a)];
      await a.finalizar(activa, { tipo: 'indisponible' }, { saturacion: 90_000 });
      const pausa = await estado(demo);
      expect(pausa).toMatchObject({ generacion: 1, protegido: true });
      await a.finalizar(tardiaExito, { tipo: 'indisponible' }, 'exito');
      await a.finalizar(tardiaFallo, { tipo: 'indisponible' }, 'fallo');
      const tras = await estado(demo);
      expect(tras).toMatchObject({ generacion: 1, fallos: 0, protegido: true });
      expect(tras.pausa_ms).toBeGreaterThan(pausa.pausa_ms - 1000);
      await a.finalizar(tardiaSaturada, { tipo: 'indisponible' }, { saturacion: 120_000 });
      const prolongada = await estado(demo);
      expect(prolongada.generacion).toBe(1);
      expect(prolongada.pausa_ms).toBeGreaterThan(118_000);
      // Una saturación tardía más breve tampoco acorta la pausa vigente.
      await a.finalizar(tardiaBreve, { tipo: 'indisponible' }, { saturacion: 60_000 });
      expect((await estado(demo)).pausa_ms).toBeGreaterThan(prolongada.pausa_ms - 1000);
    });
  });

  describe('recuperación tras la pausa', () => {
    const pausar = async (demo: string) => { const a = adaptador(demo); await a.finalizar(await enviar(a), { tipo: 'indisponible' }, { saturacion: null }); };

    it('concede un único intento de recuperación entre solicitudes simultáneas de varias réplicas y un éxito vigente reabre la admisión', async () => {
      const demo = await nuevaDemo();
      await pausar(demo);
      await vencerPausa(demo);
      const decisiones = await Promise.all(Array.from({ length: 6 }, (_, i) => adaptador(demo, i % 2 ? replicaA : replicaB).admitir(randomUUID(), clave(), descripcion)));
      const concedidas = decisiones.filter(d => d.tipo === 'reservada');
      expect(concedidas).toHaveLength(1);
      expect(decisiones.filter(d => d.tipo === 'indisponible')).toHaveLength(5);
      expect(await estado(demo)).toMatchObject({ concesion: true, protegido: true });
      const titular = reservada(concedidas[0] as DecisionAdmision007);
      expect(await adaptador(demo).despachar(titular, () => Promise.resolve('ok'))).toMatchObject({ enviado: true });
      await adaptador(demo).finalizar(titular, { tipo: 'indisponible' }, 'exito');
      expect(await estado(demo)).toMatchObject({ concesion: false, protegido: false, fallos: 0, generacion: 1 });
      expect(await adaptador(demo).admitir(randomUUID(), clave(), descripcion)).toMatchObject({ tipo: 'reservada' });
    });

    it('un fallo del titular vuelve a pausar con una generación nueva', async () => {
      const demo = await nuevaDemo();
      await pausar(demo);
      await vencerPausa(demo);
      const a = adaptador(demo);
      const titular = await enviar(a);
      await a.finalizar(titular, { tipo: 'indisponible' }, 'fallo');
      const s = await estado(demo);
      expect(s).toMatchObject({ concesion: false, protegido: true, generacion: 2 });
      expect(s.pausa_ms).toBeGreaterThan(58_000);
      expect(await a.admitir(randomUUID(), clave(), descripcion)).toEqual({ tipo: 'indisponible' });
    });

    it('una concesión vencida sin resultado conserva la protección y vuelve a pausar; el titular ya no puede despachar', async () => {
      const demo = await nuevaDemo();
      await pausar(demo);
      await vencerPausa(demo);
      const a = adaptador(demo);
      const titular = reservada(await a.admitir(randomUUID(), clave(), descripcion));
      await replicaA.query("UPDATE catalogo_asistencia_demostraciones SET concesion_hasta=clock_timestamp()-interval '1 second' WHERE id=$1", [demo]);
      expect(await a.admitir(randomUUID(), clave(), descripcion)).toEqual({ tipo: 'indisponible' });
      expect(await estado(demo)).toMatchObject({ concesion: false, protegido: true, generacion: 2 });
      let envios = 0;
      expect(await a.despachar(titular, () => Promise.resolve(++envios))).toEqual({ enviado: false });
      expect([envios, await estadoIntento(titular)]).toEqual([0, 'sin_envio']);
    });

    it('si el titular se abandona sin envío, la siguiente solicitud elegible obtiene la concesión', async () => {
      const demo = await nuevaDemo();
      await pausar(demo);
      await vencerPausa(demo);
      const a = adaptador(demo);
      const titular = reservada(await a.admitir(randomUUID(), clave(), descripcion));
      expect(await a.admitir(randomUUID(), clave(), descripcion)).toEqual({ tipo: 'indisponible' });
      await a.abandonar(titular);
      expect(await estadoIntento(titular)).toBe('sin_envio');
      expect(await a.admitir(randomUUID(), clave(), descripcion)).toMatchObject({ tipo: 'reservada' });
    });
  });

  describe('plazos y conexiones (T027)', () => {
    it('no retiene conexiones ni transacciones durante la espera externa y corta a 5 s como máximo sin reintentos', async () => {
      const demo = await nuevaDemo();
      const { caso, proveedor } = casoDeUso(adaptador(demo), undefined, 600);
      proveedor.programar({ tipo: 'colgar' });
      const inicio = performance.now();
      const pendiente = caso.ejecutar(datos.cliente.id, clave(), { descripcion }).catch((e: { http: number; codigo: string }) => [e.http, e.codigo]);
      while (proveedor.llamadas() === 0) await new Promise(r => setTimeout(r, 5));
      const abiertas = await transaccionesAbiertas007(replicaB);
      expect(await pendiente).toEqual([503, 'ASISTENCIA_NO_DISPONIBLE']);
      const duracion = performance.now() - inicio;
      expect(abiertas).toBe(0);
      expect(duracion).toBeGreaterThanOrEqual(590);
      expect(duracion).toBeLessThan(2000);
      expect(proveedor.registro().map(l => [l.plazoMs, l.desenlace])).toEqual([[600, 'cancelada']]);
      expect(await estado(demo)).toMatchObject({ intentos: 1, fallos: 1 });
    });

    it('con la espera por defecto el proveedor recibe 5 s y un adaptador que no responde se corta en ≤ 5 s', async () => {
      const demo = await nuevaDemo();
      const { caso, proveedor } = casoDeUso(adaptador(demo));
      proveedor.programar({ tipo: 'ignorar' });
      const inicio = performance.now();
      await expect(caso.ejecutar(datos.cliente.id, clave(), { descripcion })).rejects.toMatchObject({ http: 503 });
      const duracion = performance.now() - inicio;
      expect(proveedor.registro().map(l => l.plazoMs)).toEqual([5000]);
      expect(duracion).toBeGreaterThanOrEqual(4900);
      expect(duracion).toBeLessThan(5600);
      expect(proveedor.llamadas()).toBe(1);
    }, 15_000);
  });
});
