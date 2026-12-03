import { useEffect, useState } from 'react';
import type { MouseEventHandler } from 'react';
import { totalPaginas } from '../../prestadores-catalogo/aplicacion/busqueda.js';
import { fechaHoraLima, formatoSoles } from '../../solicitudes-cotizaciones/aplicacion/cotizacion.js';
import type { Pagina } from '../../solicitudes-cotizaciones/modelos/contratos.js';
import { Paginacion } from '../../solicitudes-cotizaciones/presentacion/SeleccionPrestador.js';
import { etiquetasEstadoContratacion, falloDeContratacion, plazoVencido, resultadoDeAccion, rolEnTexto, tiempoRestante } from '../aplicacion/contratacion.js';
import type { AccionDeContratacion, ApiContrataciones, Contratacion, EstadoContratacion, RolEnContratacion } from '../modelos/contratacion.js';
import { AccionesDeContratacion } from './AccionesDeContratacion.js';
import './contrataciones.css';

/** Etiqueta del estado de una contratación. El color nunca es el único portador del significado: siempre lleva texto. */
export function EtiquetaDeContratacion({ estado }: { estado: EstadoContratacion }) {
  return <span className="ctr-estado" data-estado-contratacion={estado}>{etiquetasEstadoContratacion[estado]}</span>;
}

/** Reloj que se actualiza cada medio minuto para que el tiempo restante no quede desfasado en una pantalla abierta. */
export function useAhora(ahora: () => Date = () => new Date(), cadaMs = 30_000): Date {
  const [valor, setValor] = useState(ahora);
  useEffect(() => { const t = setInterval(() => setValor(ahora()), cadaMs); return () => clearInterval(t); }, [ahora, cadaMs]);
  return valor;
}

/** Línea de plazo de una contratación pendiente, dicha según quién la lee. */
export function LineaDePlazo({ c, ahora }: { c: Contratacion; ahora: Date }) {
  if (c.estado !== 'EN_CONFIRMACION') return null;
  const vencido = plazoVencido(c, ahora);
  return <p className={vencido ? 'ctr-plazo ctr-plazo-vencido' : 'ctr-plazo'}>
    {vencido ? 'El plazo terminó.' : c.rol === 'PRESTADOR' ? 'Responde antes del ' : 'El prestador responde antes del '}
    {!vencido && <strong>{fechaHoraLima(c.fechaLimite)}</strong>}{!vencido && <> · quedan {tiempoRestante(c.fechaLimite, ahora)}</>}
  </p>;
}

const estadosFiltro: EstadoContratacion[] = ['EN_CONFIRMACION', 'CONFIRMADA', 'CIERRE_SOLICITADO', 'FINALIZADA', 'RECHAZADA', 'VENCIDA', 'CANCELADA'];

interface Props { readonly api: ApiContrataciones; readonly alNavegar: MouseEventHandler<HTMLAnchorElement>; readonly ahora?: () => Date }

/**
 * «Mis contrataciones»: las selecciones y contrataciones de la cuenta en cada papel, de la más reciente a la más antigua. El prestador ve el plazo destacado y puede
 * confirmar o rechazar desde la propia lista; el cliente puede retirar una selección pendiente. Los resultados se anuncian sin recargar la página.
 */
