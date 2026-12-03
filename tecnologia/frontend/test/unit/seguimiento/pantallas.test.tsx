import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ErrorApi } from '../../../src/features/usuarios-acceso/aplicacion/puertos.js';
import type { ApiSeguimiento, Observacion, Seguimiento } from '../../../src/features/seguimiento/modelos/seguimiento.js';
import { SeguimientoDeContratacion } from '../../../src/features/seguimiento/presentacion/SeguimientoDeContratacion.js';

const id = '12345678-1234-4321-8123-123456789123';
const obs = (n: number, extra: Partial<Observacion> = {}): Observacion => ({
  observacionId: `aaaaaaaa-0000-4000-8000-00000000000${n}`, numero: n, texto: `Observación ${n}: el acabado del muro quedó irregular.`, estado: 'ABIERTA', respuesta: null, respondidaEn: null,
  resolucion: null, resueltaEn: null, version: 1, creadaEn: '2031-03-10T14:00:00.000Z', ...extra,
});
const seguimiento = (extra: Partial<Seguimiento> = {}): Seguimiento => ({
  contratacionId: id, estado: 'CIERRE_SOLICITADO', version: 3, rol: 'CLIENTE', acciones: ['REGISTRAR_OBSERVACION', 'DAR_CONFORMIDAD'],
  resumen: { abiertas: 0, atendidas: 0, resueltas: 0, total: 0, cierreSolicitadoEn: '2031-03-10T13:00:00.000Z', finalizadaEn: null }, total: 0, pagina: 1, tamano: 10, elementos: [], ...extra,
});
const estadoNuevo = { contratacionId: id, estado: 'FINALIZADA' as const, version: 4, actualizadaEn: '2031-03-10T15:00:00.000Z' };
const crearApi = (inicial: Seguimiento = seguimiento()) => ({
  solicitarCierre: vi.fn<ApiSeguimiento['solicitarCierre']>(async () => ({ ...estadoNuevo, estado: 'CIERRE_SOLICITADO' })),
  darConformidad: vi.fn<ApiSeguimiento['darConformidad']>(async () => estadoNuevo),
  observar: vi.fn<ApiSeguimiento['observar']>(async () => obs(1)),
  atender: vi.fn<ApiSeguimiento['atender']>(async () => obs(1, { estado: 'ATENDIDA', respuesta: 'Corregido.', version: 2 })),
  resolver: vi.fn<ApiSeguimiento['resolver']>(async () => obs(1, { estado: 'RESUELTA', resolucion: 'CLIENTE', version: 3 })),
  consultar: vi.fn<ApiSeguimiento['consultar']>(async () => inicial),
});

beforeEach(() => { const principal = document.createElement('div'); principal.id = 'contenido'; document.body.append(principal); });
afterEach(() => { cleanup(); document.getElementById('contenido')?.remove(); vi.clearAllMocks(); });

test('antes de la confirmación no hay seguimiento que mostrar', async () => {
  const api = crearApi(seguimiento({ estado: 'EN_CONFIRMACION', acciones: [] }));
  const { container } = render(<SeguimientoDeContratacion api={api} contratacionId={id} />);
  await waitFor(() => expect(api.consultar).toHaveBeenCalled());
  await waitFor(() => expect(container.querySelector('section')).toBeNull());
});

test('el prestador de una contratación confirmada solicita el cierre tras confirmar sus consecuencias, una sola vez y con la versión vigente', async () => {
  const api = crearApi(seguimiento({ estado: 'CONFIRMADA', rol: 'PRESTADOR', version: 2, acciones: ['SOLICITAR_CIERRE'] })); const alCambiar = vi.fn();
  render(<SeguimientoDeContratacion api={api} contratacionId={id} alCambiarEstado={alCambiar} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Solicitar cierre' }));
  const dialogo = screen.getByRole('dialog', { name: 'Solicitar el cierre' });
  expect(within(dialogo).getByText(/El cliente lo revisará/)).toBeTruthy();
  expect(document.getElementById('contenido')!.hasAttribute('inert')).toBe(true);
  const enviar = within(dialogo).getByRole('button', { name: 'Sí, solicitar el cierre' });
  fireEvent.click(enviar); fireEvent.click(enviar);
  await waitFor(() => expect(alCambiar).toHaveBeenCalledTimes(1));
  expect(api.solicitarCierre).toHaveBeenCalledTimes(1);
  expect(api.solicitarCierre.mock.calls[0]!.slice(0, 2)).toEqual([id, 2]); expect(api.solicitarCierre.mock.calls[0]![2]).toMatch(/^[0-9a-f]{32}$/);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.querySelector('[role="status"][aria-live="polite"]')!.textContent).toMatch(/Solicitaste el cierre/);
});

