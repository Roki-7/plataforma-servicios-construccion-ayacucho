import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { KeyboardEvent, ReactNode } from 'react';

const enfocables = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface Props {
  readonly titulo: string;
  readonly alCerrar: () => void;
  /** Mientras es `true` no se puede cerrar: hay una operación en curso y cerrarla ocultaría su resultado. */
  readonly ocupado?: boolean;
  readonly children: ReactNode;
}

/**
 * Diálogo modal accesible: el foco entra al título, se queda dentro (Tab y Mayús+Tab dan la vuelta), Escape y el fondo cierran salvo que haya una operación en curso,
 * y al cerrar el foco vuelve al elemento que lo abrió. El contenido principal queda inerte (sin foco ni lectura) mientras está abierto.
 */
export function Dialogo({ titulo, alCerrar, ocupado = false, children }: Props) {
  const idTitulo = useId(); const caja = useRef<HTMLDivElement>(null); const origen = useRef<Element | null>(null);
  useEffect(() => {
    origen.current = document.activeElement;
    const principal = document.getElementById('contenido'); const anterior = principal?.getAttribute('inert') ?? null;
    principal?.setAttribute('inert', '');
    caja.current?.querySelector<HTMLElement>('[data-foco-inicial]')?.focus();
    return () => {
      if (principal) { if (anterior === null) principal.removeAttribute('inert'); else principal.setAttribute('inert', anterior); }
      if (origen.current instanceof HTMLElement && origen.current.isConnected) origen.current.focus();
    };
  }, []);
  function alTeclear(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') { e.stopPropagation(); if (!ocupado) alCerrar(); return; }
    if (e.key !== 'Tab' || !caja.current) return;
    const lista = [...caja.current.querySelectorAll<HTMLElement>(enfocables)].filter(el => !el.hasAttribute('hidden'));
    if (lista.length === 0) { e.preventDefault(); return; }
    const primero = lista[0]!; const ultimo = lista[lista.length - 1]!; const activo = document.activeElement;
    if (e.shiftKey && (activo === primero || !lista.includes(activo as HTMLElement))) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && activo === ultimo) { e.preventDefault(); primero.focus(); }
  }
  // Se dibuja en el cuerpo del documento, fuera de #contenido: así el resto de la página puede quedar inerte sin inutilizar el propio diálogo.
  return createPortal(<div className="dlg-fondo" onMouseDown={e => { if (e.target === e.currentTarget && !ocupado) alCerrar(); }}>
    <div ref={caja} className="dlg-caja" role="dialog" aria-modal="true" aria-labelledby={idTitulo} aria-busy={ocupado} onKeyDown={alTeclear}>
      <h2 id={idTitulo} className="dlg-titulo" tabIndex={-1} data-foco-inicial>{titulo}</h2>
      {children}
    </div>
  </div>, document.body);
}
