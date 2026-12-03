import { useRef, useState } from 'react';
import { claveIdempotencia } from '../../usuarios-acceso/infraestructura/api-usuarios.js';
import { etiquetasTipo, fechaHoraLima, formatoSoles } from '../../solicitudes-cotizaciones/aplicacion/cotizacion.js';
import type { Cotizacion } from '../../solicitudes-cotizaciones/modelos/cotizaciones.js';
import { anticiparFechaLimite, falloDeContratacion, motivosParaNoElegir, textoDeMotivoDeElegibilidadDe, type FalloDeContratacion } from '../aplicacion/contratacion.js';
import type { ApiContrataciones, Contratacion } from '../modelos/contratacion.js';
import { Dialogo } from './Dialogo.js';
import './contrataciones.css';

interface Props {
  readonly api: Pick<ApiContrataciones, 'elegir'>;
  readonly cotizacion: Cotizacion;
  /** Nombre público del prestador (el cliente dueño lo recibe del servidor). */
  readonly prestador: string;
  /** Se llama una vez creada la contratación; la pantalla decide a dónde llevar al cliente. */
  readonly alElegir: (c: Contratacion) => void;
  /** Se llama cuando el servidor indica que lo que se ve ya no es lo vigente: la pantalla vuelve a cargar. */
  readonly alRecargar?: () => void;
  readonly ahora?: () => Date;
}

/**
 * «Elegir esta cotización» (HU12). El cliente revisa un resumen de lo que acepta, ve cuánto tiempo tendrá el prestador para confirmar y lo confirma de forma explícita.
 * Una cotización que no se puede elegir muestra el porqué en lugar de un botón apagado sin explicación. El envío es único: un doble clic o un reintento reutilizan la
 * misma `Idempotency-Key`, de modo que nunca crean dos selecciones. El servidor sigue siendo quien decide: lo que aquí se anticipa es solo una guía.
 */
export function ElegirCotizacion({ api, cotizacion, prestador, alElegir, alRecargar, ahora = () => new Date() }: Props) {
  const [abierto, setAbierto] = useState(false); const [enviando, setEnviando] = useState(false); const [fallo, setFallo] = useState<FalloDeContratacion>();
  const clave = useRef<string | undefined>(undefined); const gatillo = useRef<HTMLButtonElement>(null);
  const motivos = motivosParaNoElegir(cotizacion);
  const v = cotizacion.versionVigente;
  const plazo = anticiparFechaLimite(v.vigenteHasta, ahora());

  if (motivos.length > 0 || !plazo) {
    const razones = motivos.length ? motivos : ['VENCIDA'];
    return <div className="ctr-no-elegible" data-testid="no-elegible">
      <p className="sol-suave"><strong>No se puede elegir ahora.</strong></p>
      <ul className="cot-motivos" aria-label={`Por qué no se puede elegir la cotización de ${prestador}`}>{razones.map(m => <li key={m}>{textoDeMotivoDeElegibilidadDe(m)}</li>)}</ul>
    </div>;
  }

  const cerrar = () => { if (enviando) return; setAbierto(false); setFallo(undefined); clave.current = undefined; };
  async function elegir() {
    if (enviando) return;
    setEnviando(true); setFallo(undefined);
    clave.current ??= claveIdempotencia();
    try {
      const c = await api.elegir(cotizacion.cotizacionId, cotizacion.version, clave.current);
      clave.current = undefined; setAbierto(false); alElegir(c);
    } catch (e) {
      const f = falloDeContratacion(e);
      // Un fallo que el servidor resolvió (409, 422) no se reintenta con la misma clave: la próxima decisión es una intención nueva.
      if (f.recargar || f.motivos.length) clave.current = undefined;
      setFallo(f);
    } finally { setEnviando(false); }
  }

  return <>
    <button ref={gatillo} type="button" className="boton ctr-elegir" onClick={e => { e.currentTarget.focus(); setAbierto(true); }} aria-haspopup="dialog" aria-label={`Elegir la cotización de ${prestador}`}>Elegir esta cotización</button>
    {abierto && <Dialogo titulo={`Elegir la cotización de ${prestador}`} alCerrar={cerrar} ocupado={enviando}>
      <p>Revisa lo que aceptas. El prestador deberá confirmarlo; hasta entonces no hay contrato y puedes retirar tu elección.</p>
      <dl className="cot-campos ctr-resumen" aria-label="Resumen de la cotización">
        <div><dt>Tipo</dt><dd>{etiquetasTipo[v.tipo]}</dd></div>
        <div><dt>Precio</dt><dd>{v.precioCentimos === undefined ? 'No indicado' : formatoSoles(v.precioCentimos)}</dd></div>
        <div><dt>Plazo de ejecución</dt><dd>{v.plazoDias === undefined ? 'No indicado' : `${v.plazoDias} ${v.plazoDias === 1 ? 'día' : 'días'}`}</dd></div>
        <div><dt>Condiciones de pago</dt><dd className="sol-texto">{v.condicionesPago ?? 'No indicado'}</dd></div>
        <div className="cot-campo-largo"><dt>Alcance</dt><dd className="sol-texto">{v.alcance}</dd></div>
      </dl>
      <p className="ctr-plazo" role="note">
        El prestador tendrá hasta el <strong>{fechaHoraLima(plazo.limite.toISOString())}</strong> para confirmar
        {plazo.porVigencia ? ' (la cotización vale hasta entonces).' : ' (24 horas).'} Si no responde, la selección vence y puedes elegir otra cotización.
      </p>
      {fallo && <div role="alert" className="ctr-error"><p className="error">{fallo.mensaje}</p>
        {fallo.motivos.length > 0 && <ul className="cot-motivos">{fallo.motivos.map(m => <li key={m}>{textoDeMotivoDeElegibilidadDe(m)}</li>)}</ul>}
        {fallo.recargar && alRecargar && <button type="button" className="boton boton-secundario" onClick={() => { setAbierto(false); setFallo(undefined); alRecargar(); }}>Volver a cargar</button>}</div>}
      <div className="sol-acciones ctr-botones">
        <button type="button" className="boton" onClick={() => void elegir()} disabled={enviando} aria-disabled={enviando}>{enviando ? 'Enviando…' : 'Elegir y pedir confirmación'}</button>
        <button type="button" className="boton boton-secundario" onClick={cerrar} disabled={enviando}>Cancelar</button>
      </div>
    </Dialogo>}
  </>;
}
