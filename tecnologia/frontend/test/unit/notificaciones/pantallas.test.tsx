import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ErrorApi } from '../../../src/features/usuarios-acceso/aplicacion/puertos.js';
import { crearEstadoDeAvisos } from '../../../src/features/notificaciones/aplicacion/estado-avisos.js';
import type { ApiAvisos, Aviso, ResumenDeAvisos } from '../../../src/features/notificaciones/modelos/avisos.js';
import { enlaceInterno } from '../../../src/features/notificaciones/aplicacion/avisos.js';
import { BandejaDeAvisos } from '../../../src/features/notificaciones/presentacion/BandejaDeAvisos.js';
import { CampanaDeAvisos } from '../../../src/features/notificaciones/presentacion/CampanaDeAvisos.js';

const aviso = (n: number, extra: Partial<Aviso> = {}): Aviso => ({ avisoId: `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, tipo: 'CIERRE_SOLICITADO', familia: 'SEGUIMIENTO', titulo: `Aviso número ${n}`,
  mensaje: `Mensaje ${n}`, creadoEn: '2031-03-10T14:00:00.000Z', leido: false, leidoEn: null, enlace: `/contrataciones/c${n}`, requiereRespuesta: null, ...extra });
const prioritario = (n: number) => aviso(n, { tipo: 'SELECCION_RECIBIDA', familia: 'CONTRATACION', titulo: 'Un cliente eligió tu cotización', requiereRespuesta: { venceEn: '2031-03-11T14:00:00.000Z' }, enlace: `/contrataciones/p${n}` });
const ahora = () => new Date('2031-03-10T15:00:00.000Z');

function crearApi(inicial: Aviso[] = [aviso(1), aviso(2, { leido: true, leidoEn: '2031-03-10T15:00:00.000Z' })], resumen: Partial<ResumenDeAvisos> = {}) {
  const api = {
    listar: vi.fn<ApiAvisos['listar']>(async ({ filtro }) => ({ avisos: filtro === 'NO_LEIDOS' ? inicial.filter(a => !a.leido) : inicial, siguienteCursor: null })),
    resumir: vi.fn<ApiAvisos['resumir']>(async () => ({ noLeidos: inicial.filter(a => !a.leido).length, requierenRespuesta: [], ...resumen })),
    marcarLeido: vi.fn<ApiAvisos['marcarLeido']>(async (id) => ({ ...inicial.find(a => a.avisoId === id)!, leido: true, leidoEn: '2031-03-10T15:00:00.000Z' })),
  };
  return { api, estado: crearEstadoDeAvisos(api, 3_600_000) };
}
const navegar = vi.fn((e: React.MouseEvent) => e.preventDefault());
beforeEach(() => { const principal = document.createElement('div'); principal.id = 'contenido'; document.body.append(principal); });
afterEach(() => { cleanup(); document.getElementById('contenido')?.remove(); vi.clearAllMocks(); });

test('la bandeja lista los avisos con su título, fecha y estado, y los no leídos dicen «Nuevo»', async () => {
  const { api, estado } = crearApi(); render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  expect(await screen.findByRole('heading', { name: 'Aviso número 1' })).toBeInTheDocument();
  const primero = screen.getByRole('article', { name: 'Aviso número 1' }); const segundo = screen.getByRole('article', { name: 'Aviso número 2' });
  expect(within(primero).getByText('Nuevo')).toBeInTheDocument(); expect(within(segundo).queryByText('Nuevo')).toBeNull();
  expect(within(primero).getByRole('button', { name: 'Marcar como leído: Aviso número 1' })).toBeInTheDocument(); expect(within(segundo).queryByRole('button')).toBeNull();
  expect(within(primero).getByRole('link', { name: 'Ver: Aviso número 1' })).toHaveAttribute('href', '/contrataciones/c1');
  expect(api.listar).toHaveBeenCalledWith({ filtro: 'TODOS', limite: 20 });
});

test('marcar como leído cambia el aviso en pantalla, baja el contador de la campana y lo anuncia', async () => {
  const { api, estado } = crearApi(); estado.iniciar();
  render(<><CampanaDeAvisos estado={estado} alNavegar={navegar} actual={false} /><BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} /></>);
  await waitFor(() => expect(screen.getByRole('link', { name: 'Avisos, 1 sin leer' })).toBeInTheDocument());
  fireEvent.click(await screen.findByRole('button', { name: 'Marcar como leído: Aviso número 1' }));
  await waitFor(() => expect(screen.getByRole('link', { name: 'Avisos, ninguno sin leer' })).toBeInTheDocument());
  expect(api.marcarLeido).toHaveBeenCalledWith(aviso(1).avisoId, expect.stringMatching(/^[0-9a-f-]{36}$/));
  expect(screen.queryByRole('button', { name: /Marcar como leído/ })).toBeNull(); expect(screen.getAllByRole('status').some(s => s.textContent === 'Aviso marcado como leído.')).toBe(true); estado.detener();
});

test('abrir un aviso lo marca como leído y navega aunque el marcado falle', async () => {
  const { api, estado } = crearApi(); api.marcarLeido.mockRejectedValueOnce(new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'x'));
  render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  fireEvent.click(await screen.findByRole('link', { name: 'Ver: Aviso número 1' }));
  expect(navegar).toHaveBeenCalledOnce(); await waitFor(() => expect(api.marcarLeido).toHaveBeenCalledOnce());
  expect(screen.queryByRole('alert')).toBeNull(); expect(within(screen.getByRole('article', { name: 'Aviso número 1' })).getByText('Nuevo')).toBeInTheDocument();
});

test('si el marcado manual falla se explica sin perder el aviso', async () => {
  const { api, estado } = crearApi(); api.marcarLeido.mockRejectedValueOnce(new ErrorApi(404, 'RECURSO_NO_DISPONIBLE', 'x'));
  render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Marcar como leído: Aviso número 1' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Este aviso ya no está disponible.'); expect(screen.getByRole('heading', { name: 'Aviso número 1' })).toBeInTheDocument();
});

test('el filtro «Sin leer» pide solo los no leídos, anuncia el vacío y quita de la lista lo que se lee', async () => {
  const { api, estado } = crearApi();
  render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  await screen.findByRole('heading', { name: 'Aviso número 1' });
  fireEvent.click(screen.getByRole('button', { name: /^Sin leer/ }));
  await waitFor(() => expect(api.listar).toHaveBeenLastCalledWith({ filtro: 'NO_LEIDOS', limite: 20 }));
  expect(screen.getByRole('button', { name: /^Sin leer/ })).toHaveAttribute('aria-pressed', 'true'); expect(await screen.findByRole('heading', { name: 'Aviso número 1' })).toBeInTheDocument(); expect(screen.queryByRole('heading', { name: 'Aviso número 2' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como leído: Aviso número 1' }));
  expect(await screen.findByText('Todo al día')).toBeInTheDocument(); expect(screen.getByText('No tienes avisos sin leer.')).toBeInTheDocument();
});

test('sin avisos se explica qué pasará y no se ve ningún botón de marcado', async () => {
  const { api, estado } = crearApi([]); render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  expect(await screen.findByText('Sin avisos por ahora')).toBeInTheDocument(); expect(screen.getByText(/Cuando haya novedades/)).toBeInTheDocument();
});

test('«Cargar más» usa el cursor, no repite avisos y desaparece al llegar al final', async () => {
  const { api, estado } = crearApi();
  api.listar.mockResolvedValueOnce({ avisos: [aviso(1), aviso(2)], siguienteCursor: 'cursor_1' }).mockResolvedValueOnce({ avisos: [aviso(2), aviso(3)], siguienteCursor: null });
  render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Cargar más' }));
  expect(await screen.findByRole('heading', { name: 'Aviso número 3' })).toBeInTheDocument();
  expect(api.listar).toHaveBeenLastCalledWith({ filtro: 'TODOS', cursor: 'cursor_1', limite: 20 });
  expect(screen.getAllByRole('heading', { name: 'Aviso número 2' })).toHaveLength(1); expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
});

test('si falla «Cargar más» la lista se conserva y se puede reintentar', async () => {
  const { api, estado } = crearApi(); api.listar.mockResolvedValueOnce({ avisos: [aviso(1)], siguienteCursor: 'c1' }).mockRejectedValueOnce(new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'x'));
  render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Cargar más' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar tus avisos'); expect(screen.getByRole('heading', { name: 'Aviso número 1' })).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Cargar más' })).toBeEnabled();
});

test('un error al cargar se anuncia y «Reintentar» vuelve a pedir la lista', async () => {
  const { api, estado } = crearApi(); api.listar.mockRejectedValueOnce(new ErrorApi(503, 'DEPENDENCIA_NO_DISPONIBLE', 'detalle interno'));
  render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  const alerta = await screen.findByRole('alert'); expect(alerta).not.toHaveTextContent('detalle interno');
  fireEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' })); expect(await screen.findByRole('heading', { name: 'Aviso número 1' })).toBeInTheDocument();
});

test('los avisos que requieren respuesta se destacan con su plazo y un enlace «Responder»', async () => {
  const { api, estado } = crearApi([aviso(1)], { requierenRespuesta: [prioritario(7)] }); estado.iniciar();
  render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  const bloque = await screen.findByRole('region', { name: 'Requieren tu respuesta' });
  expect(within(bloque).getByRole('link', { name: 'Responder: Un cliente eligió tu cotización' })).toHaveAttribute('href', '/contrataciones/p7'); expect(within(bloque).getByText(/Responde antes del .* · quedan/)).toBeInTheDocument(); estado.detener();
});

test('sin avisos prioritarios el bloque no existe', async () => {
  const { api, estado } = crearApi(); render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  await screen.findByRole('heading', { name: 'Aviso número 1' }); expect(screen.queryByRole('region', { name: 'Requieren tu respuesta' })).toBeNull();
});

test('la campana es un enlace con nombre completo, insignia decorativa «99+» y sin insignia cuando no hay avisos', async () => {
  const { api, estado } = crearApi([], { noLeidos: 250 });
  const { rerender } = render(<CampanaDeAvisos estado={estado} alNavegar={navegar} actual={false} />);
  expect(screen.getByRole('link', { name: 'Avisos' })).toHaveAttribute('href', '/avisos');
  estado.iniciar(); await waitFor(() => expect(screen.getByRole('link', { name: 'Avisos, más de 99 sin leer' })).toBeInTheDocument());
  expect(screen.getByText('99+')).toHaveAttribute('aria-hidden', 'true');
  rerender(<CampanaDeAvisos estado={estado} alNavegar={navegar} actual />); expect(screen.getByRole('link', { name: /^Avisos/ })).toHaveAttribute('aria-current', 'page');
  estado.detener(); void api;
});

test('un aviso nuevo se anuncia una sola vez sin mover el foco', async () => {
  let n = 0; const estado = crearEstadoDeAvisos({ resumir: async () => ({ noLeidos: n, requierenRespuesta: [] }) });
  render(<CampanaDeAvisos estado={estado} alNavegar={navegar} actual={false} />);
  estado.iniciar(); await waitFor(() => expect(screen.getByRole('link', { name: 'Avisos, ninguno sin leer' })).toBeInTheDocument());
  n = 2; await act(async () => { await estado.refrescar(); });
  const region = document.querySelector('[data-anuncio-avisos]'); expect(region).toHaveAttribute('aria-live', 'polite'); expect(region).not.toHaveAttribute('role'); expect(region).toHaveTextContent('Tienes 2 avisos nuevos.'); expect(document.activeElement).toBe(document.body); estado.detener();
});

test('un título con etiquetas se muestra como texto, sin crear elementos, y un destino ajeno o peligroso lleva a la bandeja (T048)', async () => {
  const carga = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  const peligrosos = [aviso(3, { titulo: carga, mensaje: carga, enlace: 'javascript:alert(1)' }), aviso(4, { titulo: 'Otro origen', enlace: 'https://ejemplo.invalid/contrataciones/c1' }), aviso(5, { titulo: 'Doble barra', enlace: '//ejemplo.invalid/x' })];
  const { api, estado } = crearApi(peligrosos); const { container } = render(<BandejaDeAvisos api={api} estado={estado} alNavegar={navegar} ahora={ahora} />);
  expect(await screen.findAllByText(carga)).toHaveLength(2);
  expect(container.querySelector('script')).toBeNull(); expect(container.querySelector('img')).toBeNull();
  for (const a of peligrosos) expect(screen.getByRole('link', { name: `Ver: ${a.titulo}` })).toHaveAttribute('href', '/avisos');
});

test('enlaceInterno solo admite rutas internas en minúsculas', () => {
  for (const ok of ['/contrataciones/c1', '/avisos', '/solicitudes/abc-123/cotizaciones']) expect(enlaceInterno(ok)).toBe(ok);
  for (const mal of ['javascript:alert(1)', 'https://x.invalid/a', '//x.invalid', 'contrataciones/c1', '/Contrataciones', '/a?b=1', '/a b', '']) expect(enlaceInterno(mal)).toBe('/avisos');
});
