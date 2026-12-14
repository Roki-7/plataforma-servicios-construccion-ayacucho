import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import './estilos-002.css';
import { filtrosParaConsulta, hayFiltros, mensajeBusqueda, sinFiltros, totalPaginas, type BusquedaWeb } from '../aplicacion/busqueda.js';
import { distritos, tiposPrestador, type Distrito, type FiltrosBusqueda, type PaginaPublica, type PrestadorResumen, type ServicioPublico, type TipoResultado } from '../modelos/contratos.js';
import { esCriterioNoVigente, mensajeConfirmacion, nombreAlternativa, tipoAlternativa, type AsistenciaWeb } from '../aplicacion/asistencia.js';
import type { Alternativa007 } from '../modelos/asistencia-007.js';
import { AsistenteBusqueda, type AccesoAsistencia } from './AsistenteBusqueda.js';

/** Clasificación ofrecida por la consulta pública de categorías. Sin `padreId`, la jerarquía se deduce del nombre «Raíz › Subcategoría». */
export interface OpcionClasificacion { readonly id: string; readonly nombre: string; readonly padreId?: string | null; readonly nombreCorto?: string }
/**
 * Estado de la carga del catálogo de categorías. Se distingue de la búsqueda: un catálogo que no carga o que está vacío no impide buscar por zona y
 * disponibilidad, y nunca oculta los selectores (RF09).
 */
export type EstadoCatalogo =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo' }
  | { readonly estado: 'error'; readonly reintentar: () => void };
/**
 * Asistencia opcional (007). `vinculo` identifica la sesión vigente (cuenta y generación): cuando cambia, se descartan la propuesta, la selección,
 * el borrador y el criterio aplicado, y cualquier respuesta asistida en curso deja de aplicarse.
 */
export interface AsistenteOpcional {
  readonly asistencia: AsistenciaWeb; readonly acceso: AccesoAsistencia; readonly vinculo: string;
  /** Plazo desde el gesto hasta la alternativa manual; por omisión el de NFR-706. */
  readonly plazoMs?: number;
}
const etiquetaTipo = (v: string) => tiposPrestador.find(t => t.valor === v)?.etiqueta ?? v;
const etiquetaDistrito = (v: string) => distritos.find(d => d.codigo === v)?.etiqueta ?? v;
const separador = ' › ';
const catalogoListo: EstadoCatalogo = { estado: 'listo' };
const borradorVacio = { categoria: '', especialidad: '', distrito: '', disponibilidad: '' };

interface Nodo { readonly id: string; readonly nombre: string; readonly padreId: string | null }
/**
 * Categorías (raíces) y especialidades (subcategorías) a partir de la lista plana de la composición. Una subcategoría cuyo padre no está en la lista no
 * se ofrece como especialidad (el servidor solo entrega clasificaciones efectivamente activas).
 */
export function jerarquiaDeCategorias(categorias: readonly OpcionClasificacion[]) {
  const raicesPorNombre = new Map(categorias.filter(c => c.padreId === null || (c.padreId === undefined && !c.nombre.includes(separador))).map(c => [c.nombre, c.id]));
  const nodos: Nodo[] = categorias.map(c => {
    const padreId = c.padreId !== undefined ? c.padreId : c.nombre.includes(separador) ? raicesPorNombre.get(c.nombre.split(separador)[0]!) ?? '' : null;
    const nombre = c.nombreCorto ?? (padreId ? c.nombre.split(separador).slice(1).join(separador) : c.nombre);
    return { id: c.id, nombre, padreId };
  });
  const raices = nodos.filter(n => n.padreId === null);
  const ids = new Set(raices.map(r => r.id));
  const especialidades = nodos.filter(n => n.padreId !== null && ids.has(n.padreId));
  return { raices, especialidades, padreDe: new Map(especialidades.map(e => [e.id, e.padreId!])) };
}

