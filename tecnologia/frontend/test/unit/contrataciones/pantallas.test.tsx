import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ErrorApi } from '../../../src/features/usuarios-acceso/aplicacion/puertos.js';
import type { ApiContrataciones, Contratacion, ContratacionDetalle, Transicion } from '../../../src/features/contrataciones/modelos/contratacion.js';
import { DetalleContratacion } from '../../../src/features/contrataciones/presentacion/DetalleContratacion.js';
import { Dialogo } from '../../../src/features/contrataciones/presentacion/Dialogo.js';
import { ElegirCotizacion } from '../../../src/features/contrataciones/presentacion/ElegirCotizacion.js';
import { MisContrataciones } from '../../../src/features/contrataciones/presentacion/MisContrataciones.js';
import type { Cotizacion, VersionDeCotizacion } from '../../../src/features/solicitudes-cotizaciones/modelos/cotizaciones.js';

const id = '12345678-1234-4321-8123-123456789123';
const ahora = () => new Date('2031-03-10T15:00:00.000Z');
const version = (extra: Partial<VersionDeCotizacion> = {}): VersionDeCotizacion => ({
  numero: 1, versionTrabajoSolicitud: 2, tipo: 'DEFINITIVA', alcance: 'Levantar el muro con acabado pulido', precioCentimos: 120000, plazoDias: 5, condicionesPago: '50 % al inicio',
  formaCalculo: 'S/ 85 por m2', vigenteHasta: '2031-12-31T00:00:00.000Z', creadaEn: '2031-03-01T18:00:00Z', reemplazada: false, ...extra,
});
const cotizacion = (extra: Partial<Cotizacion> = {}): Cotizacion => ({
  cotizacionId: id, solicitudId: id, prestadorId: 'p1', estado: 'ACTIVA' as never, vencida: false, requiereRevision: false, solicitudCerrada: false, seleccionPendiente: false,
  motivosNoAceptable: [], version: 7, versionVigente: version(), creadaEn: '2031-03-01T18:00:00Z', ...extra,
});
const contratacion = (extra: Partial<Contratacion> = {}): Contratacion => ({
  contratacionId: id, solicitudId: id, cotizacionId: id, estado: 'EN_CONFIRMACION', rol: 'PRESTADOR', prestadorId: 'p1', precioCentimos: 120000,
  fechaLimite: '2031-03-11T15:00:00.000Z', version: 1, acciones: ['CONFIRMAR', 'RECHAZAR'], creadaEn: '2031-03-10T14:00:00.000Z', actualizadaEn: '2031-03-10T14:00:00.000Z', ...extra,
});
const detalle = (extra: Partial<ContratacionDetalle> = {}): ContratacionDetalle => ({
  ...contratacion(), terminos: { cotizacionId: id, versionCotizacion: 7, versionTrabajoSolicitud: 2, alcance: 'Levantar el muro', precioCentimos: 120000, moneda: 'PEN', plazoDias: 5, condicionesPago: '50 % al inicio', vigenteHasta: '2031-12-31T00:00:00.000Z', aceptadosEn: '2031-03-10T14:00:00.000Z' }, ...extra,
});
const transicion: Transicion = { desde: null, hacia: 'EN_CONFIRMACION', causa: null, actor: 'CLIENTE', creadaEn: '2031-03-10T14:00:00.000Z' };
const crearApi = () => ({
  elegir: vi.fn<ApiContrataciones['elegir']>(async () => contratacion({ rol: 'CLIENTE', acciones: ['RETIRAR'] })),
  confirmar: vi.fn<ApiContrataciones['confirmar']>(async () => contratacion({ estado: 'CONFIRMADA', acciones: [], version: 2 })),
  rechazar: vi.fn<ApiContrataciones['rechazar']>(async () => contratacion({ estado: 'RECHAZADA', acciones: [], version: 2 })),
  retirar: vi.fn<ApiContrataciones['retirar']>(async () => contratacion({ estado: 'CANCELADA', causa: 'SELECCION_RETIRADA', acciones: [], version: 2 })),
  listar: vi.fn<ApiContrataciones['listar']>(async () => ({ elementos: [contratacion()], total: 1, pagina: 1, tamano: 20 })),
  obtener: vi.fn<ApiContrataciones['obtener']>(async () => detalle()),
  historial: vi.fn<ApiContrataciones['historial']>(async () => ({ elementos: [transicion], total: 1, pagina: 1, tamano: 20 })),
});
const navegar = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());

beforeEach(() => { const principal = document.createElement('div'); principal.id = 'contenido'; document.body.append(principal); });
afterEach(() => { cleanup(); document.getElementById('contenido')?.remove(); vi.clearAllMocks(); });

