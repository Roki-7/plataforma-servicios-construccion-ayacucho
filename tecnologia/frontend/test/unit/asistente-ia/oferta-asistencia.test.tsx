import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * D-706B · El panel de la 007 solo aparece en el despliegue que la ofrece y se retira si el servidor confirma que no la ofrece. Aplicación real con `fetch`
 * simulado y módulos reiniciados por prueba (sesión y estado de retirada nuevos). La búsqueda manual sigue disponible en todos los casos.
 */
const json = (http: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: http, headers: { 'Content-Type': 'application/json' } });
const token = 'a'.repeat(43);
const sesion = () => ({ tokenAcceso: token, tipo: 'Bearer', expiraEnSegundos: 900, renovacionVenceEn: new Date(Date.now() + 3600_000).toISOString(), autenticacionConContrasenaEn: new Date().toISOString(), csrfToken: 'c'.repeat(43) });
const perfil = { cuentaId: 'c', nombreMostrar: 'Persona ficticia', correo: 'ficticio@example.invalid', telefono: null, distrito: null, fotografiaId: null, perfiles: ['cliente'], telefonoCompartible: true, version: 1 };
const pagina = { elementos: [], total: 0, pagina: 1, tamano: 20 };

async function montar(oferta: string | undefined, interpretacion: () => Response) {
  vi.resetModules();
  if (oferta === undefined) vi.stubEnv('VITE_ASISTENCIA_007', ''); else vi.stubEnv('VITE_ASISTENCIA_007', oferta);
  history.replaceState(null, '', '/buscar');
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (_n: string, _o: unknown, trabajo: () => Promise<unknown>) => trabajo() } });
  const rutas: string[] = [];
  vi.stubGlobal('fetch', async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(entrada), 'http://localhost'); const ruta = url.pathname.replace('/api/v1', '') + url.search; const metodo = init?.method ?? 'GET';
    rutas.push(`${metodo} ${ruta}`);
    if (ruta === '/sesiones/csrf') return json(200, { csrfToken: 'c'.repeat(43) });
    if (ruta === '/sesiones/renovacion') return json(200, sesion());
    if (ruta === '/perfil') return json(200, perfil);
    if (ruta === '/categorias') return json(200, { categorias: [] });
    if (ruta.startsWith('/servicios?') || ruta.startsWith('/prestadores?')) return json(200, pagina);
    if (ruta === '/busquedas/interpretacion') return interpretacion();
    return json(404, { codigo: 'RECURSO_NO_DISPONIBLE', mensaje: 'Recurso no disponible.', detalles: [] });
  });
  const { App } = await import('../../../src/composicion/App.js');
  const vista = render(<App />);
  await screen.findByRole('heading', { name: 'Buscar servicios y prestadores' });
  return { rutas, App, vista };
}
const pedirSugerencia = async () => {
  fireEvent.change(await screen.findByLabelText('Descripción del trabajo'), { target: { value: 'Reparar una tubería' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sugerir clasificación' }));
};
const buscarManual = async (rutas: string[]) => {
  const antes = rutas.filter(r => r.startsWith('GET /servicios?')).length;
  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
  await waitFor(() => expect(rutas.filter(r => r.startsWith('GET /servicios?')).length).toBeGreaterThan(antes));
};

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); history.replaceState(null, '', '/'); });

test.each([undefined, 'false', 'TRUE'])('sin la marca exacta del despliegue 007 (%s) no hay panel ni peticiones de asistencia; la búsqueda manual funciona', async oferta => {
  const { rutas } = await montar(oferta, () => json(200, { estado: 'SIN_CLASIFICACION', mensaje: 'x' }));
  await waitFor(() => expect(rutas).toContain('GET /perfil'));
  expect(screen.queryByRole('heading', { name: 'Describa lo que necesita' })).toBeNull();
  await buscarManual(rutas);
  expect(rutas.filter(r => r.includes('/busquedas'))).toEqual([]);
});

test.each([
  ['servidor sin la 007 (400 sin detalles)', () => json(400, { codigo: 'DATOS_INVALIDOS', mensaje: 'Revise los datos enviados.', detalles: [] })],
  ['ruta ausente (404)', () => json(404, { codigo: 'RECURSO_NO_DISPONIBLE', mensaje: 'Recurso no disponible.', detalles: [] })],
  ['007 deshabilitada (503 motivo deshabilitada)', () => json(503, { codigo: 'ASISTENCIA_NO_DISPONIBLE', mensaje: 'No habilitada.', detalles: [{ motivo: 'deshabilitada' }] })],
])('con la marca desincronizada, %s retira el panel una sola vez y hasta recargar; la búsqueda manual sigue', async (_n, respuesta) => {
  const { rutas, App, vista } = await montar('true', respuesta);
  await pedirSugerencia();
  expect(await screen.findByText('La asistencia no está habilitada en este servicio. Continúe con los filtros de búsqueda.')).toHaveAttribute('role', 'status');
  expect(screen.queryByLabelText('Descripción del trabajo')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  await buscarManual(rutas);
  // Volver a montar la pantalla (navegación) con la misma aplicación cargada: el panel no reaparece y no hay nuevas peticiones de asistencia.
  vista.unmount(); render(<App />);
  await screen.findByRole('heading', { name: 'Buscar servicios y prestadores' });
  await waitFor(() => expect(rutas.filter(r => r === 'GET /perfil').length).toBeGreaterThanOrEqual(2));
  expect(screen.queryByRole('heading', { name: 'Describa lo que necesita' })).toBeNull();
  expect(rutas.filter(r => r.includes('/busquedas'))).toEqual(['POST /busquedas/interpretacion']);
});

test.each([
  ['pausa o indisponibilidad transitoria (503)', () => json(503, { codigo: 'ASISTENCIA_NO_DISPONIBLE', mensaje: 'x', detalles: [] }), 'La asistencia no está disponible en este momento. Continúe con los filtros de búsqueda.'],
  ['límite (429)', () => json(429, { codigo: 'LIMITE_ASISTENCIA_ALCANZADO', mensaje: 'x', detalles: [] }), 'Alcanzó el límite de uso de la asistencia por ahora. Continúe con los filtros de búsqueda.'],
  ['rechazo de la descripción en la 007 (400 con campo)', () => json(400, { codigo: 'DATOS_INVALIDOS', mensaje: 'x', detalles: [{ campo: 'descripcion', motivo: 'formato' }] }), 'Escriba una descripción del trabajo de hasta 500 caracteres.'],
])('una %s solo muestra el aviso y conserva el panel', async (_n, respuesta, aviso) => {
  await montar('true', respuesta);
  await pedirSugerencia();
  expect(await screen.findByRole('alert')).toHaveTextContent(aviso);
  expect(screen.getByLabelText('Descripción del trabajo')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sugerir clasificación' })).toBeEnabled();
});
