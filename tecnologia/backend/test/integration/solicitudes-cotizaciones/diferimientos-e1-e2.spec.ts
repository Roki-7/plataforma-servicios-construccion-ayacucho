import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cargarContrato003 } from '../../soporte/solicitudes-cotizaciones/contrato-003.js';
import { cuerpoEstimada, cuerpoPublicable, montarUs1, type EntornoUs1 } from '../../soporte/solicitudes-cotizaciones/entorno-http.js';

// T095 · Diferimientos E1 y E2 verificados con la aplicación real y PostgreSQL real.
//  · CA-AVI-01 / FR-345: ninguna respuesta ni texto de pantalla afirma que un aviso fue enviado, entregado, visto o leído.
//  · FR-344 (E1 ampliado): el único registro adicional es el aviso de la primera publicación de una dirigida; los avisos se registran SOLO en tres casos y quedan REGISTRADO.
//  · RF13 y RF18 constan como parciales (spec.md y implementation-status.md).
//  · CA-FRO-01 (E2): ninguna operación HTTP de selección, aceptación ni contratación, ni tabla, ni estado; la 004 aún no existe.
let e: EntornoUs1; let tD: string; let tBeto: string; let tAna: string;
const cuerpos: string[] = [];
const registrar = <T extends { body: unknown }>(r: T): T => { cuerpos.push(JSON.stringify(r.body ?? '')); return r; };

/** Afirmaciones de que un aviso se envió, entregó, vio o leyó (también «se le notificó»). Los textos que niegan o describen el registro no coinciden. */
const AFIRMA = /(?:aviso|notificaci[oó]n)[^.\n]{0,80}\b(?:enviad|entregad|le[ií]d|vist[oa]\b|recibid)|\b(?:enviad|entregad|le[ií]d|vist[oa]\b|recibid)[^.\n]{0,40}\b(?:aviso|notificaci[oó]n)|\bse (?:le |les )?(?:notific|avis)[óo]|\b(?:notificamos|avisamos)\b|\bhemos (?:notificado|avisado)\b/i;
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
const archivos = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap(x => x.isDirectory() ? archivos(resolve(carpeta, x.name)) : /\.(ts|tsx)$/.test(x.name) ? [resolve(carpeta, x.name)] : []);
const avisos = async () => await e.db.query('SELECT tipo, cuenta_destinatario_id AS cuenta, solicitud_id AS solicitud, version_trabajo AS version, estado, clave_logica FROM avisos_negocio ORDER BY creado_en, id') as
  { tipo: string; cuenta: string; solicitud: string; version: number | null; estado: string; clave_logica: string }[];

