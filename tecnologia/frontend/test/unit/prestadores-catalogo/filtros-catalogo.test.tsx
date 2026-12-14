import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BusquedaWeb, filtrosParaConsulta, sinFiltros } from '../../../src/features/prestadores-catalogo/aplicacion/busqueda.js';
import { opcionesDeCategorias } from '../../../src/features/prestadores-catalogo/aplicacion/categorias.js';
import type { ApiBusqueda } from '../../../src/features/prestadores-catalogo/aplicacion/puertos.js';
import { ApiCategoriasHttp } from '../../../src/features/prestadores-catalogo/infraestructura/api-categorias.js';
import type { PrestadorResumen, ServicioPublico } from '../../../src/features/prestadores-catalogo/modelos/contratos.js';
import { BuscarOferta, jerarquiaDeCategorias, type EstadoCatalogo, type OpcionClasificacion } from '../../../src/features/prestadores-catalogo/presentacion/BuscarOferta.js';

/**
 * Corrección P0/P1 de la 002 (RF09, CA-BUS-01): estados del catálogo en la búsqueda (cargando, vacío, error con reintento) y filtro de especialidad
 * dependiente de la categoría, traducido a los parámetros reales de la API para servicios y para prestadores.
 */
afterEach(cleanup);
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [CONSTRUCCION, ALBANILERIA, ELECTRICIDAD, ACABADOS, PINTURA, SIN_HIJAS] = [uuid(1), uuid(2), uuid(3), uuid(4), uuid(5), uuid(6)];
// Lista tal como la entrega la composición (opcionesDeCategorias sobre la respuesta pública de categorías).
const catalogo = opcionesDeCategorias([
  { categoriaId: CONSTRUCCION, categoriaPadreId: null, nombre: 'Construcción' },
  { categoriaId: ALBANILERIA, categoriaPadreId: CONSTRUCCION, nombre: 'Albañilería' },
  { categoriaId: ELECTRICIDAD, categoriaPadreId: CONSTRUCCION, nombre: 'Electricidad' },
  { categoriaId: ACABADOS, categoriaPadreId: null, nombre: 'Acabados' },
  { categoriaId: PINTURA, categoriaPadreId: ACABADOS, nombre: 'Pintura' },
  { categoriaId: SIN_HIJAS, categoriaPadreId: null, nombre: 'Jardinería' },
]);
const servicio = (n: number): ServicioPublico => ({ servicioId: uuid(100 + n), prestadorId: uuid(200 + n), titulo: `Servicio ${n}`, descripcion: `Descripción ${n}`, categoriaId: ALBANILERIA, estado: 'PUBLICADO' });
const prestador = (n: number): PrestadorResumen => ({ prestadorId: uuid(200 + n), nombrePublico: `Prestador ${n}`, tipo: 'TECNICO', especialidadesIds: [ALBANILERIA], distritos: ['ayacucho'], disponibilidadDeclarada: true });
const pagina = <T,>(elementos: T[], total = elementos.length, p = 1) => ({ elementos, total, pagina: p, tamano: 20 });

