import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MouseEventHandler } from 'react';
import { anuncioDeNuevos, nombreDeCampana, textoDeContador } from '../aplicacion/avisos.js';
import type { EstadoCompartidoDeAvisos } from '../aplicacion/estado-avisos.js';
import './avisos.css';

/**
 * Campana de avisos de la barra superior: enlace a la bandeja con el contador de avisos sin leer. El contador es una ayuda visual (`aria-hidden`): el nombre accesible del enlace
 * ya lo dice con palabras, y un aviso nuevo se anuncia una vez a los lectores de pantalla sin mover el foco ni interrumpir.
 */
export function CampanaDeAvisos({ estado, alNavegar, actual }: { readonly estado: EstadoCompartidoDeAvisos; readonly alNavegar: MouseEventHandler<HTMLAnchorElement>; readonly actual: boolean }) {
  const e = useSyncExternalStore(estado.suscribir, estado.obtener);
  const anterior = useRef<number | undefined>(undefined); const [anuncio, setAnuncio] = useState('');
  useEffect(() => {
    if (!e.cargado) return;
    if (anterior.current !== undefined && e.noLeidos > anterior.current) setAnuncio(anuncioDeNuevos(e.noLeidos - anterior.current));
    anterior.current = e.noLeidos;
  }, [e.cargado, e.noLeidos]);
  const contador = e.cargado ? textoDeContador(e.noLeidos) : '';
  return <>
    <a className="app-campana" href="/avisos" aria-label={e.cargado ? nombreDeCampana(e.noLeidos) : 'Avisos'} aria-current={actual ? 'page' : undefined} onClick={alNavegar} data-sin-leer={e.cargado ? e.noLeidos : undefined}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5Z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
      </svg>
      {contador && <span className="app-campana-contador" aria-hidden="true">{contador}</span>}
    </a>
    {/* Región en vivo sin `role="status"`: las pantallas de las funcionalidades 001 a 005 ya muestran su propio mensaje con ese rol y lo localizan como único de la página. */}
    <span className="sol-solo-lectores" data-anuncio-avisos="" aria-live="polite" aria-atomic="true">{anuncio}</span>
  </>;
}