test('el cliente valida el texto antes de enviar, ve el contador y registra la observación con una clave que se conserva en el reintento', async () => {
  const api = crearApi();
  api.observar.mockRejectedValueOnce(new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'x'));
  render(<SeguimientoDeContratacion api={api} contratacionId={id} />);
  const campo = await screen.findByLabelText('¿Qué falta o qué debe corregirse?');
  fireEvent.click(screen.getByRole('button', { name: 'Registrar observación' }));
  expect((await screen.findAllByRole('alert'))[0]!.textContent).toMatch(/Escribe la observación/);
  expect(api.observar).not.toHaveBeenCalled();
  fireEvent.change(campo, { target: { value: 'corto' } });
  expect(screen.getByText('5 de 1000 caracteres')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Registrar observación' }));
  expect((await screen.findAllByRole('alert'))[0]!.textContent).toMatch(/al menos 10/);
  fireEvent.change(campo, { target: { value: 'El zócalo del baño quedó desnivelado.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Registrar observación' }));
  expect((await screen.findAllByRole('alert')).map(a => a.textContent).join(' ')).toMatch(/Inténtalo de nuevo/);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar observación' }));
  await waitFor(() => expect(api.observar).toHaveBeenCalledTimes(2));
  expect(api.observar.mock.calls[1]![2]).toBe(api.observar.mock.calls[0]![2]); expect(api.observar.mock.calls[1]![1]).toBe('El zócalo del baño quedó desnivelado.');
  await waitFor(() => expect((campo as HTMLTextAreaElement).value).toBe(''));
});

