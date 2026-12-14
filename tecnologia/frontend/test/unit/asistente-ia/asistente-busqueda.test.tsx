import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ErrorApi } from '../../../src/features/usuarios-acceso/aplicacion/puertos.js';
import { BusquedaWeb } from '../../../src/features/prestadores-catalogo/aplicacion/busqueda.js';
import type { ApiBusqueda } from '../../../src/features/prestadores-catalogo/aplicacion/puertos.js';
import { AsistenciaWeb, datosARetirar007, descripcionLocalValida, esAsistenciaNoOfrecida, leerInterpretacion, plazoGesto007, textosAsistencia, type ApiAsistencia } from '../../../src/features/prestadores-catalogo/aplicacion/asistencia.js';
import { ApiAsistenciaHttp } from '../../../src/features/prestadores-catalogo/infraestructura/api-asistencia-007.js';
import type { Alternativa007 } from '../../../src/features/prestadores-catalogo/modelos/asistencia-007.js';
import type { PrestadorResumen, ServicioPublico } from '../../../src/features/prestadores-catalogo/modelos/contratos.js';
import { BuscarOferta } from '../../../src/features/prestadores-catalogo/presentacion/BuscarOferta.js';
import type { AccesoAsistencia } from '../../../src/features/prestadores-catalogo/presentacion/AsistenteBusqueda.js';

afterEach(cleanup);
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const servicio = (n: number, titulo = `Servicio manual ${n}`): ServicioPublico => ({ servicioId: uuid(n), prestadorId: uuid(100 + n), titulo, descripcion: `Descripción ${n}`, categoriaId: uuid(500), estado: 'PUBLICADO' });
const pagina = <T,>(elementos: T[], total = elementos.length, p = 1, tamano = 20) => ({ elementos, total, pagina: p, tamano });
const electricidad: Alternativa007 = { filtro: 'especialidad', clasificacionId: uuid(701), nombre: 'Electricidad', categoriaPadreId: null, nombrePadre: null };
const instalaciones: Alternativa007 = { filtro: 'categoria', clasificacionId: uuid(702), nombre: 'Instalaciones eléctricas', categoriaPadreId: uuid(700), nombrePadre: 'Construcción' };
const albanileria: Alternativa007 = { filtro: 'especialidad', clasificacionId: uuid(703), nombre: 'Albañilería', categoriaPadreId: null, nombrePadre: null };
const propuesta = (...alternativas: Alternativa007[]) => ({ estado: 'PROPUESTA', alternativas });
const confirmados = (n: number, total = n, p = 1) => ({ tipo: 'servicios', resultados: pagina(Array.from({ length: n }, (_, i) => servicio(300 + i, `Servicio confirmado ${i + 1}`)), total, p) });

function diferido<T>() { let resolver!: (v: T) => void; let rechazar!: (e: unknown) => void; const promesa = new Promise<T>((a, b) => { resolver = a; rechazar = b; }); return { promesa, resolver, rechazar }; }

function preparar(api: Partial<{ interpretar: ApiAsistencia['interpretar']; confirmar: ApiAsistencia['confirmar'] }> = {}) {
  const manual = { buscarServicios: vi.fn(async () => pagina([servicio(1), servicio(2)])), buscarPrestadores: vi.fn(async () => pagina<PrestadorResumen>([])), obtenerServicio: vi.fn(), obtenerPerfil: vi.fn(), obtenerImagen: vi.fn() };
  const asistida = { interpretar: vi.fn(api.interpretar ?? (async () => propuesta(electricidad))), confirmar: vi.fn(api.confirmar ?? (async () => confirmados(2))) };
  let n = 0;
  const asistencia = new AsistenciaWeb(asistida, () => `clave-${++n}`);
  const busqueda = new BusquedaWeb(manual as unknown as ApiBusqueda);
  const vista = (acceso: AccesoAsistencia = 'cliente', vinculo = '1:cuenta-a', plazoMs?: number) =>
    <BuscarOferta busqueda={busqueda} alVerPrestador={vi.fn()} categorias={[{ id: uuid(500), nombre: 'Electricidad' }]} asistente={{ asistencia, acceso, vinculo, ...(plazoMs ? { plazoMs } : {}) }} />;
  return { manual, asistida, vista };
}
const describir = (texto: string) => fireEvent.change(screen.getByLabelText('Descripción del trabajo'), { target: { value: texto } });
const pedir = () => fireEvent.click(screen.getByRole('button', { name: 'Sugerir clasificación' }));
const aplicar = () => fireEvent.click(screen.getByRole('button', { name: 'Aplicar a la búsqueda' }));
const titulos = () => screen.getAllByRole('article').map(a => within(a).getByRole('heading').textContent);

