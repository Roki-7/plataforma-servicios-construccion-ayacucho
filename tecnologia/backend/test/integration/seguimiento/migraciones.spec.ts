import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { conCierreSolicitado, confirmada, montar005, respuestaValida, textoValido, type Entorno005 } from '../../soporte/seguimiento/escenarios.js';

// Migraciones 1796000000008 a 011 (data-model.md §1–§4): restricciones, disparadores e índices con PostgreSQL real. Las escrituras directas imitan un defecto de la aplicación.
let e: Entorno005;
beforeAll(async () => { e = await montar005(); }, 240000);
afterAll(async () => { await e?.cerrar(); }, 120000);

const filas = async (sql: string, ...p: unknown[]) => await e.db.query(sql, p) as Record<string, unknown>[];
const rechaza = (sql: string, ...p: unknown[]) => expect(e.db.query(sql, p)).rejects.toThrow();

describe('Contrataciones (008)', () => {
  test('estados nuevos solo por sus transiciones: EN_EJECUCION y los saltos se rechazan y FINALIZADA es de solo lectura', async () => {
    const c = await confirmada(e);
    await rechaza("UPDATE contrataciones SET estado = 'EN_EJECUCION', version = version + 1 WHERE id = $1", c.contratacionId);
    await rechaza("UPDATE contrataciones SET estado = 'FINALIZADA', version = version + 1 WHERE id = $1", c.contratacionId);
    await rechaza("UPDATE contrataciones SET estado = 'CONFIRMADA', version = version + 1 WHERE id = $1", c.contratacionId);
    await e.solicitarCierre(c.prestadorToken, c.contratacionId, { version: c.version }).expect(200);
    await rechaza("UPDATE contrataciones SET estado = 'CONFIRMADA', version = version + 1 WHERE id = $1", c.contratacionId);
    await rechaza("UPDATE contrataciones SET estado = 'CANCELADA', causa = 'SELECCION_RETIRADA', version = version + 1 WHERE id = $1", c.contratacionId);
    await rechaza('UPDATE contrataciones SET fecha_limite = fecha_limite + interval \'1 day\' WHERE id = $1', c.contratacionId);
    await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version + 1 }).expect(200);
    await rechaza("UPDATE contrataciones SET version = version + 1, actualizada_en = now() WHERE id = $1", c.contratacionId);
    await rechaza("UPDATE contrataciones SET estado = 'CIERRE_SOLICITADO', version = version + 1 WHERE id = $1", c.contratacionId);
    await rechaza('DELETE FROM contrataciones WHERE id = $1', c.contratacionId);
  });

  test('el historial exige el par y el actor: solo el prestador pide el cierre y solo el cliente finaliza; nada se modifica ni se borra', async () => {
    const c = await conCierreSolicitado(e);
    const insertar = (desde: string | null, hacia: string, actor: string, cuenta: string | null) => e.db.query('INSERT INTO contrataciones_transiciones (contratacion_id, desde, hacia, actor_rol, actor_cuenta_id) VALUES ($1, $2, $3, $4, $5)',
      [c.contratacionId, desde, hacia, actor, cuenta]);
    await expect(insertar('CONFIRMADA', 'CIERRE_SOLICITADO', 'CLIENTE', c.escenario.cliente.cuentaId)).rejects.toThrow();
    await expect(insertar('CIERRE_SOLICITADO', 'FINALIZADA', 'PRESTADOR', c.escenario.cotizaciones.ana!.prestador.cuentaId)).rejects.toThrow();
    await expect(insertar('CIERRE_SOLICITADO', 'FINALIZADA', 'SISTEMA', null)).rejects.toThrow();
    await expect(insertar('CONFIRMADA', 'FINALIZADA', 'CLIENTE', c.escenario.cliente.cuentaId)).rejects.toThrow();
    await expect(insertar('FINALIZADA', 'CIERRE_SOLICITADO', 'PRESTADOR', c.escenario.cotizaciones.ana!.prestador.cuentaId)).rejects.toThrow();
    await expect(insertar('CONFIRMADA', 'EN_EJECUCION', 'PRESTADOR', c.escenario.cotizaciones.ana!.prestador.cuentaId)).rejects.toThrow();
    await rechaza("UPDATE contrataciones_transiciones SET actor_rol = 'SISTEMA' WHERE contratacion_id = $1", c.contratacionId);
    await rechaza('DELETE FROM contrataciones_transiciones WHERE contratacion_id = $1', c.contratacionId);
  });

  test('los términos aceptados no cambian en ningún estado', async () => {
    const c = await conCierreSolicitado(e);
    await rechaza('UPDATE contrataciones_terminos SET precio_centimos = 1 WHERE contratacion_id = $1', c.contratacionId);
    await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(200);
    await rechaza('UPDATE contrataciones_terminos SET alcance = $2 WHERE contratacion_id = $1', c.contratacionId, 'Otro alcance distinto del aceptado.');
    await rechaza('DELETE FROM contrataciones_terminos WHERE contratacion_id = $1', c.contratacionId);
  });

  test('índices: ux_contratacion_activa ocupa CIERRE_SOLICITADO y no FINALIZADA; existen los de cierres pendientes y por estado de destino', async () => {
    const def = (await filas("SELECT indexdef FROM pg_indexes WHERE indexname = 'ux_contratacion_activa'"))[0]!['indexdef'] as string;
    expect(def).toContain('CIERRE_SOLICITADO'); expect(def).not.toContain('FINALIZADA');
    const nombres = (await filas("SELECT indexname FROM pg_indexes WHERE tablename IN ('contrataciones','contrataciones_transiciones')")).map(f => f['indexname']);
    expect(nombres).toEqual(expect.arrayContaining(['contrataciones_cierre_pendiente', 'contrataciones_transiciones_por_hacia']));
  });
});

