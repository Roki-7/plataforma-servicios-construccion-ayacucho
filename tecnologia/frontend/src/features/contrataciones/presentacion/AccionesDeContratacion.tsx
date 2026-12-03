import { useRef, useState } from 'react';
import { claveIdempotencia } from '../../usuarios-acceso/infraestructura/api-usuarios.js';
import { fechaHoraLima } from '../../solicitudes-cotizaciones/aplicacion/cotizacion.js';
import { etiquetasAccion, falloDeContratacion, tiempoRestante, type FalloDeContratacion } from '../aplicacion/contratacion.js';
import type { AccionDeContratacion, ApiContrataciones, Contratacion } from '../modelos/contratacion.js';
import { Dialogo } from './Dialogo.js';
import './contrataciones.css';

const metodoDe = { CONFIRMAR: 'confirmar', RECHAZAR: 'rechazar', RETIRAR: 'retirar' } as const;
const consecuencias: Record<AccionDeContratacion, { titulo: (c: Contratacion) => string; texto: (c: Contratacion) => string; boton: string }> = {
  CONFIRMAR: {
    titulo: () => 'Confirmar la contratación',
    texto: c => `Al confirmar aceptas los términos de la cotización tal como el cliente los revisó. La solicitud quedará contratada y las demás cotizaciones, no seleccionadas. Puedes responder hasta el ${fechaHoraLima(c.fechaLimite)}.`,
    boton: 'Sí, confirmar',
  },
  RECHAZAR: {
    titulo: () => 'Rechazar la selección',
    texto: () => 'Al rechazar, el cliente podrá elegir otra cotización. Tu cotización seguirá vigente y podrá volver a elegirse mientras no venza.',
    boton: 'Sí, rechazar',
  },
  RETIRAR: {
    titulo: () => 'Retirar la selección',
    texto: () => 'Al retirar tu elección, el prestador deja de tener una selección pendiente y tu solicitud sigue abierta. Podrás elegir esta u otra cotización.',
    boton: 'Sí, retirar la selección',
  },
};

interface Props {
  readonly api: Pick<ApiContrataciones, 'confirmar' | 'rechazar' | 'retirar'>;
  readonly contratacion: Contratacion;
  /** Se llama con la contratación ya resuelta, para que la pantalla muestre el resultado. */
  readonly alResolver: (c: Contratacion, accion: AccionDeContratacion) => void;
  readonly alRecargar?: () => void;
  readonly ahora?: () => Date;
}

/**
 * Acciones que el servidor permite ahora a quien consulta (`acciones`): confirmar y rechazar para el prestador, retirar para el cliente. Cada una pide una confirmación
 * explícita con sus consecuencias. La `Idempotency-Key` se conserva mientras se reintenta la misma intención sobre la misma versión, así que un doble clic o un reintento
 * tras un corte no resuelven dos veces. La pantalla nunca decide por su cuenta: si la hora o el estado cambiaron, el servidor responde y se explica.
 */
export function AccionesDeContratacion({ api, contratacion, alResolver, alRecargar, ahora = () => new Date() }: Props) {
  const [accion, setAccion] = useState<AccionDeContratacion>(); const [enviando, setEnviando] = useState(false); const [fallo, setFallo] = useState<FalloDeContratacion>();
  const clave = useRef<{ accion: AccionDeContratacion; version: number; valor: string } | undefined>(undefined);
  if (contratacion.acciones.length === 0) return null;

  const cerrar = () => { if (enviando) return; setAccion(undefined); setFallo(undefined); };
  async function ejecutar(a: AccionDeContratacion) {
    if (enviando) return;
    setEnviando(true); setFallo(undefined);
    if (clave.current?.accion !== a || clave.current.version !== contratacion.version) clave.current = { accion: a, version: contratacion.version, valor: claveIdempotencia() };
    try {
      const resuelta = await api[metodoDe[a]](contratacion.contratacionId, contratacion.version, clave.current.valor);
      clave.current = undefined; setAccion(undefined); alResolver(resuelta, a);
    } catch (e) {
      const f = falloDeContratacion(e);
      if (f.recargar) clave.current = undefined;
      setFallo(f);
    } finally { setEnviando(false); }
  }
  const aviso = accion ? consecuencias[accion] : undefined;
  return <>
    <div className="sol-acciones ctr-acciones" role="group" aria-label="Acciones de la contratación">
      {contratacion.acciones.map(a => <button key={a} type="button" className={a === 'CONFIRMAR' ? 'boton' : 'boton boton-secundario'} onClick={e => { e.currentTarget.focus(); setFallo(undefined); setAccion(a); }} aria-haspopup="dialog">{etiquetasAccion[a]}</button>)}
    </div>
    {accion && aviso && <Dialogo titulo={aviso.titulo(contratacion)} alCerrar={cerrar} ocupado={enviando}>
      <p>{aviso.texto(contratacion)}</p>
      {accion !== 'RETIRAR' && <p className="sol-suave">Quedan {tiempoRestante(contratacion.fechaLimite, ahora())} para responder.</p>}
      {fallo && <div role="alert" className="ctr-error"><p className="error">{fallo.mensaje}</p>
        {fallo.recargar && alRecargar && <button type="button" className="boton boton-secundario" onClick={() => { setAccion(undefined); setFallo(undefined); alRecargar(); }}>Volver a cargar</button>}</div>}
      <div className="sol-acciones ctr-botones">
        <button type="button" className={accion === 'CONFIRMAR' ? 'boton' : 'boton boton-peligro'} onClick={() => void ejecutar(accion)} disabled={enviando} aria-disabled={enviando}>{enviando ? 'Enviando…' : aviso.boton}</button>
        <button type="button" className="boton boton-secundario" onClick={cerrar} disabled={enviando}>Volver</button>
      </div>
    </Dialogo>}
  </>;
}
