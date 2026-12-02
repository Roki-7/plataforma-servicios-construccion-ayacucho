/* global __ENV, open */
// T104 · Escenario k6 de la 003 (PR01 / EQ-01, CP-305, SC-303): el trayecto de solicitudes y cotizaciones con 1 000 prestadores, 5 000 servicios, 20 000 solicitudes publicadas ABIERTAS y
// 40 000 cotizaciones ficticias (propuesta, T104). Cada usuario virtual es un CLIENTE (mis solicitudes → cotizaciones recibidas → comparación → detalle) o un PRESTADOR (oportunidades,
// «mis solicitudes como prestador», mis cotizaciones y detalle), con una pausa de 3 a 8 s entre peticiones. Cada respuesta se comprueba contra los totales que calcula el cargador
// (`carga.ts`) a partir de los datos y no de las respuestas. Las métricas llevan la etiqueta `operacion` (sin identificadores en las etiquetas del sistema).
//
// Ejecución: la prepara `scripts/ejecutar-carga-003.ts` (base descartable `ayacucho_003_test_*`, su propia API en 127.0.0.1 y limpieza de lo que crea). Manual:
//   k6 run -e CARGA_003=true -e ORIGEN=http://127.0.0.1:3005 -e ORIGEN_APP=<origen de la app> -e MANIFIESTO=<manifiesto.json> -e PERFIL=humo|nominal|ensayo-rapido test/performance/solicitudes-cotizaciones.k6.js
//
// La CI NO ejecuta k6: la evidencia es local y así se declara.
import http from 'k6/http';
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';
import { SharedArray } from 'k6/data';

const origen = __ENV.ORIGEN || '';
if (__ENV.CARGA_003 !== 'true' || !/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(origen)) {
  throw new Error('Se requiere el entorno de carga descartable de la 003 (ejecutar-carga-003.ts) y un origen local http://127.0.0.1:<puerto>.');
}
if (!__ENV.MANIFIESTO) throw new Error('Falta MANIFIESTO (los totales esperados que calcula el cargador).');
const origenApp = __ENV.ORIGEN_APP || 'https://localhost:8447';
const api = origen + '/api/v1';
const manifiesto = new SharedArray('manifiesto-carga-003', () => [JSON.parse(open(__ENV.MANIFIESTO))])[0];

const perfil = __ENV.PERFIL || 'humo';
const perfiles = {
  humo: { executor: 'constant-vus', vus: Number(__ENV.VUS || 6), duration: __ENV.DURACION || '90s' },
  nominal: { executor: 'constant-vus', vus: Number(__ENV.VUS || 50), duration: __ENV.DURACION || '15m' },
  // Solo comprueba la corrección de todas las rutas en segundos: pausas de 0,2 a 0,6 s. NO es representativo de carga.
  'ensayo-rapido': { executor: 'per-vu-iterations', vus: Number(__ENV.VUS || 4), iterations: Number(__ENV.ITERACIONES || 4), maxDuration: '5m' },
};
if (!perfiles[perfil]) throw new Error('PERFIL no válido: humo, nominal o ensayo-rapido.');
const pausaRapida = perfil === 'ensayo-rapido';
const operaciones = ['mis_solicitudes', 'cotizaciones_recibidas', 'comparacion', 'detalle_cliente', 'oportunidades', 'oportunidades_pagina', 'mis_solicitudes_prestador', 'mis_cotizaciones', 'detalle_prestador'];

const correccion = new Rate('correccion');
const erroresTecnicos = new Rate('errores_tecnicos');
const thresholds = { errores_tecnicos: ['rate<0.01'], correccion: ['rate==1'] };
for (const o of operaciones) { thresholds[`http_req_duration{operacion:${o}}`] = ['p(95)<2000']; thresholds[`correccion{operacion:${o}}`] = ['rate==1']; }