describe('Solicitudes (009)', () => {
  test('COMPLETADA solo desde CONTRATADA, sin otro cambio, de solo lectura y sin salida', async () => {
    const abierta = await confirmada(e);
    const otra = (await filas('SELECT id FROM solicitudes WHERE estado = $1 LIMIT 1', 'ABIERTA'))[0];
    if (otra) await rechaza("UPDATE solicitudes SET estado = 'COMPLETADA', version = version + 1 WHERE id = $1", otra['id']);
    await rechaza("UPDATE solicitudes SET estado = 'COMPLETADA', version = version + 1, descripcion = 'Descripción distinta de la acordada.' WHERE id = $1", abierta.solicitudId);
    await rechaza("UPDATE solicitudes SET estado = 'ABIERTA' WHERE id = $1", abierta.solicitudId);
    await rechaza("INSERT INTO solicitudes_bitacora (id, solicitud_id, actor_cuenta_id, tipo, version, version_trabajo, campos_cambiados) VALUES (gen_random_uuid(), $1, $2, 'DESCONOCIDA', 99, 1, '{}')", abierta.solicitudId, abierta.escenario.cliente.cuentaId);
    const c = await conCierreSolicitado(e);
    await e.conformidad(c.clienteToken, c.contratacionId, { version: c.version }).expect(200);
    await rechaza("UPDATE solicitudes SET descripcion = 'Otra descripción distinta de la anterior.' WHERE id = $1", c.solicitudId);
    await rechaza("UPDATE solicitudes SET estado = 'CONTRATADA', version = version + 1 WHERE id = $1", c.solicitudId);
    await rechaza("UPDATE solicitudes SET estado = 'CERRADA', cerrada_en = now(), version = version + 1 WHERE id = $1", c.solicitudId);
  });
});

describe('Notificaciones (010)', () => {
  test('los cuatro tipos nuevos exigen su forma y su clave lógica; los de la 003 y la 004 no cambian', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    const cuenta = c.escenario.cliente.cuentaId; const obs = o.body.observacionId as string;
    const insertar = (tipo: string, contratacion: string | null, observacion: string | null, clave: string) => e.db.query(
      'INSERT INTO avisos_negocio (cuenta_destinatario_id, tipo, solicitud_id, version_trabajo, clave_logica, contratacion_id, observacion_id) VALUES ($1, $2, $3, NULL, $4, $5, $6)',
      [cuenta, tipo, c.solicitudId, clave, contratacion, observacion]);
    await expect(insertar('OBSERVACION_REGISTRADA', c.contratacionId, null, `OBSERVACION_REGISTRADA:${obs}:${cuenta}`)).rejects.toThrow();
    await expect(insertar('OBSERVACION_ATENDIDA', c.contratacionId, obs, `OBSERVACION_ATENDIDA:${c.contratacionId}:${cuenta}`)).rejects.toThrow();
    await expect(insertar('CIERRE_SOLICITADO', c.contratacionId, obs, `CIERRE_SOLICITADO:${c.contratacionId}:${cuenta}`)).rejects.toThrow();
    await expect(insertar('CONTRATACION_FINALIZADA', null, null, `CONTRATACION_FINALIZADA::${cuenta}`)).rejects.toThrow();
    await expect(insertar('TIPO_INEXISTENTE', c.contratacionId, null, `TIPO_INEXISTENTE:${c.contratacionId}:${cuenta}`)).rejects.toThrow();
    // Un mismo aviso de observación para el mismo destinatario no se duplica: la clave lógica es única.
    const ya = await filas("SELECT clave_logica FROM avisos_negocio WHERE observacion_id = $1", obs);
    expect(ya).toHaveLength(1);
    await expect(insertar('OBSERVACION_REGISTRADA', c.contratacionId, obs, ya[0]!['clave_logica'] as string)).rejects.toThrow();
  });
});