test('elegir muestra el resumen y el plazo, envía una sola vez con la versión revisada y lleva al detalle', async () => {
  const api = crearApi(); const alElegir = vi.fn();
  render(<ElegirCotizacion api={api} cotizacion={cotizacion()} prestador="Constructora Quispe" alElegir={alElegir} ahora={ahora} />);
  fireEvent.click(screen.getByRole('button', { name: 'Elegir la cotización de Constructora Quispe' }));
  const dialogo = screen.getByRole('dialog', { name: 'Elegir la cotización de Constructora Quispe' });
  expect(within(dialogo).getByText(/Levantar el muro con acabado pulido/)).toBeTruthy();
  expect(within(dialogo).getByText(/24 horas/)).toBeTruthy();
  expect(document.getElementById('contenido')!.hasAttribute('inert')).toBe(true);
  const enviar = within(dialogo).getByRole('button', { name: 'Elegir y pedir confirmación' });
  fireEvent.click(enviar); fireEvent.click(enviar);
  await waitFor(() => expect(alElegir).toHaveBeenCalledTimes(1));
  expect(api.elegir).toHaveBeenCalledTimes(1);
  expect(api.elegir.mock.calls[0]!.slice(0, 2)).toEqual([id, 7]);
  expect(api.elegir.mock.calls[0]![2]).toMatch(/^[0-9a-f]{32}$/);
});