export const options = {
  scenarios: { trayecto: { ...perfiles[perfil], exec: 'trayecto', tags: { escenario: perfil } } },
  thresholds,
  systemTags: ['status', 'method', 'name', 'scenario', 'check', 'error', 'error_code', 'expected_response'],
  summaryTrendStats: ['count', 'avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const cabecerasJson = { Origin: origenApp, 'Content-Type': 'application/json' };
function iniciarSesion(correo) {
  const r = http.post(`${api}/sesiones`, JSON.stringify({ correo, contrasena: manifiesto.contrasena }), { headers: cabecerasJson, tags: { operacion: 'inicio_de_sesion', name: 'POST /sesiones' }, responseType: 'text' });
  if (r.status !== 200) throw new Error(`No se pudo iniciar la sesión ficticia (${r.status}).`);
  return JSON.parse(r.body).tokenAcceso;
}

/** Sesiones de los usuarios virtuales. El token vence a los 15 minutos: se renueva a los 10. */
export function setup() {
  const tomar = (correos) => correos.map((correo) => ({ correo, token: iniciarSesion(correo) }));
  return { clientes: tomar(manifiesto.cuentasClientes), prestadores: tomar(manifiesto.cuentasPrestadores), iniciadoEn: Date.now() };
}

const estado = { sesion: null }; // por usuario virtual
function token(datos, esCliente, idx) {
  const lista = esCliente ? datos.clientes : datos.prestadores;
  if (!estado.sesion) estado.sesion = { token: lista[idx].token, en: datos.iniciadoEn };
  if (Date.now() - estado.sesion.en > 600000) estado.sesion = { token: iniciarSesion(lista[idx].correo), en: Date.now() };
  return estado.sesion.token;
}
const pausa = () => sleep(pausaRapida ? 0.2 + Math.random() * 0.4 : 3 + Math.random() * 5);

function leer(ruta, operacion, jwt) {
  const r = http.get(`${api}${ruta}`, { headers: { Authorization: `Bearer ${jwt}` }, tags: { operacion, name: ruta.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '{id}').replace(/\?.*/, '') }, responseType: 'text' });
  erroresTecnicos.add(r.status === 0 || r.status >= 500, { operacion });
  return r;
}
function verificar(operacion, r, condiciones) {
  let cuerpo = null;
  try { cuerpo = JSON.parse(r.body); } catch { cuerpo = null; }
  const ok = check(r, { [`${operacion}: 200`]: (x) => x.status === 200, [`${operacion}: contrato`]: () => cuerpo !== null && condiciones(cuerpo), [`${operacion}: sin datos privados`]: (x) => !/correo|contrasena|cuentaId|clienteCuentaId/.test(x.body) }, { operacion });
  correccion.add(ok, { operacion });
  return ok ? cuerpo : null;
}

export function trayecto(datos) {
  const i = exec.vu.idInTest - 1;
  const esCliente = i % 2 === 0; const idx = Math.floor(i / 2) % manifiesto.cuentasClientes.length;
  const jwt = token(datos, esCliente, idx);
  if (esCliente) trayectoCliente(jwt); else trayectoPrestador(jwt);
}

function trayectoCliente(jwt) {
  const t = manifiesto.tamanoPagina;
  const lista = verificar('mis_solicitudes', leer(`/solicitudes?pagina=1&tamano=${t}`, 'mis_solicitudes', jwt),
    (c) => c.total === manifiesto.solicitudesPorCliente && c.elementos.length === t && c.elementos.every((e) => e.estado === 'ABIERTA'));
  pausa();
  if (!lista) return;
  const id = lista.elementos[Math.floor(Math.random() * lista.elementos.length)].solicitudId;
  const recibidas = verificar('cotizaciones_recibidas', leer(`/solicitudes/${id}/cotizaciones?tamano=${t}`, 'cotizaciones_recibidas', jwt),
    (c) => c.total === manifiesto.cotizacionesPorSolicitud && c.elementos.length === manifiesto.cotizacionesPorSolicitud);
  pausa();
  if (recibidas) {
    const ids = recibidas.elementos.map((e) => e.cotizacionId).join(',');
    verificar('comparacion', leer(`/solicitudes/${id}/cotizaciones?ids=${ids}`, 'comparacion', jwt),
      (c) => c.elementos.length === manifiesto.cotizacionesPorSolicitud && !/mejor|ranking|puntaje/i.test(JSON.stringify(c)));
    pausa();
  }
  verificar('detalle_cliente', leer(`/solicitudes/${id}`, 'detalle_cliente', jwt), (c) => c.solicitudId === id && c.estado === 'ABIERTA');
  pausa();
}

function trayectoPrestador(jwt) {
  const t = manifiesto.tamanoPagina;
  const pagina1 = verificar('oportunidades', leer(`/solicitudes/oportunidades?pagina=1&tamano=${t}`, 'oportunidades', jwt),
    (c) => Number.isInteger(c.total) && c.total >= 0 && c.elementos.length <= t && c.elementos.length === Math.min(t, c.total));
  pausa();
  if (pagina1 && pagina1.total > t) {
    verificar('oportunidades_pagina', leer(`/solicitudes/oportunidades?pagina=2&tamano=${t}`, 'oportunidades_pagina', jwt),
      (c) => c.total === pagina1.total && c.elementos.length === Math.min(t, c.total - t) && c.elementos.every((e) => !pagina1.elementos.some((p) => p.solicitudId === e.solicitudId)));
    pausa();
  }
  verificar('mis_solicitudes_prestador', leer(`/solicitudes?rol=prestador&pagina=1&tamano=${t}`, 'mis_solicitudes_prestador', jwt),
    (c) => c.total >= 1 && c.elementos.length === Math.min(t, c.total));
  pausa();
  verificar('mis_cotizaciones', leer(`/cotizaciones?pagina=1&tamano=${t}`, 'mis_cotizaciones', jwt), (c) => c.total >= 1 && c.elementos.length === Math.min(t, c.total));
  pausa();
  if (pagina1 && pagina1.elementos.length > 0) {
    const id = pagina1.elementos[Math.floor(Math.random() * pagina1.elementos.length)].solicitudId;
    verificar('detalle_prestador', leer(`/solicitudes/${id}`, 'detalle_prestador', jwt), (c) => c.solicitudId === id);
    pausa();
  }
}