function montar(props: { categorias?: readonly OpcionClasificacion[]; catalogo?: EstadoCatalogo; total?: number } = {}) {
  const api = {
    buscarServicios: vi.fn(async (f: { pagina: number }) => pagina([servicio(1)], props.total ?? 1, f.pagina)),
    buscarPrestadores: vi.fn(async (f: { pagina: number }) => pagina([prestador(1)], props.total ?? 1, f.pagina)),
    obtenerServicio: vi.fn(), obtenerPerfil: vi.fn(), obtenerImagen: vi.fn(),
  };
  render(<BuscarOferta busqueda={new BusquedaWeb(api as unknown as ApiBusqueda)} alVerPrestador={vi.fn()}
    categorias={props.categorias ?? catalogo} {...(props.catalogo ? { catalogo: props.catalogo } : {})} />);
  return api;
}
const opciones = (etiqueta: string) => within(screen.getByLabelText(etiqueta)).getAllByRole('option').map(o => o.textContent);
const elegir = (etiqueta: string, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
// Como una persona: espera a que termine la consulta en curso (el botón se deshabilita mientras se busca) y entonces pulsa Buscar.
const buscar = async () => { await waitFor(() => expect(screen.getByRole('button', { name: 'Buscar' })).toBeEnabled()); fireEvent.click(screen.getByRole('button', { name: 'Buscar' })); };

describe('P0 · estados del catálogo en la búsqueda (los selectores nunca se ocultan)', () => {
  test('T01 catálogo cargado: categorías principales en el primer desplegable; el segundo, visible y deshabilitado hasta elegir una', async () => {
    montar();
    expect(opciones('Categoría')).toEqual(['Todas', 'Construcción', 'Acabados', 'Jardinería']);
    expect(screen.getByLabelText('Categoría')).toBeEnabled();
    expect(screen.getByLabelText('Subcategoría (especialidad)')).toBeVisible(); expect(screen.getByLabelText('Subcategoría (especialidad)')).toBeDisabled();
    expect(opciones('Subcategoría (especialidad)')).toEqual(['Seleccione primero una categoría']);
    expect(screen.queryByRole('alert')).toBeNull();
    await screen.findByRole('article', { name: 'Servicio: Servicio 1' });
  });

  test('T03 catálogo sin clasificaciones: se informa como estado propio, distinto de la búsqueda sin resultados, y se puede buscar por zona', async () => {
    const api = montar({ categorias: [], total: 0 });
    expect(screen.getByLabelText('Categoría')).toBeDisabled(); expect(screen.getByLabelText('Subcategoría (especialidad)')).toBeDisabled();
    expect(opciones('Categoría')).toEqual(['Sin categorías disponibles']); expect(opciones('Subcategoría (especialidad)')).toEqual(['Sin categorías disponibles']);
    expect(screen.getByText(/Todavía no hay categorías disponibles en el catálogo/)).toBeInTheDocument();
    expect(screen.getByLabelText('Categoría')).toHaveAttribute('aria-describedby', 'aviso-catalogo');
    // La búsqueda sin resultados es otro mensaje.
    expect(await screen.findByText(/No hay coincidencias para esos criterios/)).toBeInTheDocument();
    elegir('Zona de atención', 'carmen-alto'); await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, distrito: 'carmen-alto' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('catálogo cargando: selectores visibles y deshabilitados con estado anunciado; la búsqueda no espera al catálogo', async () => {
    const api = montar({ categorias: [], catalogo: { estado: 'cargando' } });
    expect(opciones('Categoría')).toEqual(['Cargando…']); expect(screen.getByLabelText('Subcategoría (especialidad)')).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Cargando categorías y especialidades…');
    await waitFor(() => expect(api.buscarServicios).toHaveBeenCalledWith({ pagina: 1, tamano: 20 }));
  });

  test('T02 error del catálogo: mensaje comprensible con Reintentar, sin afectar a zona, disponibilidad ni a la búsqueda', async () => {
    const reintentar = vi.fn();
    const api = montar({ categorias: [], catalogo: { estado: 'error', reintentar } });
    const aviso = screen.getByRole('alert');
    expect(aviso).toHaveTextContent('No fue posible cargar las categorías y especialidades. Compruebe su conexión e intente de nuevo.');
    expect(aviso).toHaveTextContent('Puede seguir buscando por zona de atención y disponibilidad declarada.');
    expect(opciones('Categoría')).toEqual(['No disponible']); expect(screen.getByLabelText('Categoría')).toBeDisabled();
    fireEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    expect(reintentar).toHaveBeenCalledTimes(1);
    elegir('Zona de atención', 'ayacucho'); elegir('Disponibilidad declarada', 'true'); await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, distrito: 'ayacucho', disponibilidad: true }));
  });

  test('T04 el cliente de categorías es del mismo origen: cookies del propio sitio, nunca Authorization ni referrer', async () => {
    const solicitar = vi.fn(async (_u: string, _i?: RequestInit) => new Response(JSON.stringify({ categorias: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    await new ApiCategoriasHttp(solicitar as unknown as typeof fetch).listar();
    const init = solicitar.mock.calls[0]![1]!;
    expect(solicitar.mock.calls[0]![0]).toBe('/api/v1/categorias');
    expect(init.credentials).toBe('same-origin'); expect(init.referrerPolicy).toBe('no-referrer');
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
  });
});

describe('P1 · desplegables en cascada: categoría y subcategoría (especialidad) (RF09, CA-BUS-01)', () => {
  test('T05 elegir una categoría habilita el segundo desplegable con solo sus subcategorías; cambiarla limpia la selección anterior', () => {
    montar();
    elegir('Categoría', CONSTRUCCION);
    expect(screen.getByLabelText('Subcategoría (especialidad)')).toBeEnabled();
    expect(opciones('Subcategoría (especialidad)')).toEqual(['Todas las subcategorías', 'Albañilería', 'Electricidad']);
    elegir('Subcategoría (especialidad)', ELECTRICIDAD);
    elegir('Categoría', ACABADOS);
    expect(screen.getByLabelText('Subcategoría (especialidad)')).toHaveValue('');
    expect(opciones('Subcategoría (especialidad)')).toEqual(['Todas las subcategorías', 'Pintura']);
    elegir('Subcategoría (especialidad)', PINTURA);
    // Volver a «Todas» las categorías limpia la subcategoría y la deshabilita de nuevo.
    elegir('Categoría', '');
    expect(screen.getByLabelText('Subcategoría (especialidad)')).toHaveValue(''); expect(screen.getByLabelText('Subcategoría (especialidad)')).toBeDisabled();
    expect(opciones('Subcategoría (especialidad)')).toEqual(['Seleccione primero una categoría']);
  });

  test('una categoría sin subcategorías lo indica y deja buscar solo por la categoría', async () => {
    const api = montar();
    elegir('Categoría', SIN_HIJAS);
    expect(screen.getByLabelText('Subcategoría (especialidad)')).toBeDisabled();
    expect(opciones('Subcategoría (especialidad)')).toEqual(['Sin subcategorías']);
    await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: SIN_HIJAS }));
  });

  test('T06 servicios: «Todas las subcategorías» busca solo por la categoría; una subcategoría viaja como su categoría; combinable con zona y disponibilidad', async () => {
    const api = montar();
    elegir('Categoría', CONSTRUCCION); await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: CONSTRUCCION }));
    elegir('Subcategoría (especialidad)', ALBANILERIA); elegir('Zona de atención', 'carmen-alto'); elegir('Disponibilidad declarada', 'false'); await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: ALBANILERIA, distrito: 'carmen-alto', disponibilidad: false }));
    elegir('Subcategoría (especialidad)', ''); await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: CONSTRUCCION, distrito: 'carmen-alto', disponibilidad: false }));
  });

  test('T06 prestadores: la subcategoría viaja como especialidad declarada (sin exigir servicios publicados); al cambiar de tipo se conservan los filtros', async () => {
    const api = montar();
    elegir('Categoría', CONSTRUCCION); elegir('Subcategoría (especialidad)', ALBANILERIA); elegir('Zona de atención', 'ayacucho'); await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: ALBANILERIA, distrito: 'ayacucho' }));
    fireEvent.click(screen.getByLabelText('Prestadores'));
    await waitFor(() => expect(api.buscarPrestadores).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, especialidad: ALBANILERIA, distrito: 'ayacucho' }));
    await screen.findByRole('article', { name: 'Prestador: Prestador 1' });
    elegir('Subcategoría (especialidad)', ''); await buscar();
    await waitFor(() => expect(api.buscarPrestadores).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: CONSTRUCCION, distrito: 'ayacucho' }));
    fireEvent.click(screen.getByLabelText('Servicios'));
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: CONSTRUCCION, distrito: 'ayacucho' }));
  });

  test('la paginación conserva categoría, subcategoría, zona y disponibilidad', async () => {
    const api = montar({ total: 45 });
    elegir('Categoría', ACABADOS); elegir('Subcategoría (especialidad)', PINTURA); elegir('Disponibilidad declarada', 'true'); await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: PINTURA, disponibilidad: true }));
    await screen.findByText('Página 1 de 3');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 2, tamano: 20, categoria: PINTURA, disponibilidad: true }));
  });

  test('T07 Limpiar filtros vacía los desplegables, deshabilita de nuevo la subcategoría y vuelve a la búsqueda sin filtros', async () => {
    const api = montar();
    elegir('Categoría', CONSTRUCCION); elegir('Subcategoría (especialidad)', ALBANILERIA); elegir('Zona de atención', 'ayacucho'); elegir('Disponibilidad declarada', 'true'); await buscar();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, categoria: ALBANILERIA, distrito: 'ayacucho', disponibilidad: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    for (const etiqueta of ['Categoría', 'Subcategoría (especialidad)', 'Zona de atención', 'Disponibilidad declarada']) expect(screen.getByLabelText(etiqueta)).toHaveValue('');
    expect(screen.getByLabelText('Subcategoría (especialidad)')).toBeDisabled();
    await waitFor(() => expect(api.buscarServicios).toHaveBeenLastCalledWith(sinFiltros));
  });

  test('accesibilidad: cada control tiene nombre accesible, el orden es el del formulario y los botones se distinguen', () => {
    montar();
    const formulario = screen.getByRole('form', { name: 'Filtros de búsqueda' });
    const controles = within(formulario).getAllByRole('combobox').map(c => c.closest('label')?.firstChild?.textContent);
    expect(controles).toEqual(['Categoría', 'Subcategoría (especialidad)', 'Zona de atención', 'Disponibilidad declarada']);
    expect(within(formulario).getAllByRole('button').map(b => b.textContent)).toEqual(['Buscar', 'Limpiar filtros']);
    expect(within(formulario).getByRole('button', { name: 'Buscar' })).toHaveAttribute('type', 'submit');
    expect(within(formulario).getByRole('button', { name: 'Limpiar filtros' })).toHaveAttribute('type', 'button');
  });
});

