import { useEffect, useState } from 'react';
import type { MouseEventHandler } from 'react';
import { etiquetasTipo, fechaHoraLima, formatoSoles } from '../../solicitudes-cotizaciones/aplicacion/cotizacion.js';
import { etiquetasActor, etiquetasCausa, etiquetasEstadoContratacion, explicacionDeContratacion, falloDeContratacion, resultadoDeAccion, rolEnTexto } from '../aplicacion/contratacion.js';
import type { AccionDeContratacion, ApiContrataciones, Contratacion, ContratacionDetalle, TerminosAceptados, Transicion } from '../modelos/contratacion.js';
import type { ApiSeguimiento } from '../../seguimiento/modelos/seguimiento.js';
import { SeguimientoDeContratacion } from '../../seguimiento/presentacion/SeguimientoDeContratacion.js';
import { AccionesDeContratacion } from './AccionesDeContratacion.js';
import { EtiquetaDeContratacion, LineaDePlazo, useAhora } from './MisContrataciones.js';
import './contrataciones.css';

const NO_INDICADO = 'No indicado';

function Terminos({ t }: { t: TerminosAceptados }) {
  const textos: [string, string | undefined][] = [['Alcance', t.alcance], ['Exclusiones', t.exclusiones], ['Materiales', t.materiales], ['Mano de obra', t.manoDeObra], ['Forma de cálculo', t.formaCalculo], ['Condiciones de pago', t.condicionesPago]];
  return <dl className="cot-campos">
    <div><dt>Precio</dt><dd>{formatoSoles(t.precioCentimos)}</dd></div>
    <div><dt>Plazo de ejecución</dt><dd>{t.plazoDias} {t.plazoDias === 1 ? 'día' : 'días'}</dd></div>
    <div><dt>Tipo</dt><dd>{etiquetasTipo.DEFINITIVA}</dd></div>
    <div><dt>Cotización</dt><dd>Versión {t.versionCotizacion} · sobre la versión {t.versionTrabajoSolicitud} de la solicitud</dd></div>
    <div><dt>Válida hasta</dt><dd>{fechaHoraLima(t.vigenteHasta)}</dd></div>
    <div><dt>Aceptada el</dt><dd>{fechaHoraLima(t.aceptadosEn)}</dd></div>
    {textos.map(([nombre, valor]) => <div key={nombre} className="cot-campo-largo"><dt>{nombre}</dt><dd className="sol-texto">{valor ?? NO_INDICADO}</dd></div>)}
  </dl>;
}

function Historial({ api, id, version }: { api: Pick<ApiContrataciones, 'historial'>; id: string; version: number }) {
  const [pagina, setPagina] = useState(1); const [datos, setDatos] = useState<{ elementos: Transicion[]; total: number; tamano: number }>(); const [error, setError] = useState('');
  useEffect(() => {
    let vigente = true;
    void api.historial(id, pagina).then(r => { if (vigente) { setDatos(r); setError(''); } }).catch(e => { if (vigente) setError(falloDeContratacion(e).mensaje); });
    return () => { vigente = false; };
  }, [api, id, pagina, version]);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!datos) return <p role="status">Cargando historial…</p>;
  const paginas = Math.max(1, Math.ceil(datos.total / datos.tamano));
  return <>
    <ol className="ctr-historial" aria-label="Historial de la contratación">{datos.elementos.map((t, i) => <li key={`${t.creadaEn}-${i}`}>
      <strong>{etiquetasEstadoContratacion[t.hacia]}</strong>
      <span className="sol-suave"> · {etiquetasActor[t.actor]} · <time dateTime={t.creadaEn}>{fechaHoraLima(t.creadaEn)}</time></span>
      {t.causa && <span className="sol-texto"> — {etiquetasCausa[t.causa]}</span>}
    </li>)}</ol>
    {paginas > 1 && <nav className="sol-paginacion" aria-label="Paginación del historial">
      <button type="button" className="boton boton-secundario" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
      <span>Página {pagina} de {paginas}</span>
      <button type="button" className="boton boton-secundario" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
    </nav>}
  </>;
}

interface Props { readonly api: ApiContrataciones; /** Seguimiento y cierre (005). Sin él, el detalle muestra solo lo de la 004. */ readonly seguimiento?: ApiSeguimiento; readonly contratacionId: string; readonly alNavegar: MouseEventHandler<HTMLAnchorElement>; readonly ahora?: () => Date }

/**
 * Detalle de una contratación para sus dos participantes: estado y qué sigue, el plazo, los términos aceptados (una instantánea que no cambia aunque el prestador
 * actualice su cotización después), las acciones permitidas y el historial. Nunca muestra cuentas, correos ni teléfonos.
 */