beforeAll(async () => {
  e = await montarUs1();
  const d = e.datos;
  [tD, tBeto, tAna] = await Promise.all([e.token(d.clientes.clienteUno), e.token(d.prestadores.beto), e.token(d.prestadores.ana)]) as [string, string, string];
}, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

describe('FR-344 / CA-AVI-02 a 04 · los avisos se registran solo en tres casos y nunca se entregan', () => {
  test('una secuencia completa: solo la primera publicación de una dirigida, los cambios relevantes y el cierre registran avisos, y todos quedan REGISTRADO', async () => {
    const d = e.datos; const A = d.categorias.A;
    const paso = async (descripcion: string, accion: () => Promise<unknown>, esperados: number) => {
      const antes = (await avisos()).length; await accion(); const despues = await avisos();
      expect([descripcion, despues.length - antes]).toEqual([descripcion, esperados]);
      return despues.slice(antes);
    };
    // Publicada: guardar borrador, publicar y cambiar la privacidad NO registran avisos (CA-AVI-03).
    let borrador!: { solicitudId: string; version: number };
    await paso('crear un borrador', async () => { borrador = registrar(await e.crear(tD, cuerpoPublicable(e, { categoriaId: A })).expect(201)).body; }, 0);
    await paso('guardar el borrador', async () => { borrador = { ...borrador, version: registrar(await e.editar(tD, borrador.solicitudId, { version: borrador.version, medidas: 'Cambio de borrador' }).expect(200)).body.version }; }, 0);
    let pub!: { solicitudId: string; version: number; versionTrabajo: number };
    await paso('publicar una publicada', async () => { pub = registrar(await e.publicar(tD, borrador.solicitudId, { version: borrador.version }).expect(200)).body; }, 0);
    await paso('cambiar la privacidad', async () => { pub = { ...pub, version: registrar(await e.editar(tD, pub.solicitudId, { version: pub.version, compartirFotografias: true }).expect(200)).body.version }; }, 0);
    // Beto cotiza; Ana no. Un cambio relevante registra un aviso solo para Beto (CA-AVI-04).
    const c = registrar(await e.cotizar(tBeto, pub.solicitudId, cuerpoEstimada(pub.versionTrabajo)).expect(201)).body;
    expect(c.cotizacionId).toBeTruthy();
    const cambio = await paso('cambio relevante con una cotización', async () => { pub = { ...pub, version: registrar(await e.editar(tD, pub.solicitudId, { version: pub.version, descripcion: 'Muro de ladrillo de 3 x 2 m con acabado distinto.' }).expect(200)).body.version }; }, 1);
    expect(cambio[0]).toMatchObject({ tipo: 'SOLICITUD_CAMBIADA', cuenta: d.prestadores.beto.cuentaId, solicitud: pub.solicitudId, version: 2, estado: 'REGISTRADO' });
    expect(cambio.some(a => a.cuenta === d.prestadores.ana.cuentaId || a.cuenta === d.clientes.clienteUno.cuentaId)).toBe(false);   // quien no cotizó y el dueño no reciben aviso
    const cierre = await paso('cierre de una ABIERTA', async () => { registrar(await e.cerrarSolicitud(tD, pub.solicitudId, { version: pub.version }).expect(200)); }, 1);
    expect(cierre[0]).toMatchObject({ tipo: 'SOLICITUD_CERRADA', cuenta: d.prestadores.beto.cuentaId, version: null, estado: 'REGISTRADO' });
    // Dirigida: el borrador no registra; la primera publicación registra exactamente un aviso para el destinatario y su repetición con la misma clave no lo duplica (CA-AVI-02).
    const dirigida = registrar(await e.crear(tD, { tipo: 'DIRIGIDA', prestadorId: d.prestadores.elena.prestadorId, descripcion: 'Reparación del muro del huerto.', categoriaId: A, distrito: 'ayacucho', fechaDesde: '2031-03-10', fechaHasta: '2031-03-20' }).expect(201)).body;
    expect((await avisos()).filter(a => a.solicitud === dirigida.solicitudId)).toHaveLength(0);
    const clave = randomUUID();
    const primera = await paso('primera publicación de una dirigida', async () => { registrar(await e.publicar(tD, dirigida.solicitudId, { version: dirigida.version }, clave).expect(200)); }, 1);
    expect(primera[0]).toMatchObject({ tipo: 'SOLICITUD_DIRIGIDA_PUBLICADA', cuenta: d.prestadores.elena.cuentaId, solicitud: dirigida.solicitudId, version: 1, estado: 'REGISTRADO' });
    await paso('repetir la publicación con la misma clave', async () => { registrar(await e.publicar(tD, dirigida.solicitudId, { version: dirigida.version }, clave).expect(200)); }, 0);
    // Todos los avisos registrados: solo tres tipos, siempre REGISTRADO, con clave lógica determinista y sin texto libre.
    const todos = await avisos();
    expect(new Set(todos.map(a => a.tipo))).toEqual(new Set(['SOLICITUD_CAMBIADA', 'SOLICITUD_CERRADA', 'SOLICITUD_DIRIGIDA_PUBLICADA']));
    expect(todos.every(a => a.estado === 'REGISTRADO')).toBe(true);
    expect(new Set(todos.map(a => a.clave_logica)).size).toBe(todos.length);
    expect(await e.db.query("SELECT 1 FROM information_schema.columns WHERE table_name='avisos_negocio' AND column_name NOT IN ('id','cuenta_destinatario_id','tipo','solicitud_id','version_trabajo','clave_logica','estado','creado_en','contratacion_id','observacion_id','leido_en','entrega_correo','prioridad','intentos_entrega','proximo_intento_en','lease_hasta','enviado_en','recuperaciones','motivo_entrega')")).toEqual([]);
  }, 120000);

  test('la base de datos solo admite esos tres tipos de aviso y el estado REGISTRADO: no hay entrega, visualización ni lectura que preparar aquí', async () => {
    const [tipos] = await e.db.query("SELECT pg_get_constraintdef(oid) AS definicion FROM pg_constraint WHERE conrelid='avisos_negocio'::regclass AND contype='c' AND conname LIKE 'avisos_negocio_tipo%'") as { definicion: string }[];
    expect(['SOLICITUD_DIRIGIDA_PUBLICADA', 'SOLICITUD_CAMBIADA', 'SOLICITUD_CERRADA'].every(t => tipos!.definicion.includes(t))).toBe(true);
    expect(new Set(tipos!.definicion.match(/'[A-Z_]+'/g) ?? []).size).toBe(3 + 6 + 4); // los tres de la 003, los seis de la 004 y los cuatro de la 005 (solo registro)
    const [estado] = await e.db.query("SELECT pg_get_constraintdef(oid) AS definicion FROM pg_constraint WHERE conrelid='avisos_negocio'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%estado%'") as { definicion: string }[];
    expect(estado!.definicion).toMatch(/estado = 'REGISTRADO'/);
    const columnas = (await e.db.query("SELECT column_name FROM information_schema.columns WHERE table_name='avisos_negocio'") as { column_name: string }[]).map(c => c.column_name);
    // La 003 no prepara entrega ni lectura: las únicas columnas de ese tipo son las que añade la 006 (leido_en, entrega_correo, intentos_entrega, enviado_en, motivo_entrega); ninguna otra.
    expect(columnas.filter(c => /entreg|vist|le[ií]d|canal|envi/.test(c)).sort()).toEqual(['entrega_correo', 'enviado_en', 'intentos_entrega', 'leido_en', 'motivo_entrega']);
  });
});

describe('CA-AVI-01 / FR-345 · ningún texto afirma que un aviso fue enviado, entregado, visto o leído', () => {
  test('el detector reconoce las afirmaciones prohibidas y no confunde con textos legítimos (sensibilidad)', () => {
    for (const mal of ['Se le notificó al prestador.', 'El aviso fue enviado al cliente.', 'Aviso entregado', 'La notificación ya fue leída.', 'Ya vimos tu aviso: visto', 'Hemos notificado al prestador', 'Notificamos a los interesados']) expect([mal, AFIRMA.test(mal)]).toEqual([mal, true]);
    for (const bien of ['Cotización enviada el 3 de marzo.', 'La solicitud cambió: revise su cotización.', 'Requiere revisión', 'Foto no compartida', 'aviso REGISTRADO', 'Los avisos se registran, no se envían.']) expect([bien, AFIRMA.test(bien)]).toEqual([bien, false]);
  });
  test('ninguna respuesta de la secuencia anterior contiene una afirmación de envío, entrega, visualización o lectura de un aviso', () => {
    expect(cuerpos.length).toBeGreaterThan(8);
    expect(cuerpos.filter(c => AFIRMA.test(c))).toEqual([]);
    expect(cuerpos.join(' ')).not.toMatch(/"(?:avisoEnviado|avisoEntregado|avisoLeido|notificado|entregado|leido|visto)"/);
  });
  test('el contrato de la API y todo el texto de la interfaz de 003 están libres de esas afirmaciones', () => {
    const contrato = readFileSync(resolve('contracts/solicitudes-cotizaciones.openapi.json'), 'utf8');
    expect(contrato.split('\n').filter(l => AFIRMA.test(l))).toEqual([]);
    const raiz = resolve('..', 'frontend', 'src', 'features', 'solicitudes-cotizaciones');
    const todos = archivos(raiz);
    expect(todos.length).toBeGreaterThan(20);
    const hallazgos = todos.flatMap(f => sinComentarios(readFileSync(f, 'utf8')).split('\n').map((l, i) => ({ f, i: i + 1, l })).filter(x => AFIRMA.test(x.l)).map(x => `${x.f}:${x.i}`));
    expect(hallazgos).toEqual([]);
  });
  test('ninguna operación del contrato ni ruta expone los avisos: su consulta es de la 006', async () => {
    const contrato = await cargarContrato003();
    expect(Object.keys((contrato as { paths: object }).paths).filter(p => /aviso|notificaci/i.test(p))).toEqual([]);
    for (const ruta of ['/api/v1/avisos', '/api/v1/notificaciones', '/api/v1/solicitudes/avisos']) {
      const r = await e.http.get(ruta).set('Authorization', `Bearer ${tD}`);
      // `/solicitudes/avisos` coincide con la ruta de detalle y su identificador no es un UUID: 400. Las demás no existen: 404. Ninguna entrega datos.
      expect([ruta, [400, 404].includes(r.status)]).toEqual([ruta, true]);
      expect(r.body).not.toHaveProperty('elementos');
    }
  });
});

describe('RF13 y RF18 constan como parciales (E1 y E2)', () => {
  test('la especificación declara los diferimientos E1 y E2 y no promete notificaciones ni contratación completas', () => {
    const spec = readFileSync(resolve('..', '..', 'specs', '003-solicitudes-y-cotizaciones', 'spec.md'), 'utf8');
    expect(spec).toMatch(/\*\*E1 · RF13 parcialmente diferido/);
    expect(spec).toMatch(/RF13 se cierra en la 003 como parcial/);
    expect(spec).toMatch(/\*\*E2 · RF18 parcialmente diferido/);
    expect(spec).toMatch(/no completa las notificaciones/);
  });
});

describe('CA-FRO-01 / E2 · ninguna operación de selección, aceptación ni contratación', () => {
  test('las rutas típicas de la 004 no existen: ninguna responde con éxito con una sesión válida, y no cambian los datos', async () => {
    const solicitud = registrar(await e.crear(tD, cuerpoPublicable(e, { categoriaId: e.datos.categorias.A })).expect(201)).body;
    const pub = registrar(await e.publicar(tD, solicitud.solicitudId, { version: solicitud.version }).expect(200)).body;
    const cot = registrar(await e.cotizar(tAna, pub.solicitudId, cuerpoEstimada(pub.versionTrabajo)).expect(201)).body;
    const antes = JSON.stringify(await e.db.query('SELECT id, estado, version, version_actual FROM cotizaciones ORDER BY id'));
    const posts = [`/api/v1/cotizaciones/${cot.cotizacionId}/seleccion`, `/api/v1/cotizaciones/${cot.cotizacionId}/aceptacion`, `/api/v1/cotizaciones/${cot.cotizacionId}/aceptar`,
      `/api/v1/solicitudes/${pub.solicitudId}/seleccion`, `/api/v1/solicitudes/${pub.solicitudId}/contratacion`, '/api/v1/contrataciones', `/api/v1/contrataciones/${randomUUID()}/confirmacion`];
    for (const ruta of posts) {
      const r = await e.http.post(ruta).set('Authorization', `Bearer ${tD}`).set('Origin', e.config.origen).set('Idempotency-Key', randomUUID()).send({});
      expect([ruta, [400, 404].includes(r.status)]).toEqual([ruta, true]);   // 404 (ruta inexistente) o 400 (el middleware del contrato la rechaza); nunca 2xx
    }
    const lectura = await e.http.get('/api/v1/contrataciones').set('Authorization', `Bearer ${tD}`);
    expect([400, 404]).toContain(lectura.status);
    expect(JSON.stringify(await e.db.query('SELECT id, estado, version, version_actual FROM cotizaciones ORDER BY id'))).toBe(antes);
  });
  test('ninguna respuesta de la 003 produce SELECCIONADA, NO_SELECCIONADA, CONTRATADA ni COMPLETADA', () => {
    expect(cuerpos.join(' ')).not.toMatch(/SELECCIONADA|NO_SELECCIONADA|CONTRATADA|COMPLETADA/);
  });
});