export function MisContrataciones({ api, alNavegar, ahora = () => new Date() }: Props) {
  const [rol, setRol] = useState<RolEnContratacion | ''>(''); const [estado, setEstado] = useState<EstadoContratacion | ''>(''); const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState<Pagina<Contratacion>>(); const [error, setError] = useState(''); const [intento, setIntento] = useState(0); const [aviso, setAviso] = useState('');
  const reloj = useAhora(ahora);
  useEffect(() => {
    let vigente = true;
    void api.listar({ ...(rol ? { rol } : {}), ...(estado ? { estado } : {}), pagina }).then(r => { if (vigente) setResultado(r); }).catch(e => { if (vigente) setError(falloDeContratacion(e).mensaje); });
    return () => { vigente = false; };
  }, [api, rol, estado, pagina, intento]);
  const filtrar = (cambio: () => void) => { cambio(); setPagina(1); setError(''); setResultado(undefined); setAviso(''); };
  const resuelta = (c: Contratacion, accion: AccionDeContratacion) => {
    setAviso(resultadoDeAccion[accion]);
    setResultado(r => r && ({ ...r, elementos: r.elementos.map(x => x.contratacionId === c.contratacionId ? c : x) }));
  };
  const recargar = () => { setError(''); setResultado(undefined); setIntento(n => n + 1); };

  return <div className="solicitudes ctr-pantalla">
    <header className="sol-cabecera">
      <div><h1>Mis contrataciones</h1><p>Las cotizaciones que elegiste y las que te eligieron, con el plazo para responder y su resultado.</p></div>
    </header>
    <form className="sol-panel ctr-filtros" onSubmit={e => e.preventDefault()} aria-label="Filtrar contrataciones">
      <label>Papel
        <select value={rol} onChange={e => filtrar(() => setRol(e.target.value as RolEnContratacion | ''))}>
          <option value="">Todos</option><option value="CLIENTE">Como cliente</option><option value="PRESTADOR">Como prestador</option>
        </select></label>
      <label>Estado
        <select value={estado} onChange={e => filtrar(() => setEstado(e.target.value as EstadoContratacion | ''))}>
          <option value="">Todos</option>{estadosFiltro.map(s => <option key={s} value={s}>{etiquetasEstadoContratacion[s]}</option>)}
        </select></label>
    </form>
    <p className="sol-solo-lectores" role="status" aria-live="polite">{aviso}</p>
    {aviso && <p className="aviso" aria-hidden="true">{aviso}</p>}
    <div className="sol-lista">
      {error && <div role="alert" className="sol-panel"><p className="error">{error}</p><div className="sol-acciones"><button type="button" className="boton boton-secundario" onClick={recargar}>Reintentar</button></div></div>}
      {!error && !resultado && <p role="status">Cargando contrataciones…</p>}
      {resultado?.total === 0 && <div className="sol-panel sol-vacio"><h2>{rol || estado ? 'No hay contrataciones con ese filtro' : 'Aún no tienes contrataciones'}</h2>
        <p>{rol || estado ? 'Prueba con otro papel o estado.' : 'Cuando elijas una cotización o un cliente elija la tuya, la verás aquí con su plazo y su resultado.'}</p>
        <div className="sol-acciones"><a href="/solicitudes" onClick={alNavegar}>Mis solicitudes</a><a href="/prestador/cotizaciones" onClick={alNavegar}>Mis cotizaciones</a></div></div>}
      <ul className="sol-resultados" aria-label="Mis contrataciones">{resultado?.elementos.map(c => <li key={c.contratacionId}>
        <article className="sol-panel sol-resumen ctr-tarjeta" aria-labelledby={`ctr-${c.contratacionId}`}>
          <div className="sol-acciones"><EtiquetaDeContratacion estado={c.estado} /><span className="sol-suave">{rolEnTexto[c.rol]}</span></div>
          <h2 id={`ctr-${c.contratacionId}`} className="ctr-titulo">{c.rol === 'CLIENTE' ? `Cotización de ${c.prestadorNombrePublico ?? 'el prestador'}` : 'Tu cotización fue elegida'}</h2>
          <p className="cot-precio">{formatoSoles(c.precioCentimos)}</p>
          <LineaDePlazo c={c} ahora={reloj} />
          <div className="sol-acciones ctr-pie">
            <a href={`/contrataciones/${c.contratacionId}`} onClick={alNavegar} aria-label={`Ver detalle de la contratación, ${etiquetasEstadoContratacion[c.estado].toLowerCase()}, ${formatoSoles(c.precioCentimos)}`}>Ver detalle</a>
            <AccionesDeContratacion api={api} contratacion={c} alResolver={resuelta} alRecargar={recargar} ahora={() => reloj} />
          </div>
        </article>
      </li>)}</ul>
      {resultado && <Paginacion pagina={pagina} total={totalPaginas(resultado)} cambiar={n => { setPagina(n); setResultado(undefined); }} />}
    </div>
  </div>;
}