describe('Seguimiento (011)', () => {
  test('la observación solo se inserta con CIERRE_SOLICITADO y con el siguiente número; texto y respuesta cumplen su forma', async () => {
    const sin = await confirmada(e);
    const insertar = (contratacionId: string, numero: number, texto: string) => e.db.query('INSERT INTO seguimiento_observaciones (id, contratacion_id, numero, autor_cuenta_id, texto) VALUES ($1, $2, $3, $4, $5)',
      [randomUUID(), contratacionId, numero, sin.escenario.cliente.cuentaId, texto]);
    await expect(insertar(sin.contratacionId, 1, textoValido())).rejects.toThrow();
    await expect(insertar(randomUUID(), 1, textoValido())).rejects.toThrow();
    const c = await conCierreSolicitado(e);
    await expect(insertar(c.contratacionId, 2, textoValido())).rejects.toThrow();
    await expect(insertar(c.contratacionId, 1, 'corto')).rejects.toThrow();
    await expect(insertar(c.contratacionId, 1, ` ${textoValido()}`)).rejects.toThrow();
    await expect(insertar(c.contratacionId, 1, `texto con control \u0007 incluido`)).rejects.toThrow();
    await expect(insertar(c.contratacionId, 1, 'x'.repeat(1001))).rejects.toThrow();
    await insertar(c.contratacionId, 1, textoValido());
    await expect(insertar(c.contratacionId, 1, textoValido(2))).rejects.toThrow();
    await insertar(c.contratacionId, 2, `Línea uno de la observación\nlínea dos de la observación`);
  });

  test('inmutabilidad: sin borrado, texto, autor y respuesta escritos una vez, transiciones válidas, versión de uno en uno y RESUELTA de solo lectura', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    const id = o.body.observacionId as string;
    await rechaza('DELETE FROM seguimiento_observaciones WHERE id = $1', id);
    await rechaza("UPDATE seguimiento_observaciones SET texto = 'Texto reescrito después de registrarlo.' WHERE id = $1", id);
    await rechaza('UPDATE seguimiento_observaciones SET autor_cuenta_id = $2 WHERE id = $1', id, randomUUID());
    await rechaza('UPDATE seguimiento_observaciones SET numero = 9 WHERE id = $1', id);
    await rechaza("UPDATE seguimiento_observaciones SET estado = 'RESUELTA', respuesta = $2, respondida_en = now(), respondida_por_cuenta_id = $3, resolucion = 'CLIENTE', resuelta_en = now(), resuelta_por_cuenta_id = $3, version = 2 WHERE id = $1",
      id, respuestaValida(), randomUUID());
    await rechaza("UPDATE seguimiento_observaciones SET estado = 'ATENDIDA', respuesta = $2, respondida_en = now(), respondida_por_cuenta_id = $3, version = 5 WHERE id = $1", id, respuestaValida(), randomUUID());
    await e.atender(c.prestadorToken, c.contratacionId, id, { version: 1, texto: respuestaValida() }).expect(200);
    await rechaza("UPDATE seguimiento_observaciones SET respuesta = 'Respuesta reescrita después de enviarla.', version = 3 WHERE id = $1", id);
    await rechaza("UPDATE seguimiento_observaciones SET estado = 'ABIERTA', respuesta = NULL, respondida_en = NULL, respondida_por_cuenta_id = NULL, version = 3 WHERE id = $1", id);
    await e.resolver(c.clienteToken, c.contratacionId, id, { version: 2 }).expect(200);
    await rechaza("UPDATE seguimiento_observaciones SET resolucion = 'CONFORMIDAD', version = 4 WHERE id = $1", id);
    await rechaza('UPDATE seguimiento_observaciones SET actualizada_en = now() WHERE id = $1', id);
    await rechaza('DELETE FROM seguimiento_observaciones WHERE id = $1', id);
  });

  test('coherencia de columnas: un estado no admite campos de otro (ATENDIDA sin respuesta, ABIERTA con resolución)', async () => {
    const c = await conCierreSolicitado(e);
    const o = await e.observar(c.clienteToken, c.contratacionId, { texto: textoValido() }).expect(201);
    await rechaza("UPDATE seguimiento_observaciones SET estado = 'ATENDIDA', version = 2 WHERE id = $1", o.body.observacionId);
    await rechaza("UPDATE seguimiento_observaciones SET resolucion = 'CLIENTE', version = 2 WHERE id = $1", o.body.observacionId);
  });
});