test('un corte de red conserva la clave de idempotencia y el reintento la reutiliza; un rechazo del servidor la renueva', async () => {
  const api = crearApi();
  api.elegir.mockRejectedValueOnce(new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'x'));
  render(<ElegirCotizacion api={api} cotizacion={cotizacion()} prestador="Ana" alElegir={vi.fn()} ahora={ahora} />);
  fireEvent.click(screen.getByRole('button', { name: /Elegir la cotización de Ana/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Elegir y pedir confirmación' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Inténtalo de nuevo/);
  fireEvent.click(screen.getByRole('button', { name: 'Elegir y pedir confirmación' }));
  await waitFor(() => expect(api.elegir).toHaveBeenCalledTimes(2));
  expect(api.elegir.mock.calls[1]![2]).toBe(api.elegir.mock.calls[0]![2]);
});

test('si el servidor dice que lo visto cambió, se explica y se ofrece volver a cargar', async () => {
  const api = crearApi(); const alRecargar = vi.fn();
  api.elegir.mockRejectedValueOnce(new ErrorApi(409, 'VERSION_DESACTUALIZADA', 'x'));
  render(<ElegirCotizacion api={api} cotizacion={cotizacion()} prestador="Ana" alElegir={vi.fn()} alRecargar={alRecargar} ahora={ahora} />);
  fireEvent.click(screen.getByRole('button', { name: /Elegir la cotización de Ana/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Elegir y pedir confirmación' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/cambió/);
  fireEvent.click(screen.getByRole('button', { name: 'Volver a cargar' }));
  expect(alRecargar).toHaveBeenCalledTimes(1); expect(screen.queryByRole('dialog')).toBeNull();
});

test('una cotización que no se puede elegir explica por qué en lugar de ofrecer un botón', () => {
  const api = crearApi();
  render(<ElegirCotizacion api={api} cotizacion={cotizacion({ seleccionPendiente: true, versionVigente: version({ tipo: 'ESTIMADA' }) })} prestador="Ana" alElegir={vi.fn()} ahora={ahora} />);
  expect(screen.queryByRole('button', { name: /Elegir/ })).toBeNull();
  const lista = screen.getByRole('list', { name: /Por qué no se puede elegir/ });
  expect(within(lista).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Es una cotización estimada: solo se puede elegir una definitiva.', 'Ya hay una selección pendiente sobre esta cotización.']);
});

test('una cotización con la vigencia pasada tampoco se ofrece', () => {
  render(<ElegirCotizacion api={crearApi()} cotizacion={cotizacion({ versionVigente: version({ vigenteHasta: '2031-03-10T14:00:00.000Z' }) })} prestador="Ana" alElegir={vi.fn()} ahora={ahora} />);
  expect(screen.getByTestId('no-elegible').textContent).toMatch(/vigencia terminó/);
});

test('cuando la vigencia es menor a 24 horas el plazo mostrado es la vigencia', () => {
  render(<ElegirCotizacion api={crearApi()} cotizacion={cotizacion({ versionVigente: version({ vigenteHasta: '2031-03-10T18:00:00.000Z' }) })} prestador="Ana" alElegir={vi.fn()} ahora={ahora} />);
  fireEvent.click(screen.getByRole('button', { name: /Elegir la cotización de Ana/ }));
  expect(screen.getByRole('note').textContent).toMatch(/la cotización vale hasta entonces/);
});

test('el diálogo atrapa el foco, se cierra con Escape y devuelve el foco a quien lo abrió', () => {
  const alCerrar = vi.fn();
  const { rerender } = render(<button type="button">abrir</button>);
  const abrir = screen.getByRole('button', { name: 'abrir' }); abrir.focus();
  rerender(<><button type="button">abrir</button><Dialogo titulo="Aviso" alCerrar={alCerrar}><button type="button">Uno</button><button type="button">Dos</button></Dialogo></>);
  const dialogo = screen.getByRole('dialog', { name: 'Aviso' });
  expect(document.activeElement).toBe(within(dialogo).getByRole('heading', { name: 'Aviso' }));
  const dos = within(dialogo).getByRole('button', { name: 'Dos' }); dos.focus();
  fireEvent.keyDown(dos, { key: 'Tab' }); expect(document.activeElement).toBe(within(dialogo).getByRole('button', { name: 'Uno' }));
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true }); expect(document.activeElement).toBe(dos);
  fireEvent.keyDown(dialogo, { key: 'Escape' }); expect(alCerrar).toHaveBeenCalledTimes(1);
  rerender(<button type="button">abrir</button>);
  expect(document.getElementById('contenido')!.hasAttribute('inert')).toBe(false);
});

test('mientras hay una operación en curso el diálogo no se cierra ni con Escape ni con el fondo', () => {
  const alCerrar = vi.fn();
  render(<Dialogo titulo="Aviso" alCerrar={alCerrar} ocupado><button type="button">Uno</button></Dialogo>);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  fireEvent.mouseDown(document.querySelector('.dlg-fondo')!);
  expect(alCerrar).not.toHaveBeenCalled();
});

test('Mis contrataciones lista, filtra por papel y estado y muestra el plazo al prestador', async () => {
  const api = crearApi();
  render(<MisContrataciones api={api} alNavegar={navegar} ahora={ahora} />);
  const tarjeta = await screen.findByRole('article');
  expect(within(tarjeta).getByText('Tu cotización fue elegida')).toBeTruthy();
  expect(within(tarjeta).getByText(/Responde antes del/)).toBeTruthy();
  expect(within(tarjeta).getByText('Esperando confirmación')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Papel'), { target: { value: 'CLIENTE' } });
  fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'CONFIRMADA' } });
  await waitFor(() => expect(api.listar).toHaveBeenLastCalledWith({ rol: 'CLIENTE', estado: 'CONFIRMADA', pagina: 1 }));
});

test('Mis contrataciones explica cuando no hay nada y cuando el filtro no encuentra', async () => {
  const api = crearApi(); api.listar.mockResolvedValue({ elementos: [], total: 0, pagina: 1, tamano: 20 });
  render(<MisContrataciones api={api} alNavegar={navegar} ahora={ahora} />);
  expect(await screen.findByRole('heading', { name: 'Aún no tienes contrataciones' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'VENCIDA' } });
  expect(await screen.findByRole('heading', { name: 'No hay contrataciones con ese filtro' })).toBeTruthy();
});

test('un error de carga se anuncia y se puede reintentar', async () => {
  const api = crearApi(); api.listar.mockRejectedValueOnce(new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'x'));
  render(<MisContrataciones api={api} alNavegar={navegar} ahora={ahora} />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/Inténtalo de nuevo/);
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByRole('article')).toBeTruthy();
});

test('confirmar desde la lista pide una confirmación con consecuencias, envía una vez con la versión y anuncia el resultado', async () => {
  const api = crearApi();
  render(<MisContrataciones api={api} alNavegar={navegar} ahora={ahora} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar' }));
  const dialogo = screen.getByRole('dialog', { name: 'Confirmar la contratación' });
  expect(within(dialogo).getByText(/las demás cotizaciones, no seleccionadas/)).toBeTruthy();
  const boton = within(dialogo).getByRole('button', { name: 'Sí, confirmar' });
  fireEvent.click(boton); fireEvent.click(boton);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.confirmar).toHaveBeenCalledTimes(1);
  expect(api.confirmar.mock.calls[0]!.slice(0, 2)).toEqual([id, 1]);
  expect(screen.getAllByText('Confirmaste la contratación.').length).toBeGreaterThan(0);
  expect(within(screen.getByRole('article')).getByText('Confirmada')).toBeTruthy();
});

