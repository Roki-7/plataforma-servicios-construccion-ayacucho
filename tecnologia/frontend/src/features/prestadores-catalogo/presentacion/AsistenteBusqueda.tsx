import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import './estilos-007.css';
import {
  avisoInterpretacion, datosARetirar007, descripcionLocalValida, esAsistenciaNoOfrecida, nombreAlternativa, plazoGesto007, textosAsistencia, tipoAlternativa, type AsistenciaWeb, type AvisoAsistencia,
} from '../aplicacion/asistencia.js';
import { maximoDescripcion007, type Alternativa007 } from '../modelos/asistencia-007.js';

/** Situación de la cuenta respecto de la asistencia. Solo el perfil cliente puede pedir sugerencias; la búsqueda manual es pública. */
export type AccesoAsistencia = 'cliente' | 'sin-sesion' | 'sin-perfil' | 'comprobando' | 'error-perfil';

type Fase =
  | { readonly tipo: 'inactiva' }
  | { readonly tipo: 'esperando' }
  | { readonly tipo: 'propuesta'; readonly alternativas: readonly Alternativa007[] }
  | { readonly tipo: 'mensaje'; readonly texto: string }
  | { readonly tipo: 'aviso'; readonly aviso: AvisoAsistencia }
  | { readonly tipo: 'retirada' };

const clave = (a: Alternativa007) => `${a.filtro}:${a.clasificacionId}`;

/**
 * Panel opcional de la búsqueda (FR-701, FR-703). La persona describe el trabajo, pide una sugerencia con un gesto explícito, elige una alternativa
 * del catálogo y la aplica con otro gesto. Nada se consulta antes del gesto, y la propuesta solo cambia la búsqueda al confirmarla.
 *
 * El panel se monta con la sesión vigente como clave: al cerrar sesión o cambiar de cuenta se desmonta, se descartan descripción, propuesta y
 * selección, y se cancela la petición en curso. Una respuesta que llega después de otro gesto, de cambiar la descripción o de volver a los filtros no
 * modifica el estado vigente (CA-IA-08).
 *
 * Degradación (US2): los filtros siguen operables durante la espera. Si no hay respuesta en `plazoMs` desde el gesto (7,5 s, dentro de los 8 s de
 * NFR-706), se cancela la petición, se anuncia la alternativa manual y se descarta la respuesta tardía. Si el servidor confirma que no ofrece la
 * asistencia (D-706B), el panel lo indica una vez y se retira hasta recargar; una pausa o un límite solo muestran el aviso.
 */
