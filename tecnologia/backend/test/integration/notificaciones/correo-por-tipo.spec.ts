import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { puertosDeAvisos006 } from '../../../src/composicion/avisos-006.js';
import { catalogoAvisos } from '../../../src/modulos/notificaciones/dominio/catalogo-avisos.js';
import { asuntoAviso, plantillaAviso } from '../../../src/modulos/notificaciones/dominio/plantillas-correo.js';
import { tiposAvisoNegocio, type TipoAvisoNegocio } from '../../../src/modulos/notificaciones/dominio/tipos-aviso.js';
import { SmtpNodemailer } from '../../../src/modulos/notificaciones/infraestructura/smtp.js';
import { WorkerAvisosNegocio } from '../../../src/modulos/notificaciones/infraestructura/worker-avisos-negocio.js';
import { elegirDe, escenario004, hora, relojControlable } from '../../soporte/contratacion/escenarios.js';
import { cuerpoEstimada, cuerpoPublicable } from '../../soporte/solicitudes-cotizaciones/entorno-http.js';
import { comoEntorno005, conCierreSolicitado, montar006, respuestaValida, textoValido, type Entorno006 } from '../../soporte/notificaciones/escenarios.js';

// T032 · Correo real contra Mailpit por cada tipo de aviso. Los avisos nacen de operaciones reales de la API (nada se inserta a mano), el proceso de envío los entrega por SMTP y cada
// mensaje se reconoce por su `Message-ID`, que es el identificador del aviso. Se comprueba, para los 11 tipos con correo: asunto, remitente, destinatario, cuerpo exacto, enlace único a la
// bandeja, ausencia de datos de negocio y de las partes, y un solo mensaje por aviso. Para `SOLICITUD_CAMBIADA` y `SOLICITUD_CERRADA` se comprueba que nunca se envía nada.
const reloj = relojControlable();
let e: Entorno006;
let smtp: SmtpNodemailer;
beforeAll(async () => { e = await montar006({ worker: false, reloj }); smtp = new SmtpNodemailer(e.config.smtp); }, 240000);
afterAll(async () => { try { smtp?.cerrar(); } finally { await e?.cerrar(); } }, 120000);

const sql = async (texto: string, ...p: unknown[]) => await e.db.query(texto, p) as Record<string, unknown>[];
const dominio = () => new URL(e.config.urlPublica).hostname;
const conCorreo = tiposAvisoNegocio.filter(t => catalogoAvisos[t].correo);
const sinCorreo = tiposAvisoNegocio.filter(t => !catalogoAvisos[t].correo);

interface Aviso { id: string; tipo: TipoAvisoNegocio; cuenta: string; entrega: string; motivo: string | null; intentos: number; prioridad: number }
const avisosDe = async (campo: 'solicitud_id' | 'contratacion_id', id: string): Promise<Aviso[]> =>
  (await sql(`SELECT id, tipo, cuenta_destinatario_id AS cuenta, entrega_correo AS entrega, motivo_entrega AS motivo, intentos_entrega AS intentos, prioridad FROM avisos_negocio WHERE ${campo} = $1 ORDER BY creado_en, id`, id)) as unknown as Aviso[];

/** Envía por SMTP real todo lo pendiente (el proceso toma como máximo un lote por pasada). */
async function enviarPendientes(): Promise<void> {
  const p = puertosDeAvisos006(e.db);
  const w = new WorkerAvisosNegocio(e.db, smtp, p.directorio, p.plazos, { urlPublica: e.config.urlPublica });
  for (let i = 0; i < 40; i += 1) {
    await w.paso();
    if (Number((await sql("SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo IN ('PENDIENTE','ENVIANDO')"))[0]!['n']) === 0) return;
  }
  throw new Error('Quedaron avisos pendientes de envío.');
}

