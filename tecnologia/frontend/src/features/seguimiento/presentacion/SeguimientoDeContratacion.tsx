import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { claveIdempotencia } from '../../usuarios-acceso/infraestructura/api-usuarios.js';
import { fechaHoraLima } from '../../solicitudes-cotizaciones/aplicacion/cotizacion.js';
import { Dialogo } from '../../contrataciones/presentacion/Dialogo.js';
import {
  LONGITUD_MAXIMA, TAMANO_DE_PAGINA, etiquetasAccionSeguimiento, etiquetasEstadoObservacion, etiquetasResolucion, explicacionDeSeguimiento, falloDeSeguimiento, longitudDeTexto,
  resultadoDeSeguimiento, validarTexto, type FalloDeSeguimiento,
} from '../aplicacion/seguimiento.js';
import type { AccionDeSeguimiento, ApiSeguimiento, Observacion, Seguimiento } from '../modelos/seguimiento.js';
import './seguimiento.css';

type Intencion =
  | { tipo: 'SOLICITAR_CIERRE' } | { tipo: 'DAR_CONFORMIDAD' }
  | { tipo: 'ATENDER_OBSERVACION'; observacion: Observacion } | { tipo: 'RESOLVER_OBSERVACION'; observacion: Observacion };

/** Etiqueta del estado de una observación. El color nunca es el único portador del significado: siempre lleva texto. */
export function EtiquetaDeObservacion({ estado }: { estado: Observacion['estado'] }) {
  return <span className="seg-estado" data-estado-observacion={estado}>{etiquetasEstadoObservacion[estado]}</span>;
}

function TarjetaDeObservacion({ o, rol, acciones, abrir }: { o: Observacion; rol: Seguimiento['rol']; acciones: readonly AccionDeSeguimiento[]; abrir: (i: Intencion) => void }) {
  const titulo = useId();
  return <li>
    <article className="seg-observacion" aria-labelledby={titulo}>
      <header className="seg-obs-cabecera">
        <h3 id={titulo}>Observación {o.numero}</h3>
        <EtiquetaDeObservacion estado={o.estado} />
      </header>
      <p className="sol-suave seg-fecha">El cliente la registró el <time dateTime={o.creadaEn}>{fechaHoraLima(o.creadaEn)}</time></p>
      <p className="sol-texto seg-texto">{o.texto}</p>
      {o.respuesta !== null && <div className="seg-respuesta">
        <p className="seg-subtitulo">Respuesta del prestador{o.respondidaEn && <span className="sol-suave"> · <time dateTime={o.respondidaEn}>{fechaHoraLima(o.respondidaEn)}</time></span>}</p>
        <p className="sol-texto seg-texto">{o.respuesta}</p>
      </div>}
      {o.resolucion && <p className="seg-resolucion">{etiquetasResolucion[o.resolucion]}{o.resueltaEn && <span className="sol-suave"> · <time dateTime={o.resueltaEn}>{fechaHoraLima(o.resueltaEn)}</time></span>}</p>}
      {o.estado === 'ABIERTA' && rol === 'PRESTADOR' && acciones.includes('ATENDER_OBSERVACION') && <div className="sol-acciones seg-acciones-obs">
        <button type="button" className="boton" aria-haspopup="dialog" aria-label={`Responder la observación ${o.numero}`} onClick={() => abrir({ tipo: 'ATENDER_OBSERVACION', observacion: o })}>{etiquetasAccionSeguimiento.ATENDER_OBSERVACION}</button>
      </div>}
      {o.estado === 'ATENDIDA' && rol === 'CLIENTE' && acciones.includes('RESOLVER_OBSERVACION') && <div className="sol-acciones seg-acciones-obs">
        <button type="button" className="boton boton-secundario" aria-haspopup="dialog" aria-label={`Marcar como resuelta la observación ${o.numero}`} onClick={() => abrir({ tipo: 'RESOLVER_OBSERVACION', observacion: o })}>{etiquetasAccionSeguimiento.RESOLVER_OBSERVACION}</button>
      </div>}
    </article>
  </li>;
}

/** Contador de caracteres anunciado con calma: solo cambia el texto visible; el estado de error sí se anuncia. */
function CampoDeTexto({ etiqueta, ayuda, valor, alCambiar, error, enviando, autoFoco }: {
  etiqueta: string; ayuda: string; valor: string; alCambiar: (v: string) => void; error: string | undefined; enviando: boolean; autoFoco?: boolean;
}) {
  const id = useId(); const n = longitudDeTexto(valor);
  return <div className="seg-campo">
    <label htmlFor={id}>{etiqueta}</label>
    <p id={`${id}-ayuda`} className="sol-suave">{ayuda}</p>
    <textarea id={id} rows={5} value={valor} onChange={e => alCambiar(e.target.value)} disabled={enviando} aria-invalid={error ? true : undefined}
      aria-describedby={`${id}-ayuda ${id}-contador${error ? ` ${id}-error` : ''}`} {...(autoFoco ? { 'data-foco-inicial': true } : {})} />
    <p id={`${id}-contador`} className={n > LONGITUD_MAXIMA ? 'seg-contador seg-contador-excedido' : 'seg-contador'}>{n} de {LONGITUD_MAXIMA} caracteres</p>
    {error && <p id={`${id}-error`} className="error" role="alert">{error}</p>}
  </div>;
}