export function AsistenteBusqueda({ asistencia, acceso, resumenCriterios, alAplicar, alUsarFiltros, plazoMs = plazoGesto007 }: {
  readonly asistencia: AsistenciaWeb;
  readonly acceso: AccesoAsistencia;
  /** Tipo de resultado, zona y disponibilidad elegidos manualmente, que se combinarán con la alternativa al confirmar. */
  readonly resumenCriterios: string;
  readonly alAplicar: (alternativa: Alternativa007) => void;
  readonly alUsarFiltros: () => void;
  /** Plazo desde el gesto hasta ofrecer la alternativa manual. */
  readonly plazoMs?: number;
}) {
  const id = useId();
  const [descripcion, setDescripcion] = useState('');
  const [fase, setFase] = useState<Fase>({ tipo: 'inactiva' });
  const [seleccion, setSeleccion] = useState('');
  const [faltaSeleccion, setFaltaSeleccion] = useState(false);
  const [errorTexto, setErrorTexto] = useState('');
  // Tras un aviso que pide corregir, el campo queda marcado como inválido hasta que la persona lo edita; la guía sigue visible hasta el nuevo gesto.
  const [porCorregir, setPorCorregir] = useState(false);
  const gesto = useRef(0);
  const enVuelo = useRef<AbortController | undefined>(undefined);
  const textoRef = useRef<HTMLTextAreaElement>(null);
  // Retirada en una visita anterior: no se vuelve a mostrar hasta recargar.
  const [oculto] = useState(() => asistencia.retirada);

  /** Invalida el gesto vigente: la respuesta pendiente, si llega, ya no se aplica. */
  function invalidar() { gesto.current++; enVuelo.current?.abort(); enVuelo.current = undefined; }
  useEffect(() => () => invalidar(), []);

  async function pedir(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // En espera el botón queda `aria-disabled` (conserva el foco del teclado): un segundo envío no inicia otro gesto.
    if (fase.tipo === 'esperando') return;
    const texto = descripcion.trim();
    if (!descripcionLocalValida(descripcion)) { setErrorTexto(textosAsistencia.descripcionInvalida); textoRef.current?.focus(); return; }
    setErrorTexto(''); setPorCorregir(false);
    invalidar();
    const mio = ++gesto.current; const control = new AbortController(); enVuelo.current = control;
    setFase({ tipo: 'esperando' }); setSeleccion(''); setFaltaSeleccion(false);
    const plazo = window.setTimeout(() => {
      if (mio !== gesto.current) return;
      invalidar();
      setFase({ tipo: 'aviso', aviso: { texto: textosAsistencia.plazo, accion: 'filtros' } });
    }, plazoMs);
    try {
      const r = await asistencia.interpretar(texto, control.signal);
      if (mio !== gesto.current) return;
      if (r.estado === 'PROPUESTA') {
        setFase({ tipo: 'propuesta', alternativas: r.alternativas });
        setSeleccion(r.alternativas.length === 1 ? clave(r.alternativas[0]!) : '');
      } else setFase({ tipo: 'mensaje', texto: r.mensaje });
    } catch (e) {
      if (mio !== gesto.current) return;
      if (esAsistenciaNoOfrecida(e)) { asistencia.retirar(); setFase({ tipo: 'retirada' }); return; }
      const aviso = avisoInterpretacion(e);
      setFase({ tipo: 'aviso', aviso });
      if (aviso.accion === 'corregir') { setPorCorregir(true); textoRef.current?.focus(); }
    } finally { window.clearTimeout(plazo); if (mio === gesto.current) enVuelo.current = undefined; }
  }

  function cambiarDescripcion(valor: string) {
    setDescripcion(valor); setErrorTexto(''); setPorCorregir(false);
    // Cambiar el texto mientras se espera deja sin efecto la sugerencia pendiente; la propuesta ya mostrada se conserva hasta un nuevo gesto.
    if (fase.tipo === 'esperando') { invalidar(); setFase({ tipo: 'inactiva' }); }
  }

  function aplicar() {
    if (fase.tipo !== 'propuesta') return;
    const elegida = fase.alternativas.find(a => clave(a) === seleccion);
    if (!elegida) { setFaltaSeleccion(true); return; }
    // Una selección por consulta: tras confirmarla, la propuesta se retira y otra elección requiere una nueva sugerencia.
    invalidar(); setFase({ tipo: 'inactiva' }); setSeleccion(''); setFaltaSeleccion(false);
    alAplicar(elegida);
  }

  function usarFiltros() { invalidar(); setFase({ tipo: 'inactiva' }); setSeleccion(''); setFaltaSeleccion(false); alUsarFiltros(); }

  const titulo = `${id}-titulo`;
  if (oculto) return null;
  if (fase.tipo === 'retirada') {
    return <section className="p007-asistente p007-asistente-cerrado" aria-labelledby={titulo}>
      <div className="p007-cabecera"><h3 id={titulo}>Describa lo que necesita</h3></div>
      <p className="p002-ayuda" role="status">{textosAsistencia.noOfrecida}</p>
    </section>;
  }
  if (acceso !== 'cliente') {
    return <section className="p007-asistente p007-asistente-cerrado" aria-labelledby={titulo}>
      <div className="p007-cabecera"><h3 id={titulo}>Describa lo que necesita</h3><span className="p007-opcional">Opcional</span></div>
      {acceso === 'comprobando' ? <p className="p002-ayuda" role="status">Comprobando su perfil…</p>
        : acceso === 'error-perfil' ? <p className="p002-ayuda">No fue posible comprobar su perfil. Puede seguir usando los filtros de búsqueda.</p>
        : acceso === 'sin-perfil' ? <p className="p002-ayuda">La sugerencia de clasificación está disponible para cuentas con perfil cliente. <a href="/habilitar-perfil">Habilitar perfil cliente</a></p>
        : <p className="p002-ayuda">Inicie sesión con su perfil cliente para describir el trabajo y recibir una sugerencia de clasificación. <a href="/acceso">Iniciar sesión</a></p>}
    </section>;
  }

  const esperando = fase.tipo === 'esperando';
  const corregir = fase.tipo === 'aviso' && fase.aviso.accion === 'corregir';
  const descritoPor = [`${id}-aviso`, `${id}-contador`, errorTexto ? `${id}-error` : '', corregir ? `${id}-correccion` : ''].filter(Boolean).join(' ');
  const restantes = maximoDescripcion007 - [...descripcion].length;
  return <section className="p007-asistente" aria-labelledby={titulo}>
    <div className="p007-cabecera"><h3 id={titulo}>Describa lo que necesita</h3><span className="p007-opcional">Opcional</span></div>
    <p className="p002-ayuda">Cuente con sus palabras qué trabajo de construcción, reparación o mantenimiento busca. Le sugeriremos una clasificación del catálogo; la búsqueda solo cambia cuando usted la aplica.</p>
    <form noValidate className="p007-formulario" aria-label="Sugerencia de clasificación" aria-busy={esperando} onSubmit={e => { void pedir(e); }}>
      <div className="p002-grupo-campo">
        <label className="p002-campo" htmlFor={`${id}-descripcion`}>Descripción del trabajo</label>
        <textarea id={`${id}-descripcion`} ref={textoRef} value={descripcion} maxLength={maximoDescripcion007} rows={3}
          aria-describedby={descritoPor} aria-invalid={errorTexto || (corregir && porCorregir) ? true : undefined}
          placeholder="Por ejemplo: se malogró el tomacorriente de la cocina y salta la llave" onChange={e => cambiarDescripcion(e.target.value)} />
        <p id={`${id}-contador`} className="p007-contador" aria-live="off">{restantes} caracteres disponibles</p>
        {errorTexto && <p id={`${id}-error`} className="error">{errorTexto}</p>}
      </div>
      <p id={`${id}-aviso`} className="p007-aviso-envio">{textosAsistencia.avisoEnvio}</p>
      <div className="p007-acciones">
        <button type="submit" className="boton boton-primario" aria-disabled={esperando}>{esperando ? 'Preparando sugerencia…' : 'Sugerir clasificación'}</button>
        <button type="button" className="boton boton-secundario" onClick={usarFiltros}>Usar los filtros</button>
      </div>
    </form>

    <div className="p007-estado" role="status" aria-live="polite">
      {esperando && <p className="p002-cargando">Preparando una sugerencia. Mientras tanto, puede seguir usando los filtros.</p>}
      {fase.tipo === 'mensaje' && <p className="p007-nota">{fase.texto}</p>}
      {fase.tipo === 'propuesta' && <p className="p007-anuncio">{fase.alternativas.length === 1 ? 'Hay una clasificación sugerida.' : `Hay ${fase.alternativas.length} clasificaciones sugeridas. Elija una.`}</p>}
    </div>
    {fase.tipo === 'aviso' && (fase.aviso.guia === 'privacidad'
      ? <div role="alert" id={`${id}-correccion`} className="p002-mensaje p007-aviso p007-guia">
        <p>{fase.aviso.texto}</p>
        <p className="p007-guia-titulo">No incluya:</p>
        <ul className="p007-guia-lista">{datosARetirar007.map(d => <li key={d}>{d}</li>)}</ul>
        <p>{textosAsistencia.ejemploCorreccion}</p>
      </div>
      : <p role="alert" id={`${id}-correccion`} className="p002-mensaje p007-aviso">{fase.aviso.texto}</p>)}

    {fase.tipo === 'propuesta' && <div className="p007-propuesta">
      <fieldset className="p002-opciones" aria-describedby={faltaSeleccion ? `${id}-falta` : undefined}>
        <legend>Clasificación sugerida</legend>
        <div className="p007-alternativas">
          {fase.alternativas.map(a => <label key={clave(a)} className="p002-chip p007-alternativa">
            <input type="radio" name={`${id}-alternativa`} value={clave(a)} checked={seleccion === clave(a)} onChange={() => { setSeleccion(clave(a)); setFaltaSeleccion(false); }} />
            <span className="p007-alternativa-texto"><span className="p007-alternativa-nombre">{nombreAlternativa(a)}</span><span className="p007-alternativa-tipo">{tipoAlternativa(a)}</span></span>
          </label>)}
        </div>
        {faltaSeleccion && <p id={`${id}-falta`} className="error">Elija una de las clasificaciones sugeridas.</p>}
      </fieldset>
      <p className="p007-resumen">Se combinará con: {resumenCriterios}.</p>
      <div className="p007-acciones">
        <button type="button" className="boton boton-acento" onClick={aplicar}>Aplicar a la búsqueda</button>
      </div>
    </div>}
  </section>;
}