const idMensaje = (avisoId: string) => `${avisoId}@${dominio()}`;
const mailpit = () => process.env['MAILPIT_API'] ?? 'http://127.0.0.1:8027';
interface Correo { ID: string; MessageID: string; Subject: string; Text: string; HTML: string; From: { Address: string }; To: { Address: string }[]; Headers: Record<string, string[]> }
/** Mensajes de Mailpit cuyo `Message-ID` es el del aviso (se espera a que lleguen). Búsqueda directa por `Message-ID`, sin depender de cuántos correos tenga la dirección. */
async function correosDelAviso(avisoId: string): Promise<Correo[]> {
  for (let i = 0; i < 40; i += 1) {
    const r = await fetch(`${mailpit()}/api/v1/search?query=${encodeURIComponent(`message-id:"${idMensaje(avisoId)}"`)}`);
    expect(r.ok).toBe(true);
    const lista = ((await r.json()) as { messages?: { ID: string }[] }).messages ?? [];
    if (lista.length) return await Promise.all(lista.map(async m => {
      const cuerpo = await (await fetch(`${mailpit()}/api/v1/message/${m.ID}`)).json() as Omit<Correo, 'Headers'>;
      const cabeceras = await (await fetch(`${mailpit()}/api/v1/message/${m.ID}/headers`)).json() as Record<string, string[]>;
      return { ...cuerpo, Headers: cabeceras };
    }));
    await new Promise(r => setTimeout(r, 250));
  }
  return [];
}
/** Para comprobar que NO hay correo no se espera: se consulta una sola vez, tras haber enviado todo lo pendiente. */
async function hayCorreoDelAviso(avisoId: string): Promise<number> {
  const r = await fetch(`${mailpit()}/api/v1/search?query=${encodeURIComponent(`message-id:"${idMensaje(avisoId)}"`)}`);
  expect(r.ok).toBe(true);
  return ((await r.json()) as { messages?: unknown[] }).messages?.length ?? 0;
}

const resultado = new Map<TipoAvisoNegocio, Aviso[]>();
const guardar = (avisos: Aviso[]) => { for (const a of avisos) resultado.set(a.tipo, [...(resultado.get(a.tipo) ?? []), a]); };
/** La dirección de la cuenta, resuelta por el mismo directorio que usa el proceso de envío. */
const correoDeCuenta = async (cuentaId: string) => (await puertosDeAvisos006(e.db).directorio.correoDe(cuentaId)) ?? '';