describe('funciones puras de la corrección', () => {
  test('filtrosParaConsulta respeta los parámetros reales de la API', () => {
    const base = { pagina: 2, tamano: 20, distrito: 'ayacucho' as const, disponibilidad: false };
    expect(filtrosParaConsulta('servicios', { ...base, categoria: CONSTRUCCION })).toEqual({ ...base, categoria: CONSTRUCCION });
    expect(filtrosParaConsulta('prestadores', { ...base, categoria: CONSTRUCCION })).toEqual({ ...base, categoria: CONSTRUCCION });
    expect(filtrosParaConsulta('servicios', { ...base, categoria: CONSTRUCCION, especialidad: ALBANILERIA })).toEqual({ ...base, categoria: ALBANILERIA });
    expect(filtrosParaConsulta('prestadores', { ...base, categoria: CONSTRUCCION, especialidad: ALBANILERIA })).toEqual({ ...base, especialidad: ALBANILERIA });
    expect(filtrosParaConsulta('prestadores', { pagina: 1, tamano: 20, especialidad: ALBANILERIA })).toEqual({ pagina: 1, tamano: 20, especialidad: ALBANILERIA });
  });

  test('opcionesDeCategorias conserva la jerarquía y jerarquiaDeCategorias la deduce también de una lista plana sin padre', () => {
    expect(catalogo[1]).toEqual({ id: ALBANILERIA, nombre: 'Construcción › Albañilería', padreId: CONSTRUCCION, nombreCorto: 'Albañilería' });
    const plana = jerarquiaDeCategorias([{ id: 'r', nombre: 'Construcción' }, { id: 'h', nombre: 'Construcción › Albañilería' }, { id: 'x', nombre: 'Huérfana › Hija' }]);
    expect(plana.raices.map(r => r.nombre)).toEqual(['Construcción']);
    expect(plana.especialidades).toEqual([{ id: 'h', nombre: 'Albañilería', padreId: 'r' }]);
  });
});