function textoDeConformidad(s: Seguimiento): string[] {
  const lineas = ['Al dar tu conformidad aceptas el trabajo y la contratación queda finalizada. La solicitud pasa a completada y ya no se podrá cambiar nada. No hay vuelta atrás.'];
  if (s.resumen.atendidas > 0) lineas.push(`${s.resumen.atendidas === 1 ? 'La observación atendida' : `Las ${s.resumen.atendidas} observaciones atendidas`} quedará${s.resumen.atendidas === 1 ? '' : 'n'} resuelta${s.resumen.atendidas === 1 ? '' : 's'} con tu conformidad y su historial se conserva.`);
  return lineas;
}

interface Props {
  readonly api: ApiSeguimiento;
  readonly contratacionId: string;
  /** Versión de la contratación que ya conoce la pantalla: al cambiar, el seguimiento se vuelve a leer. */
  readonly version?: number;
  /** El estado de la contratación cambió (cierre solicitado o finalizada): la pantalla debe recargar su propio resumen. */
  readonly alCambiarEstado?: () => void;
}

/**
 * Seguimiento y cierre de una contratación (005) para sus dos participantes: qué sigue, las acciones que el servidor permite ahora (`acciones`), las observaciones con su
 * respuesta y su resolución, y el cierre. Cada acción pide confirmación con sus consecuencias. La `Idempotency-Key` se conserva mientras se reintenta la misma intención sobre
 * la misma versión, así que un doble clic o un reintento tras un corte no la aplican dos veces. La pantalla nunca decide por su cuenta: el servidor responde y se explica.
 */