describe('T032 · los avisos de cada tipo nacen de operaciones reales', () => {
  test('se generan los 13 tipos con la API: solicitudes, cotizaciones, contratación y seguimiento', async () => {
    const cliente = e.datos.clientes.clienteUno; const clienteToken = await e.token(cliente); const beto = e.datos.prestadores.beto; const betoToken = await e.token(beto);
    const ana = e.datos.prestadores.ana;

    // 003 · una dirigida publicada (SOLICITUD_DIRIGIDA_PUBLICADA), un cambio relevante con una cotización activa (SOLICITUD_CAMBIADA) y un cierre con interesados (SOLICITUD_CERRADA).
    const dirigida = (await e.crear(clienteToken, { tipo: 'DIRIGIDA', prestadorId: ana.prestadorId, descripcion: 'Instalar un baño completo en la planta alta.', categoriaId: e.datos.categorias.A1, distrito: 'ayacucho', fechaDesde: '2031-04-01' }).expect(201)).body;
    await e.publicar(clienteToken, dirigida.solicitudId, { version: dirigida.version }).expect(200);
    guardar(await avisosDe('solicitud_id', dirigida.solicitudId));

    const nueva = async () => { const c = (await e.crear(clienteToken, cuerpoPublicable({ datos: e.datos } as never)).expect(201)).body; return (await e.publicar(clienteToken, c.solicitudId, { version: c.version }).expect(200)).body as { solicitudId: string; version: number; versionTrabajo: number }; };
    const cambiada = await nueva();
    await e.cotizar(betoToken, cambiada.solicitudId, cuerpoEstimada(cambiada.versionTrabajo)).expect(201);
    await e.editar(clienteToken, cambiada.solicitudId, { version: cambiada.version, medidas: '4 m de largo por 2 m de alto' }).expect(200);
    guardar(await avisosDe('solicitud_id', cambiada.solicitudId));
    const cerrada = await nueva();
    await e.cotizar(betoToken, cerrada.solicitudId, cuerpoEstimada(cerrada.versionTrabajo)).expect(201);
    await e.cerrarSolicitud(clienteToken, cerrada.solicitudId, { version: cerrada.version }).expect(200);
    guardar(await avisosDe('solicitud_id', cerrada.solicitudId));

    // 004 · selección abierta (SELECCION_RECIBIDA, que solo se envía mientras el plazo está abierto), confirmación y cotización no seleccionada.
    const a = await escenario004(e, { cotizan: { ana: 'DEFINITIVA', beto: 'DEFINITIVA' } });
    const elegida = await elegirDe(e, a, 'ana').expect(201);
    await enviarPendientes();
    await e.confirmar(a.cotizaciones.ana!.token, elegida.body.contratacionId, { version: elegida.body.version }).expect(200);
    guardar(await avisosDe('contratacion_id', elegida.body.contratacionId));
    // Rechazo, retiro y vencimiento.
    const r = await escenario004(e); const elegidaR = await elegirDe(e, r, 'ana').expect(201);
    await enviarPendientes();
    await e.rechazar(r.cotizaciones.ana!.token, elegidaR.body.contratacionId, { version: elegidaR.body.version }).expect(200);
    guardar(await avisosDe('contratacion_id', elegidaR.body.contratacionId));
    const t = await escenario004(e); const elegidaT = await elegirDe(e, t, 'ana').expect(201);
    await e.retirar(t.clienteToken, elegidaT.body.contratacionId, { version: elegidaT.body.version }).expect(200);
    guardar(await avisosDe('contratacion_id', elegidaT.body.contratacionId));
    const v = await escenario004(e); const elegidaV = await elegirDe(e, v, 'ana').expect(201);
    reloj.avanzar(25 * hora); await e.vencer();
    guardar(await avisosDe('contratacion_id', elegidaV.body.contratacionId));

    // 005 · cierre solicitado, observación registrada y atendida, conformidad y finalización.
    const c1 = await conCierreSolicitado(comoEntorno005(e));
    const o = await e.observar(c1.clienteToken, c1.contratacionId, { texto: textoValido() }).expect(201);
    await e.atender(c1.prestadorToken, c1.contratacionId, o.body.observacionId, { version: 1, texto: respuestaValida() }).expect(200);
    guardar(await avisosDe('contratacion_id', c1.contratacionId));
    const c2 = await conCierreSolicitado(comoEntorno005(e));
    await e.conformidad(c2.clienteToken, c2.contratacionId, { version: c2.version }).expect(200);
    guardar(await avisosDe('contratacion_id', c2.contratacionId));

    expect([...resultado.keys()].sort()).toEqual([...tiposAvisoNegocio].sort());
    expect(conCorreo).toHaveLength(11); expect(sinCorreo.sort()).toEqual(['SOLICITUD_CAMBIADA', 'SOLICITUD_CERRADA']);
    await enviarPendientes();
  }, 600000);
});

const sentinelas = ['muro de ladrillo', 'cemento pulido', '250000', '2500', '2.500', '2,500', 'S/', '50 %', 'baño completo', 'planta alta', 'muro norte', 'acabado', 'medidas',
  'Ana Albañil', 'Beto Gasfitero', 'Cliente Uno', 'Cliente Dos', 'ana.prestadora', 'beto.prestador', 'cliente.uno', 'cliente.dos', 'example.invalid'];