/** Búsqueda pública base. Funciona sin sesión y no muestra puntuaciones, insignias ni estados de verificación. */
export function BuscarOferta({ busqueda, categorias = [], catalogo = catalogoListo, alVerPrestador, alVerServicio, asistente }: {
  readonly busqueda: BusquedaWeb; readonly categorias?: readonly OpcionClasificacion[]; readonly catalogo?: EstadoCatalogo;
  readonly alVerPrestador: (id: string) => void; readonly alVerServicio?: (id: string) => void;
  readonly asistente?: AsistenteOpcional;
}) {
  const [tipo, setTipo] = useState<TipoResultado>('servicios');
  const [filtros, setFiltros] = useState<FiltrosBusqueda>(sinFiltros);
  const [borrador, setBorrador] = useState<{ categoria: string; especialidad: string; distrito: string; disponibilidad: string }>(borradorVacio);
  const { raices, especialidades } = useMemo(() => jerarquiaDeCategorias(categorias), [categorias]);
  // El tipo se guarda junto al resultado: al cambiar de pestaña, el resultado anterior no se interpreta con el tipo nuevo.
  const [resultado, setResultado] = useState<PaginaPublica<ServicioPublico> | PaginaPublica<PrestadorResumen>>();
  const [tipoResultado, setTipoResultado] = useState<TipoResultado>('servicios');
  const [error, setError] = useState(''); const [cargando, setCargando] = useState(false);
  const peticion = useRef(0);
  // Criterio sugerido que la persona confirmó (007). Mientras está aplicado, la consulta pasa por la confirmación del servidor, que revalida la
  // clasificación en cada página; sin él, la búsqueda es la manual de 002.
  const [asistido, setAsistido] = useState<Alternativa007>();
  const [caducado, setCaducado] = useState(false);
  const vinculo = asistente?.vinculo;
  const vinculoRef = useRef(vinculo); const asistidoRef = useRef(asistido);
  useEffect(() => { asistidoRef.current = asistido; }, [asistido]);
  const formulario = useRef<HTMLFormElement>(null);
  const asistidaEnVuelo = useRef<AbortController | undefined>(undefined);
  // Los nombres de las categorías vienen de la consulta pública de categorías: «Raíz» o «Raíz › Subcategoría». Un identificador desconocido no se muestra.
  const nombreCategoria = (id: string) => categorias.find(c => c.id === id)?.nombre;
  const asistencia = asistente?.asistencia;

  const consultar = useCallback(async (t: TipoResultado, f: FiltrosBusqueda, a: Alternativa007 | undefined) => {
    const mia = ++peticion.current; const sesion = vinculoRef.current;
    // La búsqueda manual es pública y no depende de la sesión; una respuesta asistida solo vale para la sesión que la pidió.
    const vigente = () => mia === peticion.current && (!a || sesion === vinculoRef.current);
    setCargando(true); setError('');
    // Una consulta asistida anterior (otra página, otro tipo u otra sesión) se cancela: su respuesta ya no se aplicaría.
    asistidaEnVuelo.current?.abort(); asistidaEnVuelo.current = undefined;
    try {
      if (a && asistencia) {
        const control = new AbortController(); asistidaEnVuelo.current = control;
        const r = await asistencia.confirmar({ tipo: t, criterio: { filtro: a.filtro, clasificacionId: a.clasificacionId },
          ...(f.distrito ? { distrito: f.distrito } : {}), ...(f.disponibilidad !== undefined ? { disponibilidad: f.disponibilidad } : {}), pagina: f.pagina, tamano: f.tamano }, control.signal);
        if (vigente()) { setResultado(r.resultados); setTipoResultado(r.tipo); }
      } else {
        const r = t === 'servicios' ? await busqueda.buscar('servicios', filtrosParaConsulta(t, f)) : await busqueda.buscar('prestadores', filtrosParaConsulta(t, f));
        if (vigente()) { setResultado(r); setTipoResultado(t); }
      }
    } catch (e) {
      if (!vigente()) return;
      if (!a) { setError(mensajeBusqueda(e)); return; }
      // Un criterio que dejó de estar vigente no se ejecuta ni se sustituye por una búsqueda más amplia (CA-IA-06).
      if (esCriterioNoVigente(e)) { setResultado(undefined); setCaducado(true); }
      setError(mensajeConfirmacion(e));
    }
    finally { if (vigente()) setCargando(false); }
  }, [busqueda, asistencia]);
  useEffect(() => { void consultar(tipo, filtros, asistido); }, [consultar, tipo, filtros, asistido]);

  // Cierre de sesión o cambio de cuenta: el criterio asistido y su respuesta en curso dejan de aplicarse; continúa la búsqueda manual.
  useEffect(() => {
    if (vinculoRef.current === vinculo) return;
    vinculoRef.current = vinculo;
    if (asistidoRef.current) { peticion.current++; asistidaEnVuelo.current?.abort(); setCargando(false); setCaducado(false); setAsistido(undefined); }
  }, [vinculo]);
  useEffect(() => () => asistidaEnVuelo.current?.abort(), []);

  function aplicar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // Elegir una categoría o especialidad manual sustituye al criterio sugerido; sin ellas, el criterio sugerido se conserva con la nueva zona y disponibilidad.
    if (borrador.categoria || borrador.especialidad) { setAsistido(undefined); setCaducado(false); }
    // Filtros de la pantalla (categoría raíz y especialidad); `filtrosParaConsulta` los traduce a los parámetros reales de la API según el tipo (RF09).
    setFiltros({ pagina: 1, tamano: sinFiltros.tamano,
      ...(borrador.categoria ? { categoria: borrador.categoria } : {}), ...(borrador.especialidad ? { especialidad: borrador.especialidad } : {}),
      ...(borrador.distrito ? { distrito: borrador.distrito as Distrito } : {}),
      ...(borrador.disponibilidad ? { disponibilidad: borrador.disponibilidad === 'true' } : {}) });
  }
  function quitar() { setAsistido(undefined); setCaducado(false); setBorrador(borradorVacio); setFiltros(sinFiltros); }
  /** Selectores en cascada: cambiar la categoría siempre limpia la subcategoría elegida antes (la nueva lista es otra). */
  function elegirCategoria(categoria: string) { setBorrador({ ...borrador, categoria, especialidad: '' }); }
  const irA = (pagina: number) => setFiltros({ ...filtros, pagina });

  /** Confirmación explícita de una alternativa: se combina con la zona y la disponibilidad elegidas a mano, desde la primera página. */
  function aplicarSugerencia(a: Alternativa007) {
    setAsistido(a); setCaducado(false);
    setBorrador({ ...borrador, categoria: '', especialidad: '' });
    setFiltros({ pagina: 1, tamano: sinFiltros.tamano, ...(borrador.distrito ? { distrito: borrador.distrito as Distrito } : {}),
      ...(borrador.disponibilidad ? { disponibilidad: borrador.disponibilidad === 'true' } : {}) });
  }
  /** Quitar el criterio sugerido vuelve a la búsqueda manual con la zona y la disponibilidad aplicadas. */
  function quitarSugerencia() {
    setAsistido(undefined); setCaducado(false);
    setFiltros({ pagina: 1, tamano: sinFiltros.tamano, ...(filtros.distrito ? { distrito: filtros.distrito } : {}), ...(filtros.disponibilidad !== undefined ? { disponibilidad: filtros.disponibilidad } : {}) });
  }
  const enfocarFiltros = () => formulario.current?.querySelector<HTMLElement>('select:not(:disabled)')?.focus();
  const resumenCriterios = [
    tipo === 'servicios' ? 'servicios' : 'prestadores',
    `zona: ${borrador.distrito ? etiquetaDistrito(borrador.distrito) : 'todas'}`,
    `disponibilidad declarada: ${borrador.disponibilidad === 'true' ? 'disponible' : borrador.disponibilidad === 'false' ? 'no disponible' : 'cualquiera'}`,
  ].join(' · ');

  // Estado del catálogo: los selectores siguen visibles en todos los casos; solo se habilitan con un catálogo cargado y con categorías.
  const catalogoVacio = catalogo.estado === 'listo' && raices.length === 0;
  const catalogoUsable = catalogo.estado === 'listo' && !catalogoVacio;
  const textoSinCatalogo = catalogo.estado === 'cargando' ? 'Cargando…' : catalogo.estado === 'error' ? 'No disponible' : catalogoVacio ? 'Sin categorías disponibles' : undefined;
  // Segundo desplegable (subcategoría o especialidad): solo con una categoría principal elegida, y solo con sus subcategorías.
  const subcategorias = borrador.categoria ? especialidades.filter(e => e.padreId === borrador.categoria) : [];
  const subcategoriaHabilitada = catalogoUsable && !!borrador.categoria && subcategorias.length > 0;
  const textoSubcategoria = textoSinCatalogo ?? (!borrador.categoria ? 'Seleccione primero una categoría' : subcategorias.length === 0 ? 'Sin subcategorías' : 'Todas las subcategorías');
  // Clasificación sugerida y confirmada (007), reflejada en los selectores con su nombre (no depende de que el catálogo haya cargado): una subcategoría
  // se muestra con su categoría principal; una clasificación principal, con «Todas las subcategorías».
  const reflejo = asistido && !caducado ? {
    categoria: asistido.nombrePadre ?? asistido.nombre,
    especialidad: asistido.nombrePadre ? asistido.nombre : 'Todas las subcategorías',
  } : undefined;
  const avisoCatalogo = reflejo ? undefined
    : catalogo.estado === 'error' ? <div id="aviso-catalogo" role="alert" className="p002-mensaje p002-mensaje-error p002-aviso-catalogo">
      <p>No fue posible cargar las categorías y especialidades. Compruebe su conexión e intente de nuevo.</p>
      <p>Puede seguir buscando por zona de atención y disponibilidad declarada.</p>
      <button type="button" className="boton boton-secundario boton-compacto" onClick={catalogo.reintentar}>Reintentar</button>
    </div>
    : catalogo.estado === 'cargando' ? <p id="aviso-catalogo" role="status" className="p002-ayuda">Cargando categorías y especialidades…</p>
    : catalogoVacio ? <p id="aviso-catalogo" role="status" className="p002-vacio-suave">Todavía no hay categorías disponibles en el catálogo. Puede buscar por zona de atención y disponibilidad declarada.</p>
    : undefined;

  return <section className="p002 p002-busqueda" aria-labelledby="titulo-busqueda">
    <div className="p002-encabezado">
      <h2 id="titulo-busqueda">Buscar servicios y prestadores</h2>
      <p className="p002-ayuda">Los datos de cada resultado son declarados por el prestador. La disponibilidad no constituye una reserva ni una confirmación.</p>
    </div>
    {asistente && <AsistenteBusqueda key={asistente.vinculo} asistencia={asistente.asistencia} acceso={asistente.acceso} resumenCriterios={resumenCriterios}
      alAplicar={aplicarSugerencia} alUsarFiltros={enfocarFiltros} {...(asistente.plazoMs ? { plazoMs: asistente.plazoMs } : {})} />}
    <form ref={formulario} noValidate aria-label="Filtros de búsqueda" aria-busy={cargando} className="p002-filtros" onSubmit={aplicar}>
      <fieldset className="p002-segmentos"><legend>Buscar</legend>
        <label className="p002-segmento"><input type="radio" name="tipo" checked={tipo === 'servicios'} onChange={() => { setTipo('servicios'); setFiltros({ ...filtros, pagina: 1 }); }} />Servicios</label>
        <label className="p002-segmento"><input type="radio" name="tipo" checked={tipo === 'prestadores'} onChange={() => { setTipo('prestadores'); setFiltros({ ...filtros, pagina: 1 }); }} />Prestadores</label>
      </fieldset>
      {asistido && <div className={`p007-aplicado${caducado ? ' p007-aplicado-caducado' : ''}`} role="group" aria-label="Criterio sugerido aplicado">
        <p>{caducado ? 'Criterio sugerido no disponible' : 'Criterio sugerido'}: <strong>{nombreAlternativa(asistido)}</strong> ({tipoAlternativa(asistido).toLowerCase()})
          {!caducado && <span id="ayuda-categoria-asistida" className="p007-aplicado-ayuda">Para elegir otra categoría o subcategoría, quite el criterio sugerido.</span>}</p>
        <button type="button" className="boton boton-secundario boton-compacto" onClick={quitarSugerencia}>Quitar criterio sugerido</button>
      </div>}
      <div className="p002-campos p002-campos-busqueda">
        {reflejo
          // Criterio sugerido y confirmado (007): se refleja en los selectores, que quedan bloqueados hasta quitarlo.
          ? <>
            <label className="p002-campo">Categoría<select value="" disabled aria-describedby="ayuda-categoria-asistida"><option value="">{reflejo.categoria}</option></select></label>
            <label className="p002-campo">Subcategoría (especialidad)<select value="" disabled aria-describedby="ayuda-categoria-asistida"><option value="">{reflejo.especialidad}</option></select></label>
          </>
          : <>
            <label className="p002-campo">Categoría<select value={borrador.categoria} disabled={!catalogoUsable} aria-describedby={avisoCatalogo ? 'aviso-catalogo' : undefined}
              onChange={e => elegirCategoria(e.target.value)}>
              <option value="">{textoSinCatalogo ?? 'Todas'}</option>
              {catalogoUsable && raices.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
            {/* Visible siempre; deshabilitado hasta elegir una categoría principal. «Todas las subcategorías» busca solo por la categoría. */}
            <label className="p002-campo">Subcategoría (especialidad)<select value={borrador.especialidad} disabled={!subcategoriaHabilitada}
              aria-describedby={avisoCatalogo ? 'aviso-catalogo' : undefined} onChange={e => setBorrador({ ...borrador, especialidad: e.target.value })}>
              <option value="">{textoSubcategoria}</option>
              {subcategoriaHabilitada && subcategorias.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select></label>
          </>}
        <label className="p002-campo">Zona de atención<select value={borrador.distrito} onChange={e => setBorrador({ ...borrador, distrito: e.target.value })}>
          <option value="">Todas</option>{distritos.map(d => <option key={d.codigo} value={d.codigo}>{d.etiqueta}</option>)}</select></label>
        <label className="p002-campo">Disponibilidad declarada<select value={borrador.disponibilidad} onChange={e => setBorrador({ ...borrador, disponibilidad: e.target.value })}>
          <option value="">Cualquiera</option><option value="true">Declara estar disponible</option><option value="false">Declara no estar disponible</option></select></label>
        <div className="p002-accion-filtro">
          <button type="submit" className="boton boton-acento" disabled={cargando}>Buscar</button>
          <button type="button" className="boton boton-secundario" onClick={quitar}>Limpiar filtros</button>
        </div>
      </div>
      {avisoCatalogo}
    </form>
    {error && <p role="alert" className="error p002-mensaje p002-mensaje-error">{error}</p>}
    {cargando && !resultado && <p className="p002-cargando">Buscando…</p>}
    {resultado && resultado.total === 0 && !error && <div role="status" className="p002-vacio">
      <p>No hay coincidencias para esos criterios. Ajuste los filtros e intente de nuevo.</p>
      {(hayFiltros(filtros) || asistido) && <button type="button" className="boton boton-secundario" onClick={quitar}>Quitar filtros</button>}
    </div>}
    {resultado && resultado.elementos.length > 0 && <>
      <p className="p002-total">{resultado.total} {resultado.total === 1 ? 'resultado' : 'resultados'}</p>
      <ul aria-label="Resultados" className="p002-rejilla">
        {tipoResultado === 'servicios'
          ? (resultado.elementos as readonly ServicioPublico[]).map(s => <li key={s.servicioId}><article className="p002-tarjeta" aria-label={`Servicio: ${s.titulo}`}>
            <h3>{s.titulo}</h3><p className="p002-descripcion">{s.descripcion}</p>
            <ClasificacionServicio nombre={nombreCategoria(s.categoriaId)} />
            {filtros.distrito && <p className="p002-dato">Zona: {etiquetaDistrito(filtros.distrito)}</p>}
            <div className="p002-acciones">
              {alVerServicio && <button type="button" className="boton boton-primario" aria-label={`Ver detalle de ${s.titulo}`} onClick={() => alVerServicio(s.servicioId)}>Ver detalle</button>}
              <button type="button" className="boton boton-secundario" aria-label={`Ver prestador de ${s.titulo}`} onClick={() => alVerPrestador(s.prestadorId)}>Ver prestador</button>
            </div>
          </article></li>)
          : (resultado.elementos as readonly PrestadorResumen[]).map(p => <li key={p.prestadorId}><article className="p002-tarjeta" aria-label={`Prestador: ${p.nombrePublico}`}>
            <h3>{p.nombrePublico}</h3>
            <p className="p002-descripcion">{etiquetaTipo(p.tipo)} · Zonas: {p.distritos.map(etiquetaDistrito).join(', ')}</p>
            {p.especialidadesIds.some(id => nombreCategoria(id)) && <ul className="p002-especialidades" aria-label={`Especialidades de ${p.nombrePublico}`}>
              {p.especialidadesIds.flatMap(id => { const n = nombreCategoria(id); return n ? [<li key={id} className="p002-etiqueta-lectura">{n}</li>] : []; })}
            </ul>}
            <p className={`p002-insignia ${p.disponibilidadDeclarada ? 'p002-insignia-si' : 'p002-insignia-no'}`}>Disponibilidad declarada: {p.disponibilidadDeclarada ? 'sí' : 'no'}</p>
            <div className="p002-acciones"><button type="button" className="boton boton-primario" aria-label={`Ver perfil de ${p.nombrePublico}`} onClick={() => alVerPrestador(p.prestadorId)}>Ver perfil</button></div>
          </article></li>)}
      </ul>
      <nav aria-label="Paginación" className="p002-paginacion">
        <button type="button" className="boton boton-secundario" disabled={cargando || filtros.pagina <= 1} onClick={() => irA(filtros.pagina - 1)}>Anterior</button>
        <span>Página {resultado.pagina} de {totalPaginas(resultado)}</span>
        <button type="button" className="boton boton-secundario" disabled={cargando || resultado.pagina >= totalPaginas(resultado)} onClick={() => irA(filtros.pagina + 1)}>Siguiente</button>
      </nav>
    </>}
  </section>;
}

/** Categoría y, si la hay, subcategoría del servicio (datos de la consulta pública de categorías; sin nombre conocido no se muestra nada). */
function ClasificacionServicio({ nombre }: { readonly nombre: string | undefined }) {
  if (!nombre) return null;
  const [raiz, hija] = nombre.split(separador);
  return <p className="p002-clasificacion"><span>Categoría: <strong>{raiz}</strong></span>{hija && <span>Subcategoría: <strong>{hija}</strong></span>}</p>;
}