export function SeguimientoDeContratacion({ api, contratacionId, version, alCambiarEstado }: Props) {
  const [datos, setDatos] = useState<Seguimiento>(); const [error, setError] = useState(''); const [pagina, setPagina] = useState(1); const [intento, setIntento] = useState(0);
  const [aviso, setAviso] = useState(''); const [intencion, setIntencion] = useState<Intencion>(); const [enviando, setEnviando] = useState(false); const [fallo, setFallo] = useState<FalloDeSeguimiento>();
  const [texto, setTexto] = useState(''); const [errorDeTexto, setErrorDeTexto] = useState<string>();
  const [nueva, setNueva] = useState(''); const [errorDeNueva, setErrorDeNueva] = useState<string>(); const [falloDeNueva, setFalloDeNueva] = useState<FalloDeSeguimiento>();
  const clave = useRef<{ firma: string; valor: string } | undefined>(undefined);
  const titulo = useId();

  useEffect(() => {
    let vigente = true;
    void api.consultar(contratacionId, pagina, TAMANO_DE_PAGINA).then(r => { if (vigente) { setDatos(r); setError(''); } })
      .catch(e => { if (vigente) setError(falloDeSeguimiento(e).mensaje); });
    return () => { vigente = false; };
  }, [api, contratacionId, pagina, intento, version]);
  const recargar = useCallback(() => { setError(''); setIntento(n => n + 1); }, []);

  if (error && !datos) return <section className="sol-panel" aria-labelledby={titulo}><h2 id={titulo}>Seguimiento y cierre</h2>
    <div role="alert"><p className="error">{error}</p><div className="sol-acciones"><button type="button" className="boton boton-secundario" onClick={recargar}>Reintentar</button></div></div></section>;
  if (!datos) return <section className="sol-panel" aria-labelledby={titulo}><h2 id={titulo}>Seguimiento y cierre</h2><p role="status">Cargando seguimiento…</p></section>;
  // Antes de la confirmación no hay nada que seguir: la sección no se muestra.
  if (!['CONFIRMADA', 'CIERRE_SOLICITADO', 'FINALIZADA'].includes(datos.estado)) return null;

  const { acciones, rol, resumen } = datos;
  const paginas = Math.max(1, Math.ceil(datos.total / datos.tamano));
  const firmaDe = (i: Intencion) => `${i.tipo}:${'observacion' in i ? `${i.observacion.observacionId}:${i.observacion.version}` : datos.version}`;
  const claveDe = (firma: string) => { if (clave.current?.firma !== firma) clave.current = { firma, valor: claveIdempotencia() }; return clave.current.valor; };

  const abrir = (i: Intencion) => { setFallo(undefined); setTexto(''); setErrorDeTexto(undefined); setIntencion(i); };
  const cerrar = () => { if (enviando) return; setIntencion(undefined); setFallo(undefined); };
  const terminar = (accion: AccionDeSeguimiento, cambioDeEstado: boolean) => {
    clave.current = undefined; setIntencion(undefined); setAviso(resultadoDeSeguimiento[accion]); setIntento(n => n + 1);
    if (cambioDeEstado) alCambiarEstado?.();
  };
  async function confirmar(i: Intencion) {
    if (enviando) return;
    if (i.tipo === 'ATENDER_OBSERVACION') { const e = validarTexto(texto, 'respuesta'); setErrorDeTexto(e); if (e) return; }
    setEnviando(true); setFallo(undefined);
    try {
      const k = claveDe(firmaDe(i));
      if (i.tipo === 'SOLICITAR_CIERRE') await api.solicitarCierre(contratacionId, datos!.version, k);
      else if (i.tipo === 'DAR_CONFORMIDAD') await api.darConformidad(contratacionId, datos!.version, k);
      else if (i.tipo === 'ATENDER_OBSERVACION') await api.atender(contratacionId, i.observacion.observacionId, i.observacion.version, texto, k);
      else await api.resolver(contratacionId, i.observacion.observacionId, i.observacion.version, k);
      terminar(i.tipo, i.tipo === 'SOLICITAR_CIERRE' || i.tipo === 'DAR_CONFORMIDAD');
    } catch (e) {
      const f = falloDeSeguimiento(e);
      if (f.recargar) clave.current = undefined;
      setFallo(f);
    } finally { setEnviando(false); }
  }
  async function observar() {
    if (enviando) return;
    const e = validarTexto(nueva, 'observación'); setErrorDeNueva(e); setFalloDeNueva(undefined); if (e) return;
    setEnviando(true);
    try {
      await api.observar(contratacionId, nueva, claveDe(`OBSERVAR:${nueva}:${datos!.version}`));
      clave.current = undefined; setNueva(''); setAviso(resultadoDeSeguimiento.REGISTRAR_OBSERVACION); setPagina(1); setIntento(n => n + 1);
    } catch (err) {
      const f = falloDeSeguimiento(err);
      if (f.recargar) clave.current = undefined;
      setFalloDeNueva(f);
    } finally { setEnviando(false); }
  }

  const puedeObservar = acciones.includes('REGISTRAR_OBSERVACION');
  const informe: Record<Intencion['tipo'], { titulo: string; lineas: string[]; boton: string; peligro?: boolean }> = {
    SOLICITAR_CIERRE: { titulo: 'Solicitar el cierre', lineas: ['Indicas que terminaste el trabajo. El cliente lo revisará y podrá registrar observaciones o dar su conformidad. Mientras tanto no podrás volver atrás ni cerrar por tu cuenta.'], boton: 'Sí, solicitar el cierre' },
    DAR_CONFORMIDAD: { titulo: 'Dar la conformidad', lineas: textoDeConformidad(datos), boton: 'Sí, dar mi conformidad', peligro: true },
    ATENDER_OBSERVACION: { titulo: `Responder la observación ${intencion && 'observacion' in intencion ? intencion.observacion.numero : ''}`, lineas: ['Tu respuesta no se puede editar después. El cliente la revisará y decidirá si la da por resuelta.'], boton: 'Enviar respuesta' },
    RESOLVER_OBSERVACION: { titulo: `Resolver la observación ${intencion && 'observacion' in intencion ? intencion.observacion.numero : ''}`, lineas: ['Marcas la observación como resuelta. Su historial se conserva y no se puede reabrir; si algo sigue pendiente, registra una observación nueva.'], boton: 'Sí, marcar como resuelta' },
  };
  const actual = intencion ? informe[intencion.tipo] : undefined;

  return <section className="sol-panel seg-seccion" aria-labelledby={titulo}>
    <h2 id={titulo}>Seguimiento y cierre</h2>
    <p className="sol-solo-lectores" role="status" aria-live="polite">{aviso}</p>
    {aviso && <p className="aviso" aria-hidden="true">{aviso}</p>}
    <p>{explicacionDeSeguimiento(datos.estado, rol, resumen)}</p>
    {resumen.cierreSolicitadoEn && <p className="sol-suave">Cierre solicitado el <time dateTime={resumen.cierreSolicitadoEn}>{fechaHoraLima(resumen.cierreSolicitadoEn)}</time>
      {resumen.finalizadaEn && <> · finalizada el <time dateTime={resumen.finalizadaEn}>{fechaHoraLima(resumen.finalizadaEn)}</time></>}</p>}
    {datos.estado !== 'CONFIRMADA' && <dl className="seg-resumen" aria-label="Resumen de observaciones">
      <div><dt>Abiertas</dt><dd>{resumen.abiertas}</dd></div><div><dt>Atendidas</dt><dd>{resumen.atendidas}</dd></div>
      <div><dt>Resueltas</dt><dd>{resumen.resueltas}</dd></div><div><dt>Total</dt><dd>{resumen.total}</dd></div>
    </dl>}

    {(acciones.includes('SOLICITAR_CIERRE') || acciones.includes('DAR_CONFORMIDAD')) && <div className="sol-acciones seg-acciones" role="group" aria-label="Acciones del cierre">
      {acciones.includes('SOLICITAR_CIERRE') && <button type="button" className="boton" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'SOLICITAR_CIERRE' })}>{etiquetasAccionSeguimiento.SOLICITAR_CIERRE}</button>}
      {acciones.includes('DAR_CONFORMIDAD') && <button type="button" className="boton" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'DAR_CONFORMIDAD' })}>{etiquetasAccionSeguimiento.DAR_CONFORMIDAD}</button>}
    </div>}
    {rol === 'CLIENTE' && datos.estado === 'CIERRE_SOLICITADO' && !acciones.includes('DAR_CONFORMIDAD') && resumen.abiertas > 0 &&
      <p className="seg-bloqueo" role="note">Para dar tu conformidad, el prestador debe atender primero las observaciones abiertas.</p>}

    {puedeObservar && <form className="seg-formulario" onSubmit={e => { e.preventDefault(); void observar(); }} aria-label="Registrar una observación" noValidate>
      <h3>Registrar una observación</h3>
      <CampoDeTexto etiqueta="¿Qué falta o qué debe corregirse?" ayuda="Describe con claridad qué observas del trabajo. No incluyas teléfonos ni correos." valor={nueva}
        alCambiar={v => { setNueva(v); if (errorDeNueva) setErrorDeNueva(undefined); }} error={errorDeNueva} enviando={enviando} />
      {falloDeNueva && <div role="alert" className="ctr-error"><p className="error">{falloDeNueva.mensaje}</p>
        {falloDeNueva.recargar && <button type="button" className="boton boton-secundario" onClick={() => { setFalloDeNueva(undefined); recargar(); }}>Volver a cargar</button>}</div>}
      <div className="sol-acciones"><button type="submit" className="boton boton-secundario" disabled={enviando} aria-disabled={enviando}>{enviando && !intencion ? 'Enviando…' : etiquetasAccionSeguimiento.REGISTRAR_OBSERVACION}</button></div>
    </form>}

    {datos.total > 0 && <>
      <h3>Observaciones</h3>
      <ol className="seg-lista" aria-label="Observaciones de la contratación">
        {datos.elementos.map(o => <TarjetaDeObservacion key={o.observacionId} o={o} rol={rol} acciones={acciones} abrir={abrir} />)}
      </ol>
      {paginas > 1 && <nav className="sol-paginacion" aria-label="Paginación de las observaciones">
        <button type="button" className="boton boton-secundario" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
        <span>Página {pagina} de {paginas}</span>
        <button type="button" className="boton boton-secundario" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
      </nav>}
    </>}
    {datos.total === 0 && datos.estado !== 'CONFIRMADA' && <p className="sol-suave">Todavía no hay observaciones.</p>}
    {error && <div role="alert"><p className="error">{error}</p><button type="button" className="boton boton-secundario" onClick={recargar}>Reintentar</button></div>}

    {intencion && actual && <Dialogo titulo={actual.titulo} alCerrar={cerrar} ocupado={enviando}>
      {actual.lineas.map(l => <p key={l}>{l}</p>)}
      {intencion.tipo === 'ATENDER_OBSERVACION' && <>
        <p className="sol-texto seg-cita"><span className="sol-suave">Observación {intencion.observacion.numero}: </span>{intencion.observacion.texto}</p>
        <CampoDeTexto etiqueta="Tu respuesta" ayuda="Cuenta qué corregiste o por qué no corresponde." valor={texto} alCambiar={v => { setTexto(v); if (errorDeTexto) setErrorDeTexto(undefined); }} error={errorDeTexto} enviando={enviando} autoFoco />
      </>}
      {fallo && <div role="alert" className="ctr-error"><p className="error">{fallo.mensaje}</p>
        {fallo.recargar && <button type="button" className="boton boton-secundario" onClick={() => { setIntencion(undefined); setFallo(undefined); recargar(); alCambiarEstado?.(); }}>Volver a cargar</button>}</div>}
      <div className="sol-acciones ctr-botones">
        <button type="button" className="boton" onClick={() => void confirmar(intencion)} disabled={enviando} aria-disabled={enviando}>{enviando ? 'Enviando…' : actual.boton}</button>
        <button type="button" className="boton boton-secundario" onClick={cerrar} disabled={enviando}>Volver</button>
      </div>
    </Dialogo>}
  </section>;
}