describe('T032 · el correo de cada tipo con correo llega a Mailpit, exacto y sin datos sensibles', () => {
  test.each(conCorreo)('%s: un solo correo con asunto, remitente, destinatario, cuerpo exacto y enlace a la bandeja; nada del negocio', async (tipo) => {
    const avisos = resultado.get(tipo) ?? [];
    expect(avisos.length).toBeGreaterThan(0);
    // SELECCION_RECIBIDA solo se envía mientras el plazo sigue abierto: las selecciones ya resueltas se omiten (se comprueba más abajo).
    const actuales = await Promise.all(avisos.map(async a => (await sql('SELECT entrega_correo AS entrega FROM avisos_negocio WHERE id = $1', a.id))[0]!));
    const idsEnviados = avisos.filter((_, i) => actuales[i]!['entrega'] === 'ENVIADO');
    expect(idsEnviados.length).toBeGreaterThan(0); // al menos un aviso de este tipo llegó a ENVIADO
    const plantilla = plantillaAviso(e.config.urlPublica, catalogoAvisos[tipo].prioridad === 1);
    const normal = (t: string) => t.replaceAll('\r\n', '\n').trimEnd();
    for (const a of idsEnviados) {
      const correo = await correoDeCuenta(a.cuenta);
      expect(correo).not.toBe(''); // la cuenta destinataria tiene dirección
      const mensajes = await correosDelAviso(a.id);
      expect(mensajes).toHaveLength(1); // un solo correo para el aviso
      const m = mensajes[0]!;
      expect(m.To.map(t => t.Address.toLowerCase())).toEqual([correo.toLowerCase()]);
      expect(m.Subject).toBe(asuntoAviso); expect(m.From.Address).toBe(e.config.smtp.from);
      expect(normal(m.Text)).toBe(normal(plantilla.texto));
      expect(m.Text.match(new RegExp(`${e.config.urlPublica.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/avisos`, 'g'))).toHaveLength(1);
      expect(JSON.stringify(m.Headers ?? {})).toMatch(/auto-generated/i);
      const todo = `${m.Subject}\n${m.Text}`;
      expect(sentinelas.filter(s => todo.toLowerCase().includes(s.toLowerCase()))).toEqual([]); // ningún dato de negocio ni de las partes
      expect(todo).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i); expect(todo).not.toContain('@'); expect(todo).not.toMatch(/\b9\d{8}\b/);
      for (const t of tiposAvisoNegocio) expect(todo).not.toContain(t);
      expect(m.HTML ?? '').toBe('');
    }
  }, 120000);

  test('SELECCION_RECIBIDA: lleva la plantilla «requiere respuesta»; los demás tipos, la genérica', () => {
    expect(plantillaAviso(e.config.urlPublica, true).texto).toContain('requiere tu respuesta');
    for (const t of conCorreo.filter(x => x !== 'SELECCION_RECIBIDA')) expect(catalogoAvisos[t].prioridad).toBe(0);
    expect(catalogoAvisos.SELECCION_RECIBIDA.prioridad).toBe(1);
  });
});

describe('T032 · sin duplicados y sin correo para SOLICITUD_CAMBIADA y SOLICITUD_CERRADA', () => {
  test.each(sinCorreo)('%s: existe en la bandeja, su entrega es NO_APLICA y no se envía ningún correo', async (tipo) => {
    const avisos = resultado.get(tipo) ?? [];
    expect(avisos.length).toBeGreaterThan(0);
    for (const a of avisos) {
      const f = (await sql('SELECT entrega_correo AS entrega, intentos_entrega AS intentos, enviado_en FROM avisos_negocio WHERE id = $1', a.id))[0]!;
      expect(f['entrega']).toBe('NO_APLICA'); expect(f['intentos']).toBe(0); expect(f['enviado_en']).toBeNull();
      expect(await hayCorreoDelAviso(a.id)).toBe(0);
    }
  }, 120000);

  test('ningún aviso se envía dos veces: un nuevo paso del proceso no manda nada y cada aviso ENVIADO tiene exactamente un correo', async () => {
    const antes = Number((await sql("SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo = 'ENVIADO'"))[0]!['n']);
    expect(antes).toBeGreaterThanOrEqual(conCorreo.length);
    await enviarPendientes();
    expect(Number((await sql("SELECT count(*)::int AS n FROM avisos_negocio WHERE entrega_correo = 'ENVIADO'"))[0]!['n'])).toBe(antes);
    const enviados = await sql("SELECT id, intentos_entrega AS intentos FROM avisos_negocio WHERE entrega_correo = 'ENVIADO'");
    for (const a of enviados) {
      expect(a['intentos']).toBe(1);
      expect(await correosDelAviso(String(a['id']))).toHaveLength(1);
    }
  }, 300000);

  test('los avisos de selección que ya no esperan respuesta se omiten por plazo (no se manda un correo que ya no es accionable) y siguen en la bandeja', async () => {
    const omitidos = await sql("SELECT tipo, motivo_entrega AS motivo FROM avisos_negocio WHERE entrega_correo = 'OMITIDO'");
    expect(omitidos.length).toBeGreaterThan(0);
    for (const o of omitidos) { expect(o['tipo']).toBe('SELECCION_RECIBIDA'); expect(o['motivo']).toBe('PLAZO_VENCIDO'); }
  });
});