export function DetalleContratacion({ api, seguimiento, contratacionId, alNavegar, ahora = () => new Date() }: Props) {
  const [c, setC] = useState<ContratacionDetalle>(); const [error, setError] = useState(''); const [intento, setIntento] = useState(0); const [aviso, setAviso] = useState('');
  const reloj = useAhora(ahora);
  useEffect(() => {
    let vigente = true;
    void api.obtener(contratacionId).then(r => { if (vigente) setC(r); }).catch(e => { if (vigente) setError(falloDeContratacion(e).mensaje); });
    return () => { vigente = false; };
  }, [api, contratacionId, intento]);
  const volver = <a className="sol-volver" href="/contrataciones" onClick={alNavegar}>← Mis contrataciones</a>;
  if (error) return <div className="solicitudes">{volver}<header className="sol-cabecera"><div><h1>Contratación no disponible</h1></div></header>
    <div role="alert" className="sol-panel"><p className="error">{error}</p><div className="sol-acciones"><button type="button" className="boton boton-secundario" onClick={() => { setError(''); setIntento(n => n + 1); }}>Reintentar</button></div></div></div>;
  if (!c) return <div className="solicitudes">{volver}<p role="status">Cargando contratación…</p></div>;

  const resuelta = (nueva: Contratacion, accion: AccionDeContratacion) => { setAviso(resultadoDeAccion[accion]); setC({ ...c, ...nueva }); };
  const titulo = c.rol === 'CLIENTE' ? `Contratación con ${c.prestadorNombrePublico ?? 'el prestador'}` : 'Tu cotización fue elegida';
  return <div className="solicitudes ctr-pantalla">
    {volver}
    <header className="sol-cabecera">
      <div><h1>{titulo}</h1><p>{rolEnTexto[c.rol]} · {formatoSoles(c.precioCentimos)} · creada el {fechaHoraLima(c.creadaEn)}</p></div>
      <EtiquetaDeContratacion estado={c.estado} />
    </header>
    <p className="sol-solo-lectores" role="status" aria-live="polite">{aviso}</p>
    {aviso && <p className="aviso" aria-hidden="true">{aviso}</p>}
    <div className="sol-distribucion">
      <div className="sol-principal">
        <section className="sol-panel" aria-labelledby="ctr-estado-titulo">
          <h2 id="ctr-estado-titulo">Qué está pasando</h2>
          <p>{explicacionDeContratacion(c, reloj)}</p>
          <LineaDePlazo c={c} ahora={reloj} />
          <AccionesDeContratacion api={api} contratacion={c} alResolver={resuelta} alRecargar={() => { setC(undefined); setIntento(n => n + 1); }} ahora={() => reloj} />
          {(c.estado === 'CONFIRMADA' || c.estado === 'CIERRE_SOLICITADO' || c.estado === 'FINALIZADA') && <p className="sol-suave">Los pagos, los documentos y la gestión de la obra llegan en próximas funciones: aquí se registran la contratación, el cierre y la conformidad.</p>}
        </section>
        {seguimiento && <SeguimientoDeContratacion api={seguimiento} contratacionId={c.contratacionId} version={c.version} alCambiarEstado={() => setIntento(n => n + 1)} />}
        <section className="sol-panel" aria-labelledby="ctr-terminos-titulo">
          <h2 id="ctr-terminos-titulo">Términos aceptados</h2>
          <p className="sol-suave">Son los que el cliente revisó al elegir. No cambian aunque el prestador actualice su cotización después.</p>
          <Terminos t={c.terminos} />
        </section>
      </div>
      <div className="sol-lateral">
        <section className="sol-panel" aria-labelledby="ctr-historial-titulo">
          <h2 id="ctr-historial-titulo">Historial</h2>
          <Historial api={api} id={c.contratacionId} version={c.version} />
        </section>
        <section className="sol-panel" aria-labelledby="ctr-enlaces-titulo">
          <h2 id="ctr-enlaces-titulo">Relacionado</h2>
          <div className="sol-acciones">
            {c.rol === 'CLIENTE' ? <a href={`/solicitudes/${c.solicitudId}/cotizaciones/${c.cotizacionId}`} onClick={alNavegar}>Ver la cotización</a> : <a href={`/prestador/cotizaciones/${c.cotizacionId}`} onClick={alNavegar}>Ver mi cotización</a>}
            {c.rol === 'CLIENTE' ? <a href={`/solicitudes/${c.solicitudId}`} onClick={alNavegar}>Ver la solicitud</a> : <a href={`/prestador/solicitudes/${c.solicitudId}`} onClick={alNavegar}>Ver la solicitud</a>}
          </div>
        </section>
      </div>
    </div>
  </div>;
}