describe('CA-IA-01 y CA-IA-04 propuesta, confirmación explícita y filtros manuales', () => {
  test('no hay consultas asistidas antes del gesto; la propuesta no cambia la búsqueda hasta confirmar, y se combina con zona y disponibilidad manuales', async () => {
    const { manual, asistida, vista } = preparar();
    render(vista());
    await waitFor(() => expect(titulos()).toEqual(['Servicio manual 1', 'Servicio manual 2']));
    describir('Se malogró el tomacorriente de la cocina');
    expect(asistida.interpretar).not.toHaveBeenCalled();
    expect(asistida.confirmar).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Zona de atención'), { target: { value: 'carmen-alto' } });
    fireEvent.change(screen.getByLabelText('Disponibilidad declarada'), { target: { value: 'true' } });
    pedir();
    expect(await screen.findByRole('radio', { name: /Electricidad/ })).toBeChecked();
    expect(asistida.interpretar).toHaveBeenCalledTimes(1);
    expect(asistida.interpretar).toHaveBeenCalledWith('Se malogró el tomacorriente de la cocina', 'clave-1', expect.any(AbortSignal));
    expect(screen.getByText(/Se combinará con: servicios · zona: Carmen Alto · disponibilidad declarada: disponible/)).toBeInTheDocument();
    // Aún sin confirmar: ninguna consulta asistida y la búsqueda manual intacta.
    expect(asistida.confirmar).not.toHaveBeenCalled();
    expect(titulos()).toEqual(['Servicio manual 1', 'Servicio manual 2']);
    aplicar();
    await waitFor(() => expect(titulos()).toEqual(['Servicio confirmado 1', 'Servicio confirmado 2']));
    expect(asistida.confirmar).toHaveBeenCalledWith({ tipo: 'servicios', criterio: { filtro: 'especialidad', clasificacionId: uuid(701) }, distrito: 'carmen-alto', disponibilidad: true, pagina: 1, tamano: 20 }, expect.any(AbortSignal));
    expect(screen.getByRole('group', { name: 'Criterio sugerido aplicado' })).toHaveTextContent('Criterio sugerido: Electricidad (especialidad)');
    // Una selección por consulta: la propuesta se retira tras confirmarla.
    expect(screen.queryByRole('radio', { name: /Electricidad/ })).not.toBeInTheDocument();
    expect(manual.buscarServicios).toHaveBeenCalledTimes(1);
  });

  test('CA-IA-02 muestra hasta tres alternativas con nombres del catálogo y exige elegir una antes de aplicar', async () => {
    const { asistida, vista } = preparar({ interpretar: async () => propuesta(electricidad, instalaciones, albanileria) });
    render(vista());
    describir('Arreglar el enchufe y levantar un muro'); pedir();
    const grupo = await screen.findByRole('group', { name: 'Clasificación sugerida' });
    expect(within(grupo).getAllByRole('radio')).toHaveLength(3);
    expect(within(grupo).getByRole('radio', { name: /Construcción › Instalaciones eléctricas.*Subcategoría/ })).not.toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('Hay 3 clasificaciones sugeridas. Elija una.');
    aplicar();
    expect(screen.getByText('Elija una de las clasificaciones sugeridas.')).toBeInTheDocument();
    expect(asistida.confirmar).not.toHaveBeenCalled();
    fireEvent.click(within(grupo).getByRole('radio', { name: /Albañilería/ }));
    aplicar();
    await waitFor(() => expect(asistida.confirmar).toHaveBeenCalledWith(expect.objectContaining({ criterio: { filtro: 'especialidad', clasificacionId: uuid(703) } }), expect.any(AbortSignal)));
  });

  test('FR-706 la paginación y el cambio de tipo pasan por la confirmación, sin nuevas interpretaciones', async () => {
    const confirmar = vi.fn(async (e: { tipo: string; pagina: number }) => (e.tipo === 'prestadores' ? { tipo: 'prestadores', resultados: pagina([]) } : confirmados(20, 45, e.pagina)));
    const { asistida, manual, vista } = preparar({ confirmar: confirmar as unknown as ApiAsistencia['confirmar'] });
    render(vista());
    describir('Pintar la fachada'); pedir(); await screen.findByRole('radio', { name: /Electricidad/ }); aplicar();
    await screen.findByText('Página 1 de 3');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText('Página 2 de 3');
    expect(asistida.confirmar).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }), expect.any(AbortSignal));
    fireEvent.click(screen.getByLabelText('Prestadores'));
    await waitFor(() => expect(asistida.confirmar).toHaveBeenLastCalledWith(expect.objectContaining({ tipo: 'prestadores', pagina: 1 }), expect.any(AbortSignal)));
    expect(asistida.interpretar).toHaveBeenCalledTimes(1);
    expect(manual.buscarServicios).toHaveBeenCalledTimes(1);
    expect(manual.buscarPrestadores).not.toHaveBeenCalled();
  });

  test('elegir una categoría manual sustituye el criterio sugerido, y quitarlo vuelve a la búsqueda manual con zona y disponibilidad', async () => {
    const { manual, vista } = preparar();
    render(vista());
    fireEvent.change(screen.getByLabelText('Zona de atención'), { target: { value: 'ayacucho' } });
    describir('Cambiar cables'); pedir(); await screen.findByRole('radio', { name: /Electricidad/ }); aplicar();
    await screen.findByRole('group', { name: 'Criterio sugerido aplicado' });
    expect(screen.getByLabelText('Categoría')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar criterio sugerido' }));
    await waitFor(() => expect(manual.buscarServicios).toHaveBeenLastCalledWith({ pagina: 1, tamano: 20, distrito: 'ayacucho' }));
    expect(screen.queryByRole('group', { name: 'Criterio sugerido aplicado' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Categoría')).toBeEnabled();
  });
});

describe('CA-IA-03, CA-IA-06 y CA-IA-07 mensajes de WasiMaki', () => {
  test('ACLARACION_NECESARIA y SIN_CLASIFICACION se muestran con texto propio, nunca con el del servidor o el proveedor', async () => {
    const respuestas = [{ estado: 'ACLARACION_NECESARIA', mensaje: 'Texto ajeno <b>inyectado</b>' }, { estado: 'SIN_CLASIFICACION', mensaje: 'Otro texto ajeno' }];
    const { vista } = preparar({ interpretar: async () => respuestas.shift() });
    render(vista());
    describir('Necesito que vengan a reparar'); pedir();
    expect(await screen.findByText(textosAsistencia.aclaracion)).toBeInTheDocument();
    pedir();
    expect(await screen.findByText(textosAsistencia.sinClasificacion)).toBeInTheDocument();
    expect(screen.queryByText(/ajeno/)).not.toBeInTheDocument();
  });

  test('CA-IA-06 un criterio que dejó de estar vigente no se ejecuta ni se sustituye por una búsqueda más amplia', async () => {
    const { manual, vista } = preparar({ confirmar: async () => { throw new ErrorApi(409, 'CLASIFICACION_NO_VIGENTE', 'x'); } });
    render(vista());
    await waitFor(() => expect(manual.buscarServicios).toHaveBeenCalledTimes(1));
    describir('Instalar luminarias'); pedir(); await screen.findByRole('radio', { name: /Electricidad/ }); aplicar();
    expect(await screen.findByRole('alert')).toHaveTextContent(textosAsistencia.criterioNoVigente);
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.getByRole('group', { name: 'Criterio sugerido aplicado' })).toHaveTextContent('Criterio sugerido no disponible');
    expect(manual.buscarServicios).toHaveBeenCalledTimes(1);
  });

  test('CA-IA-07 cero coincidencias confirmadas se informan y permiten ajustar los filtros', async () => {
    const { vista } = preparar({ confirmar: async () => confirmados(0) });
    render(vista());
    describir('Reparar la terma'); pedir(); await screen.findByRole('radio', { name: /Electricidad/ }); aplicar();
    expect(await screen.findByText(/No hay coincidencias para esos criterios/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quitar filtros' })).toBeInTheDocument();
  });

  test('CA-IA-13 el bloqueo de privacidad pide corregir sin repetir lo detectado y devuelve el foco a la descripción', async () => {
    const { vista } = preparar({ interpretar: async () => { throw new ErrorApi(422, 'DESCRIPCION_REQUIERE_CORRECCION', 'detalle'); } });
    render(vista());
    describir('Llamar a Juana Pérez Quispe al 999888777'); pedir();
    expect(await screen.findByRole('alert')).toHaveTextContent(textosAsistencia.privacidad);
    expect(screen.getByRole('alert')).not.toHaveTextContent('999888777');
    expect(screen.getByLabelText('Descripción del trabajo')).toHaveFocus();
  });

  test('T035 la guía lista los tipos de dato a retirar sin valores, queda vinculada al campo y el campo deja de marcarse inválido al editarlo', async () => {
    const interpretar = vi.fn(async () => { throw new ErrorApi(422, 'DESCRIPCION_REQUIERE_CORRECCION', 'detalle'); });
    const { asistida, vista } = preparar({ interpretar });
    render(vista());
    describir('Coordinar con Rosa Ficticia al 966000007 para pintar'); pedir();
    const alerta = await screen.findByRole('alert');
    expect(within(alerta).getAllByRole('listitem').map(li => li.textContent)).toEqual([...datosARetirar007]);
    for (const valor of ['Rosa', '966000007', 'pintar']) expect(alerta).not.toHaveTextContent(valor);
    const campo = screen.getByLabelText('Descripción del trabajo');
    expect(campo.getAttribute('aria-describedby')?.split(' ')).toContain(alerta.id);
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription(expect.stringContaining('Documentos de identidad'));
    describir('Pintar la sala');
    expect(campo).not.toHaveAttribute('aria-invalid');
    // La guía sigue visible mientras corrige; el nuevo intento exige un gesto explícito.
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(asistida.interpretar).toHaveBeenCalledTimes(1);
    interpretar.mockImplementationOnce(async () => propuesta(electricidad) as never);
    pedir();
    expect(await screen.findByRole('radio', { name: /Electricidad/ })).toBeChecked();
    expect(asistida.interpretar).toHaveBeenLastCalledWith('Pintar la sala', 'clave-2', expect.any(AbortSignal));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(campo.getAttribute('aria-describedby')).not.toContain('correccion');
  });

  test('T035 en espera el botón conserva el foco con aria-disabled y un segundo envío no inicia otro gesto', async () => {
    const pendiente = diferido<unknown>();
    const { asistida, vista } = preparar({ interpretar: () => pendiente.promesa });
    render(vista());
    describir('Techo con goteras');
    const boton = screen.getByRole('button', { name: 'Sugerir clasificación' });
    boton.focus(); pedir();
    const enEspera = await screen.findByRole('button', { name: 'Preparando sugerencia…' });
    expect(enEspera).toHaveAttribute('aria-disabled', 'true');
    expect(enEspera).toHaveFocus();
    fireEvent.click(enEspera);
    expect(asistida.interpretar).toHaveBeenCalledTimes(1);
    await act(async () => { pendiente.resolver(propuesta(electricidad)); await pendiente.promesa; });
    expect(await screen.findByRole('radio', { name: /Electricidad/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Sugerir clasificación' })).toHaveFocus();
  });

  test.each([
    [429, 'LIMITE_ASISTENCIA_ALCANZADO', textosAsistencia.limite], [503, 'ASISTENCIA_NO_DISPONIBLE', textosAsistencia.noDisponible],
    [403, 'SIN_PERMISO', textosAsistencia.perfil],
  ])('FR-709 un %s %s se comunica y la búsqueda manual sigue disponible', async (http, codigo, texto) => {
    const { manual, vista } = preparar({ interpretar: async () => { throw new ErrorApi(http, codigo, 'x'); } });
    render(vista());
    describir('Techo con goteras'); pedir();
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await waitFor(() => expect(manual.buscarServicios).toHaveBeenCalledTimes(2));
  });

  test('D-706B un 404 (servicio sin la 007) se indica una vez como no ofrecida, sin alerta, y la búsqueda manual sigue', async () => {
    const { manual, vista } = preparar({ interpretar: async () => { throw new ErrorApi(404, 'RECURSO_NO_DISPONIBLE', 'x'); } });
    render(vista());
    describir('Techo con goteras'); pedir();
    expect(await screen.findByText(textosAsistencia.noOfrecida)).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByLabelText('Descripción del trabajo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await waitFor(() => expect(manual.buscarServicios).toHaveBeenCalledTimes(2));
  });

  test('una descripción vacía o demasiado larga no se envía', async () => {
    const { asistida, vista } = preparar();
    render(vista());
    pedir();
    expect(await screen.findByText(textosAsistencia.descripcionInvalida)).toBeInTheDocument();
    expect(asistida.interpretar).not.toHaveBeenCalled();
  });
});

describe('CA-IA-08 respuestas tardías, sesión y cuenta', () => {
  test('una respuesta que llega después de cambiar la descripción o de volver a los filtros no reemplaza el estado vigente', async () => {
    const pendientes = [diferido<unknown>(), diferido<unknown>()];
    const { vista } = preparar({ interpretar: (_t, _c, senal) => { const d = pendientes.shift()!; senal?.addEventListener('abort', () => undefined); return d.promesa; } });
    const [primera, segunda] = [...pendientes];
    render(vista());
    describir('Reparar puerta'); pedir();
    await screen.findByText(/Preparando una sugerencia/);
    describir('Reparar puerta de madera');
    expect(screen.queryByText(/Preparando una sugerencia/)).not.toBeInTheDocument();
    await act(async () => { primera!.resolver(propuesta(electricidad)); await primera!.promesa; });
    expect(screen.queryByRole('group', { name: 'Clasificación sugerida' })).not.toBeInTheDocument();
    pedir();
    await screen.findByText(/Preparando una sugerencia/);
    fireEvent.click(screen.getByRole('button', { name: 'Usar los filtros' }));
    expect(screen.getByLabelText('Categoría')).toHaveFocus();
    await act(async () => { segunda!.resolver(propuesta(albanileria)); await segunda!.promesa; });
    expect(screen.queryByRole('group', { name: 'Clasificación sugerida' })).not.toBeInTheDocument();
  });

  test('el cierre o cambio de cuenta descarta descripción, propuesta, selección y criterio aplicado, y la respuesta en vuelo no se aplica', async () => {
    const enVuelo = diferido<unknown>();
    let primera = true;
    const { manual, asistida, vista } = preparar({ confirmar: async () => { if (primera) { primera = false; return confirmados(1); } return enVuelo.promesa; } });
    const { rerender } = render(vista('cliente', '1:cuenta-a'));
    describir('Cambiar el caño'); pedir(); await screen.findByRole('radio', { name: /Electricidad/ }); aplicar();
    await waitFor(() => expect(titulos()).toEqual(['Servicio confirmado 1']));
    // Una página asistida en vuelo cuando la sesión cambia.
    fireEvent.click(screen.getByLabelText('Prestadores'));
    await waitFor(() => expect(asistida.confirmar).toHaveBeenCalledTimes(2));
    rerender(vista('cliente', '2:cuenta-b'));
    expect(screen.getByLabelText('Descripción del trabajo')).toHaveValue('');
    expect(screen.queryByRole('group', { name: 'Criterio sugerido aplicado' })).not.toBeInTheDocument();
    await waitFor(() => expect(manual.buscarPrestadores).toHaveBeenCalledWith({ pagina: 1, tamano: 20 }));
    await act(async () => { enVuelo.resolver(confirmados(1)); await enVuelo.promesa; });
    expect(screen.queryByText('Servicio confirmado 1')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Criterio sugerido aplicado' })).not.toBeInTheDocument();
  });

  test('una interpretación en vuelo durante el cierre de sesión se cancela y no se muestra', async () => {
    const enVuelo = diferido<unknown>(); let senalRecibida: AbortSignal | undefined;
    const { vista } = preparar({ interpretar: (_t, _c, s) => { senalRecibida = s; return enVuelo.promesa; } });
    const { rerender } = render(vista('cliente', '1:cuenta-a'));
    describir('Cambiar mayólicas'); pedir();
    await screen.findByText(/Preparando una sugerencia/);
    rerender(vista('sin-sesion', '2:'));
    expect(senalRecibida?.aborted).toBe(true);
    await act(async () => { enVuelo.resolver(propuesta(electricidad)); await enVuelo.promesa; });
    expect(screen.queryByRole('group', { name: 'Clasificación sugerida' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Descripción del trabajo')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/acceso');
  });

  test.each([
    ['sin-sesion', 'Iniciar sesión'], ['sin-perfil', 'Habilitar perfil cliente'],
  ] as const)('FR-710 con acceso %s no se ofrece el formulario ni se consulta la asistencia', async (acceso, enlace) => {
    const { asistida, manual, vista } = preparar();
    render(vista(acceso));
    await waitFor(() => expect(manual.buscarServicios).toHaveBeenCalled());
    expect(screen.queryByLabelText('Descripción del trabajo')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: enlace })).toBeInTheDocument();
    expect(asistida.interpretar).not.toHaveBeenCalled();
  });
});

describe('NFR-702 la interfaz solo representa respuestas del contrato', () => {
  const alt = (extra: Record<string, unknown> = {}) => ({ ...electricidad, ...extra });
  test.each([
    ['cuatro alternativas', propuesta(electricidad, instalaciones, albanileria, alt({ clasificacionId: uuid(709) }))],
    ['ninguna alternativa', propuesta()],
    ['duplicada por filtro y clasificación', propuesta(electricidad, alt({ nombre: 'Otra etiqueta' }))],
    ['padre a medias', propuesta(alt({ categoriaPadreId: uuid(1) }))],
    ['campo ajeno', propuesta(alt({ url: 'https://example.com' }))],
    ['estado desconocido', { estado: 'BUSCAR_AHORA' }],
    ['estado sin mensaje con campos extra', { estado: 'SIN_CLASIFICACION', mensaje: 'x', alternativas: [] }],
    ['identificador no UUID', propuesta(alt({ clasificacionId: 'electricidad' }))],
  ])('rechaza %s', (_n, respuesta) => {
    expect(() => leerInterpretacion(respuesta)).toThrow(expect.objectContaining({ codigo: 'RESPUESTA_INTERPRETACION_INVALIDA' }));
  });
  test('acepta alternativas con y sin padre', () => {
    expect(leerInterpretacion(propuesta(electricidad, instalaciones))).toEqual(propuesta(electricidad, instalaciones));
  });
});

describe('cliente HTTP del mismo origen', () => {
  test('envía Bearer y la clave solo en la interpretación; la confirmación es una lectura sin clave', async () => {
    const solicitar = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const api = new ApiAsistenciaHttp(() => 'token-ficticio', solicitar as unknown as typeof fetch);
    await api.interpretar('Reparar techo', 'clave-x');
    await api.confirmar({ tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: uuid(1) }, pagina: 1, tamano: 20 });
    const [[ruta1, op1], [ruta2, op2]] = solicitar.mock.calls as unknown as [[string, RequestInit], [string, RequestInit]];
    expect(ruta1).toBe('/api/v1/busquedas/interpretacion'); expect(ruta2).toBe('/api/v1/busquedas/confirmacion');
    expect(op1.method).toBe('POST'); expect(JSON.parse(op1.body as string)).toEqual({ descripcion: 'Reparar techo' });
    const h1 = new Headers(op1.headers); const h2 = new Headers(op2.headers);
    expect(h1.get('Authorization')).toBe('Bearer token-ficticio'); expect(h1.get('Idempotency-Key')).toBe('clave-x');
    expect(h2.get('Authorization')).toBe('Bearer token-ficticio'); expect(h2.get('Idempotency-Key')).toBeNull();
    expect(op1.credentials).toBe('same-origin'); expect(op1.cache).toBe('no-store');
    expect(() => new ApiAsistenciaHttp(() => undefined, solicitar as unknown as typeof fetch, 'https://otro.example/api/v1')).toThrow();
  });
  test('un 401 invalida la sesión y los errores conservan el código de WasiMaki', async () => {
    const alNoAutenticado = vi.fn();
    const solicitar = vi.fn(async () => new Response(JSON.stringify({ codigo: 'NO_AUTENTICADO', mensaje: 'Sin sesión', detalles: [] }), { status: 401 }));
    const api = new ApiAsistenciaHttp(() => undefined, solicitar as unknown as typeof fetch, '/api/v1', alNoAutenticado);
    await expect(api.interpretar('x', 'k')).rejects.toMatchObject({ http: 401, codigo: 'NO_AUTENTICADO' });
    expect(alNoAutenticado).toHaveBeenCalledTimes(1);
  });
  test('cada gesto usa una clave nueva', async () => {
    const api = { interpretar: vi.fn(async (_d: string, _c: string) => propuesta(electricidad)), confirmar: vi.fn() };
    let n = 0; const asistencia = new AsistenciaWeb(api, () => `k${++n}`);
    await asistencia.interpretar(' A '); await asistencia.interpretar('A');
    expect(api.interpretar.mock.calls.map(c => [c[0], c[1]])).toEqual([['A', 'k1'], ['A', 'k2']]);
  });
});

describe('US2 · plazo desde el gesto y degradación (T028)', () => {
  test('el plazo del navegador es 7,5 s: dentro de los 8 s de NFR-706 y por encima de los 7 s del backend', () => {
    expect(plazoGesto007).toBe(7500);
  });

  test('sin respuesta en el plazo cancela la petición, anuncia la alternativa manual y descarta la respuesta tardía; los filtros funcionan durante la espera', async () => {
    const tardia = diferido<unknown>();
    let senal: AbortSignal | undefined;
    const { manual, asistida, vista } = preparar({ interpretar: async (_d, _c, s) => { senal = s; return tardia.promesa; } });
    render(vista('cliente', '1:cuenta-a', 300));
    await waitFor(() => expect(titulos()).toEqual(['Servicio manual 1', 'Servicio manual 2']));
    describir('Revisar las goteras del techo'); pedir();
    expect(await screen.findByText(/Preparando una sugerencia/)).toBeInTheDocument();
    // Durante la espera: cambiar zona, buscar y paginar siguen operativos.
    fireEvent.change(screen.getByLabelText('Zona de atención'), { target: { value: 'carmen-alto' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await waitFor(() => expect(manual.buscarServicios).toHaveBeenCalledTimes(2));
    const inicio = performance.now();
    const alerta = await screen.findByRole('alert', {}, { timeout: 2000 });
    expect(performance.now() - inicio).toBeLessThan(1000);
    expect(alerta).toHaveTextContent(textosAsistencia.plazo);
    expect(senal?.aborted).toBe(true);
    expect(screen.getByRole('button', { name: 'Sugerir clasificación' })).toBeEnabled();
    expect(screen.getByLabelText('Zona de atención')).toHaveValue('carmen-alto');
    expect(document.activeElement).not.toBe(screen.getByLabelText('Descripción del trabajo'));
    await act(async () => { tardia.resolver(propuesta(electricidad)); await tardia.promesa; });
    expect(screen.queryByRole('radio', { name: /Electricidad/ })).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent(textosAsistencia.plazo);
    expect(titulos()).toEqual(['Servicio manual 1', 'Servicio manual 2']);
    expect(asistida.interpretar).toHaveBeenCalledTimes(1);
  });

  test('una respuesta que llega antes del plazo se muestra y el temporizador no la reemplaza después', async () => {
    const { vista } = preparar({ interpretar: async () => { await new Promise(r => setTimeout(r, 50)); return propuesta(electricidad); } });
    render(vista('cliente', '1:cuenta-a', 250));
    describir('Se malogró el tomacorriente'); pedir();
    expect(await screen.findByRole('radio', { name: /Electricidad/ })).toBeChecked();
    await new Promise(r => setTimeout(r, 400));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('radio', { name: /Electricidad/ })).toBeChecked();
  });

  test('un nuevo gesto tras el aviso de plazo pide de nuevo con otra clave; un aviso anterior no afecta al gesto vigente', async () => {
    const respuestas = [diferido<unknown>(), diferido<unknown>()];
    let i = 0;
    const { asistida, vista } = preparar({ interpretar: async () => respuestas[i++]!.promesa });
    render(vista('cliente', '1:cuenta-a', 200));
    describir('Revisar las goteras del techo'); pedir();
    await screen.findByRole('alert', {}, { timeout: 2000 });
    pedir();
    await act(async () => { respuestas[0]!.resolver(propuesta(albanileria)); respuestas[1]!.resolver(propuesta(electricidad)); });
    expect(await screen.findByRole('radio', { name: /Electricidad/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Albañilería/ })).toBeNull();
    expect(asistida.interpretar.mock.calls.map(c => c[1])).toEqual(['clave-1', 'clave-2']);
  });

  test('esAsistenciaNoOfrecida distingue la indisponibilidad permanente de la transitoria', () => {
    expect(esAsistenciaNoOfrecida(new ErrorApi(404, 'RECURSO_NO_DISPONIBLE', 'x'))).toBe(true);
    expect(esAsistenciaNoOfrecida(new ErrorApi(400, 'DATOS_INVALIDOS', 'x'))).toBe(true);
    expect(esAsistenciaNoOfrecida(new ErrorApi(503, 'ASISTENCIA_NO_DISPONIBLE', 'x', [{ motivo: 'deshabilitada' }]))).toBe(true);
    expect(esAsistenciaNoOfrecida(new ErrorApi(400, 'DATOS_INVALIDOS', 'x', [{ campo: 'descripcion', motivo: 'formato' }]))).toBe(false);
    expect(esAsistenciaNoOfrecida(new ErrorApi(503, 'ASISTENCIA_NO_DISPONIBLE', 'x'))).toBe(false);
    expect(esAsistenciaNoOfrecida(new ErrorApi(429, 'LIMITE_ASISTENCIA_ALCANZADO', 'x'))).toBe(false);
    expect(esAsistenciaNoOfrecida(new Error('red'))).toBe(false);
  });

  test('la validación local coincide con la del servidor: controles y sustitutos sueltos no se envían', async () => {
    expect(['Pintar\u0000muro', 'Pintar muro\u007f', '\ud800muro', 'muro\udc00', '   ', '🔨'.repeat(501)].map(t => descripcionLocalValida(t))).toEqual([false, false, false, false, false, false]);
    expect(['Pintar\tun muro\n', 'Martillo 🔨', '🔨'.repeat(500)].map(t => descripcionLocalValida(t))).toEqual([true, true, true]);
    const { asistida, vista } = preparar();
    render(vista());
    describir('Pintar\u0000un muro'); pedir();
    expect(await screen.findByText(textosAsistencia.descripcionInvalida)).toBeInTheDocument();
    expect(asistida.interpretar).not.toHaveBeenCalled();
  });

  test('el cliente HTTP conserva los detalles {campo, motivo} del error y descarta otros campos', async () => {
    const solicitar = vi.fn(async () => new Response(JSON.stringify({ codigo: 'ASISTENCIA_NO_DISPONIBLE', mensaje: 'x', detalles: [{ motivo: 'deshabilitada', extra: 1 }, { campo: 3, motivo: 'm' }, 'z'] }), { status: 503 }));
    const api = new ApiAsistenciaHttp(() => undefined, solicitar as unknown as typeof fetch);
    await expect(api.interpretar('x', 'k')).rejects.toMatchObject({ http: 503, detalles: [{ motivo: 'deshabilitada' }, { motivo: 'm' }] });
  });
});

describe('Corrección 002 P0/P1 · el criterio confirmado se refleja en los filtros existentes', () => {
  test('una subcategoría sugerida se muestra como categoría y especialidad bloqueadas; al quitarla vuelven los filtros manuales con zona y disponibilidad', async () => {
    const { asistida, vista } = preparar({ interpretar: async () => propuesta(instalaciones) });
    render(vista());
    fireEvent.change(screen.getByLabelText('Zona de atención'), { target: { value: 'ayacucho' } });
    describir('Cambiar el tablero eléctrico'); pedir(); await screen.findByRole('radio', { name: /Instalaciones eléctricas/ }); aplicar();
    await screen.findByRole('group', { name: 'Criterio sugerido aplicado' });
    const categoria = screen.getByLabelText('Categoría'); const especialidad = screen.getByLabelText('Subcategoría (especialidad)');
    expect(categoria).toBeDisabled(); expect(especialidad).toBeDisabled();
    expect(within(categoria).getByRole('option')).toHaveTextContent('Construcción');
    expect(within(especialidad).getByRole('option')).toHaveTextContent('Instalaciones eléctricas');
    expect(categoria).toHaveAttribute('aria-describedby', 'ayuda-categoria-asistida');
    expect(screen.getByText('Para elegir otra categoría o subcategoría, quite el criterio sugerido.')).toBeInTheDocument();
    // El criterio confirmado viaja sin cambios a la confirmación del servidor (el filtro manual no lo sustituye).
    await waitFor(() => expect(asistida.confirmar).toHaveBeenLastCalledWith({ tipo: 'servicios', criterio: { filtro: 'categoria', clasificacionId: uuid(702) }, distrito: 'ayacucho', pagina: 1, tamano: 20 }, expect.any(AbortSignal)));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar criterio sugerido' }));
    expect(screen.getByLabelText('Categoría')).toBeEnabled();
    expect(screen.getByLabelText('Zona de atención')).toHaveValue('ayacucho');
  });

  test('una clasificación principal sugerida se refleja como categoría, con «Todas las subcategorías»', async () => {
    const { vista } = preparar();
    render(vista());
    describir('Se malogró el tomacorriente'); pedir(); await screen.findByRole('radio', { name: /Electricidad/ }); aplicar();
    await screen.findByRole('group', { name: 'Criterio sugerido aplicado' });
    expect(within(screen.getByLabelText('Categoría')).getByRole('option')).toHaveTextContent('Electricidad');
    expect(within(screen.getByLabelText('Subcategoría (especialidad)')).getByRole('option')).toHaveTextContent('Todas las subcategorías');
  });
});