test('rechazar y retirar usan su propio texto de consecuencias y su método', async () => {
  const api = crearApi();
  const { unmount } = render(<MisContrataciones api={api} alNavegar={navegar} ahora={ahora} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Rechazar' }));
  expect(screen.getByRole('dialog', { name: 'Rechazar la selección' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Sí, rechazar' }));
  await waitFor(() => expect(api.rechazar).toHaveBeenCalledTimes(1));
  unmount();
  api.listar.mockResolvedValue({ elementos: [contratacion({ rol: 'CLIENTE', acciones: ['RETIRAR'] })], total: 1, pagina: 1, tamano: 20 });
  render(<MisContrataciones api={api} alNavegar={navegar} ahora={ahora} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retirar selección' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sí, retirar la selección' }));
  await waitFor(() => expect(api.retirar).toHaveBeenCalledTimes(1));
});

test('si la selección ya se resolvió, el diálogo lo explica y ofrece volver a cargar', async () => {
  const api = crearApi(); api.confirmar.mockRejectedValueOnce(new ErrorApi(409, 'SELECCION_VENCIDA', 'x'));
  render(<MisContrataciones api={api} alNavegar={navegar} ahora={ahora} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sí, confirmar' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/plazo para responder terminó/);
  expect(screen.getByRole('button', { name: 'Volver a cargar' })).toBeTruthy();
});

test('sin acciones permitidas no aparece ningún botón de acción', async () => {
  const api = crearApi(); api.listar.mockResolvedValue({ elementos: [contratacion({ estado: 'CONFIRMADA', acciones: [] })], total: 1, pagina: 1, tamano: 20 });
  render(<MisContrataciones api={api} alNavegar={navegar} ahora={ahora} />);
  await screen.findByRole('article');
  expect(screen.queryByRole('group', { name: 'Acciones de la contratación' })).toBeNull();
});

test('el detalle muestra qué pasa, los términos aceptados, el historial y nunca datos de contacto', async () => {
  const api = crearApi();
  const { container } = render(<DetalleContratacion api={api} contratacionId={id} alNavegar={navegar} ahora={ahora} />);
  expect(await screen.findByRole('heading', { name: 'Tu cotización fue elegida' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Términos aceptados' })).toBeTruthy();
  expect(await screen.findByRole('list', { name: 'Historial de la contratación' })).toBeTruthy();
  expect(container.textContent).toMatch(/Levantar el muro/);
  expect(container.textContent).not.toMatch(/@|\+51|tel[eé]fono|correo/i);
  expect(screen.getByRole('link', { name: 'Ver mi cotización' }).getAttribute('href')).toBe(`/prestador/cotizaciones/${id}`);
});

test('el detalle del cliente confirmada no ofrece acciones y avisa que pagos y seguimiento llegan después', async () => {
  const api = crearApi(); api.obtener.mockResolvedValue(detalle({ rol: 'CLIENTE', estado: 'CONFIRMADA', acciones: [], prestadorNombrePublico: 'Constructora Quispe' }));
  render(<DetalleContratacion api={api} contratacionId={id} alNavegar={navegar} ahora={ahora} />);
  expect(await screen.findByRole('heading', { name: 'Contratación con Constructora Quispe' })).toBeTruthy();
  expect(screen.getByText(/próximas funciones/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Confirmar|Rechazar|Retirar/ })).toBeNull();
  expect(screen.getByRole('link', { name: 'Ver la cotización' }).getAttribute('href')).toBe(`/solicitudes/${id}/cotizaciones/${id}`);
});

test('el detalle no disponible no revela la causa y se puede reintentar', async () => {
  const api = crearApi(); api.obtener.mockRejectedValueOnce(new ErrorApi(404, 'RECURSO_NO_DISPONIBLE', 'x'));
  render(<DetalleContratacion api={api} contratacionId={id} alNavegar={navegar} ahora={ahora} />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/no está disponible/);
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByRole('heading', { name: 'Tu cotización fue elegida' })).toBeTruthy();
});

test('el plazo se actualiza solo: pasado el límite la pantalla pasa a «El plazo terminó»', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    let reloj = ahora();
    render(<MisContrataciones api={crearApi()} alNavegar={navegar} ahora={() => reloj} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText('El plazo terminó.')).toBeNull();
    reloj = new Date('2031-03-11T15:01:00.000Z');
    await act(async () => { vi.advanceTimersByTime(30_000); });
    expect(screen.getByText('El plazo terminó.')).toBeTruthy();
  } finally { vi.useRealTimers(); }
});
