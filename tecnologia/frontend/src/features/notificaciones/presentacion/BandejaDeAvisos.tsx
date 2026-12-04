import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MouseEvent, MouseEventHandler } from 'react';
import { enlaceInterno, etiquetasFamilia, etiquetasFiltro, fechaDeAviso, lineaDePlazo, mensajeDeFalloDeAvisos, mensajeDeVacio, TAMANO_DE_PAGINA, unirPaginas } from '../aplicacion/avisos.js';
import type { EstadoCompartidoDeAvisos } from '../aplicacion/estado-avisos.js';
import type { ApiAvisos, Aviso, FiltroDeAvisos } from '../modelos/avisos.js';
import './avisos.css';

const filtros: FiltroDeAvisos[] = ['TODOS', 'NO_LEIDOS'];
interface Props { readonly api: ApiAvisos; readonly estado: EstadoCompartidoDeAvisos; readonly alNavegar: MouseEventHandler<HTMLAnchorElement>; readonly ahora?: () => Date }

/** Tarjeta de un aviso. Lo no leído se distingue por el texto «Nuevo» y el borde, no solo por el color. */
function TarjetaDeAviso({ aviso, ocupado, alAbrir, alMarcar, ahora }: { aviso: Aviso; ocupado: boolean; alAbrir: (a: Aviso, e: MouseEvent<HTMLAnchorElement>) => void; alMarcar: (a: Aviso) => void; ahora: Date }) {
  const plazo = lineaDePlazo(aviso, ahora);
  return <article className="sol-panel avi-tarjeta" data-leido={aviso.leido} data-tipo={aviso.tipo} aria-labelledby={`avi-${aviso.avisoId}`}>
    <div className="avi-meta">
      {!aviso.leido && <span className="avi-nuevo">Nuevo</span>}
      <span className="avi-familia">{etiquetasFamilia[aviso.familia]}</span>
      <time dateTime={aviso.creadoEn} className="avi-fecha">{fechaDeAviso(aviso.creadoEn)}</time>
    </div>
    <h2 id={`avi-${aviso.avisoId}`} className="avi-titulo">{aviso.titulo}</h2>
    <p className="avi-mensaje">{aviso.mensaje}</p>
    {plazo && <p className="ctr-plazo avi-plazo">{plazo}</p>}
    <div className="sol-acciones avi-acciones">
      <a href={enlaceInterno(aviso.enlace)} onClick={e => alAbrir(aviso, e)} aria-label={`${aviso.requiereRespuesta ? 'Responder' : 'Ver'}: ${aviso.titulo}`}>{aviso.requiereRespuesta ? 'Responder' : 'Ver'}</a>
      {!aviso.leido && <button type="button" className="boton boton-secundario" disabled={ocupado} onClick={() => alMarcar(aviso)} aria-label={`Marcar como leído: ${aviso.titulo}`}>Marcar como leído</button>}
    </div>
  </article>;
}

/**
 * Bandeja de avisos: lo más reciente primero, filtro «Todos / Sin leer», bloque destacado con lo que requiere respuesta, «Cargar más» con cursor y marcado de lectura.
 * Leer un aviso no depende de que el correo se haya enviado, ni al revés. Los resultados se anuncian a los lectores de pantalla sin mover el foco.
 */