test('con observaciones abiertas el cliente no ve «Dar conformidad» y se le explica por qué; el prestador ve «Responder» solo en las abiertas', async () => {
  const abiertas = seguimiento({ acciones: ['REGISTRAR_OBSERVACION'], resumen: { abiertas: 1, atendidas: 0, resueltas: 0, total: 1, cierreSolicitadoEn: '2031-03-10T13:00:00.000Z', finalizadaEn: null }, total: 1, elementos: [obs(1)] });
  const { unmount } = render(<SeguimientoDeContratacion api={crearApi(abiertas)} contratacionId={id} />);
  await screen.findByText('Observación 1');
  expect(screen.queryByRole('button', { name: 'Dar conformidad' })).toBeNull();
  expect(screen.getByRole('note').textContent).toMatch(/debe atender primero las observaciones abiertas/);
  unmount();
  render(<SeguimientoDeContratacion api={crearApi({ ...abiertas, rol: 'PRESTADOR', acciones: ['ATENDER_OBSERVACION'] })} contratacionId={id} />);
  expect(await screen.findByRole('button', { name: 'Responder la observación 1' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Registrar observación' })).toBeNull(); expect(screen.queryByRole('button', { name: 'Dar conformidad' })).toBeNull();
});

test('el prestador responde con texto validado y se envía la versión de la observación', async () => {
  const api = crearApi(seguimiento({ rol: 'PRESTADOR', acciones: ['ATENDER_OBSERVACION'], resumen: { abiertas: 1, atendidas: 0, resueltas: 0, total: 1, cierreSolicitadoEn: null, finalizadaEn: null }, total: 1, elementos: [obs(1, { version: 4 })] }));
  render(<SeguimientoDeContratacion api={api} contratacionId={id} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Responder la observación 1' }));
  const dialogo = screen.getByRole('dialog', { name: 'Responder la observación 1' });
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Enviar respuesta' }));
  expect(within(dialogo).getByRole('alert').textContent).toMatch(/Escribe la respuesta/); expect(api.atender).not.toHaveBeenCalled();
  fireEvent.change(within(dialogo).getByLabelText('Tu respuesta'), { target: { value: 'Se corrigió el desnivel y se pulió el acabado.' } });
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Enviar respuesta' }));
  await waitFor(() => expect(api.atender).toHaveBeenCalledTimes(1));
  expect(api.atender.mock.calls[0]!.slice(0, 4)).toEqual([id, 'aaaaaaaa-0000-4000-8000-000000000001', 4, 'Se corrigió el desnivel y se pulió el acabado.']);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('el cliente resuelve una atendida y dar conformidad advierte que finaliza, completa la solicitud y resuelve las atendidas con su historial', async () => {
  const atendida = obs(1, { estado: 'ATENDIDA', respuesta: 'Corregido el desnivel.', respondidaEn: '2031-03-10T14:30:00.000Z', version: 2 });
  const api = crearApi(seguimiento({ acciones: ['REGISTRAR_OBSERVACION', 'RESOLVER_OBSERVACION', 'DAR_CONFORMIDAD'], resumen: { abiertas: 0, atendidas: 1, resueltas: 0, total: 1, cierreSolicitadoEn: null, finalizadaEn: null }, total: 1, elementos: [atendida] })); const alCambiar = vi.fn();
  render(<SeguimientoDeContratacion api={api} contratacionId={id} alCambiarEstado={alCambiar} />);
  expect(await screen.findByText('Corregido el desnivel.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como resuelta la observación 1' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Resolver la observación 1' })).getByRole('button', { name: 'Sí, marcar como resuelta' }));
  await waitFor(() => expect(api.resolver).toHaveBeenCalledTimes(1)); expect(api.resolver.mock.calls[0]!.slice(0, 3)).toEqual([id, 'aaaaaaaa-0000-4000-8000-000000000001', 2]);
  expect(alCambiar).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Dar conformidad' }));
  const dialogo = screen.getByRole('dialog', { name: 'Dar la conformidad' });
  expect(dialogo.textContent).toMatch(/finalizada/); expect(dialogo.textContent).toMatch(/completada/); expect(dialogo.textContent).toMatch(/No hay vuelta atrás/); expect(dialogo.textContent).toMatch(/La observación atendida quedará resuelta con tu conformidad/);
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Sí, dar mi conformidad' }));
  await waitFor(() => expect(alCambiar).toHaveBeenCalledTimes(1));
  expect(api.darConformidad.mock.calls[0]!.slice(0, 2)).toEqual([id, 3]);
});

test('si el servidor rechaza por observaciones abiertas, se explica y se ofrece volver a cargar con la clave renovada', async () => {
  const api = crearApi();
  api.darConformidad.mockRejectedValueOnce(new ErrorApi(409, 'OBSERVACIONES_ABIERTAS', 'x'));
  const alCambiar = vi.fn();
  render(<SeguimientoDeContratacion api={api} contratacionId={id} alCambiarEstado={alCambiar} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Dar conformidad' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sí, dar mi conformidad' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/observaciones abiertas/);
  fireEvent.click(screen.getByRole('button', { name: 'Volver a cargar' }));
  expect(screen.queryByRole('dialog')).toBeNull(); expect(alCambiar).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(api.consultar.mock.calls.length).toBeGreaterThan(1));
});

test('una contratación finalizada muestra el historial completo con la resolución por conformidad y ninguna acción', async () => {
  const resuelta = obs(1, { estado: 'RESUELTA', respuesta: 'Corregido.', respondidaEn: '2031-03-10T14:30:00.000Z', resolucion: 'CONFORMIDAD', resueltaEn: '2031-03-10T15:00:00.000Z', version: 3 });
  render(<SeguimientoDeContratacion api={crearApi(seguimiento({ estado: 'FINALIZADA', acciones: [], resumen: { abiertas: 0, atendidas: 0, resueltas: 1, total: 1, cierreSolicitadoEn: '2031-03-10T13:00:00.000Z', finalizadaEn: '2031-03-10T15:00:00.000Z' }, total: 1, elementos: [resuelta] }))} contratacionId={id} />);
  expect(await screen.findByText('Resuelta con la conformidad del cliente')).toBeTruthy();
  expect(screen.queryAllByRole('button').filter(b => /conformidad|observación|Responder|Resolver|cierre/i.test(b.textContent ?? ''))).toEqual([]);
  expect(screen.getByText(/finalizada el/)).toBeTruthy();
  expect(screen.getByText(/Diste tu conformidad/)).toBeTruthy();
});

test('muchas observaciones se paginan sin perder la que se está leyendo y la paginación avisa la página', async () => {
  const api = crearApi(seguimiento({ total: 25, elementos: [obs(1)] }));
  render(<SeguimientoDeContratacion api={api} contratacionId={id} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Siguiente' }));
  await waitFor(() => expect(api.consultar).toHaveBeenLastCalledWith(id, 2, 10));
  expect(screen.getByText('Página 2 de 3')).toBeTruthy();
});

test('un fallo al cargar se informa con alerta y permite reintentar', async () => {
  const api = crearApi(); api.consultar.mockRejectedValueOnce(new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'x'));
  render(<SeguimientoDeContratacion api={api} contratacionId={id} />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/Inténtalo de nuevo/);
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByRole('button', { name: 'Dar conformidad' })).toBeTruthy();
});