export function BandejaDeAvisos({ api, estado, alNavegar, ahora = () => new Date() }: Props) {
  const resumen = useSyncExternalStore(estado.suscribir, estado.obtener);
  const [filtro, setFiltro] = useState<FiltroDeAvisos>('TODOS'); const [avisos, setAvisos] = useState<Aviso[]>(); const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState(''); const [errorDeMas, setErrorDeMas] = useState(''); const [cargandoMas, setCargandoMas] = useState(false); const [intento, setIntento] = useState(0);
  const [ocupados, setOcupados] = useState<ReadonlySet<string>>(new Set()); const [aviso, setAviso] = useState(''); const [fallo, setFallo] = useState('');
  const generacion = useRef(0); const principal = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const mia = ++generacion.current; setAvisos(undefined); setCursor(null); setError(''); setErrorDeMas('');
    void api.listar({ filtro, limite: TAMANO_DE_PAGINA }).then(r => { if (mia === generacion.current) { setAvisos(r.avisos); setCursor(r.siguienteCursor); } })
      .catch(e => { if (mia === generacion.current) setError(mensajeDeFalloDeAvisos(e)); });
    void estado.refrescar();
    return () => { generacion.current += 1; };
  }, [api, estado, filtro, intento]);

  const cargarMas = useCallback(async () => {
    if (!cursor || cargandoMas) return; const mia = generacion.current; setCargandoMas(true); setErrorDeMas('');
    try {
      const r = await api.listar({ filtro, cursor, limite: TAMANO_DE_PAGINA });
      if (mia !== generacion.current) return;
      setAvisos(actual => unirPaginas(actual ?? [], r.avisos)); setCursor(r.siguienteCursor); setAviso(`Se cargaron ${r.avisos.length} avisos más.`);
    } catch (e) { if (mia === generacion.current) setErrorDeMas(mensajeDeFalloDeAvisos(e)); } finally { setCargandoMas(false); }
  }, [api, cursor, cargandoMas, filtro]);

  /** Marca como leído: el aviso cambia en pantalla y el contador baja en el acto; si el servidor falla, se deshace y se explica. */
  async function marcar(a: Aviso, silencioso = false): Promise<void> {
    if (a.leido || ocupados.has(a.avisoId)) return;
    setOcupados(s => new Set(s).add(a.avisoId)); setFallo('');
    try {
      const r = await api.marcarLeido(a.avisoId, crypto.randomUUID());
      estado.alMarcarLeido(a);
      setAvisos(actual => actual && (filtro === 'NO_LEIDOS' ? actual.filter(x => x.avisoId !== a.avisoId) : actual.map(x => x.avisoId === a.avisoId ? r : x)));
      if (!silencioso) setAviso('Aviso marcado como leído.');
    } catch (e) { if (!silencioso) setFallo(mensajeDeFalloDeAvisos(e)); }
    finally { setOcupados(s => { const n = new Set(s); n.delete(a.avisoId); return n; }); }
  }
  /** Abrir el aviso lo da por leído; si el marcado falla, la navegación sigue y el aviso queda sin leer. */
  const abrir = (a: Aviso, e: MouseEvent<HTMLAnchorElement>) => { void marcar(a, true); alNavegar(e); };
  const reloj = ahora();
  const vacio = avisos?.length === 0;

  return <div className="solicitudes avi-pantalla">
    <header className="sol-cabecera">
      <div><h1 ref={principal} tabIndex={-1}>Avisos</h1><p>Las novedades de tus solicitudes, cotizaciones y contrataciones. Las más recientes aparecen primero.</p></div>
    </header>

    {resumen.requierenRespuesta.length > 0 && <section className="avi-prioritarios" aria-labelledby="avi-prioridad">
      <h2 id="avi-prioridad">Requieren tu respuesta</h2>
      <ul className="sol-resultados" aria-label="Avisos que requieren tu respuesta">{resumen.requierenRespuesta.map(a => <li key={a.avisoId}>
        <TarjetaDeAviso aviso={a} ocupado={ocupados.has(a.avisoId)} alAbrir={abrir} alMarcar={x => void marcar(x)} ahora={reloj} />
      </li>)}</ul>
    </section>}

    <div className="sol-panel avi-filtros" role="group" aria-label="Filtrar avisos">
      {filtros.map(f => <button key={f} type="button" className={f === filtro ? 'boton' : 'boton boton-secundario'} aria-pressed={f === filtro} onClick={() => { if (f !== filtro) setFiltro(f); }}>
        {etiquetasFiltro[f]}{f === 'NO_LEIDOS' && resumen.cargado && resumen.noLeidos > 0 ? ` (${resumen.noLeidos > 99 ? '99+' : resumen.noLeidos})` : ''}</button>)}
    </div>

    <p className="sol-solo-lectores" role="status" aria-live="polite">{aviso}</p>
    {fallo && <p className="error" role="alert">{fallo}</p>}
    <div className="sol-lista">
      {error && <div role="alert" className="sol-panel"><p className="error">{error}</p><div className="sol-acciones"><button type="button" className="boton boton-secundario" onClick={() => setIntento(n => n + 1)}>Reintentar</button></div></div>}
      {!error && !avisos && <p role="status">Cargando avisos…</p>}
      {vacio && <div className="sol-panel sol-vacio"><h2>{filtro === 'NO_LEIDOS' ? 'Todo al día' : 'Sin avisos por ahora'}</h2><p>{mensajeDeVacio(filtro)}</p></div>}
      {avisos && avisos.length > 0 && <ul className="sol-resultados" aria-label={filtro === 'NO_LEIDOS' ? 'Avisos sin leer' : 'Todos los avisos'}>{avisos.map(a => <li key={a.avisoId}>
        <TarjetaDeAviso aviso={a} ocupado={ocupados.has(a.avisoId)} alAbrir={abrir} alMarcar={x => void marcar(x)} ahora={reloj} />
      </li>)}</ul>}
      {errorDeMas && <div role="alert" className="sol-panel"><p className="error">{errorDeMas}</p></div>}
      {cursor && <div className="sol-acciones avi-mas"><button type="button" className="boton boton-secundario" onClick={() => void cargarMas()} disabled={cargandoMas}>{cargandoMas ? 'Cargando…' : 'Cargar más'}</button></div>}
    </div>
  </div>;
}
