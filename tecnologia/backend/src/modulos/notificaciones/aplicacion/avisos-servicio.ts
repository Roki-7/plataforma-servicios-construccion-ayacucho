import type { Idempotencia002, ResultadoIdempotente } from '../../../compartido/aplicacion/idempotencia.js';
import { conReintentoDeConcurrencia } from '../../../compartido/aplicacion/reintento-concurrencia.js';
import type { ValorJson } from '../../../compartido/aplicacion/transaccion.js';
import { datosInvalidos, ErrorAplicacion } from '../../../compartido/dominio/errores.js';
import { uuidEnMinusculas } from '../../../compartido/dominio/identificadores.js';
import type { PlazosDeRespuesta } from '../api-publica.js';
import { catalogoAvisos, enlaceDe } from '../dominio/catalogo-avisos.js';
import { codificarCursor, decodificarCursor } from './cursor.js';
import type { FilaDeAviso, RepositorioAvisos } from './puertos/avisos.js';

export interface AvisoVista {
  readonly avisoId: string; readonly tipo: string; readonly familia: string; readonly titulo: string; readonly mensaje: string; readonly creadoEn: string;
  readonly leido: boolean; readonly leidoEn: string | null; readonly enlace: string; readonly requiereRespuesta: { readonly venceEn: string } | null;
}
export interface IdentidadesDeAvisos { exigir(token: string): Promise<{ readonly cuentaId: string }> }
export interface ActorDeAvisos { readonly token: string; readonly cuentaId: string }
export interface DependenciasDeAvisos {
  readonly repositorio: RepositorioAvisos; readonly plazos: PlazosDeRespuesta; readonly idempotencia: Idempotencia002; readonly identidades: IdentidadesDeAvisos;
  readonly traducirEscritura: <T>(trabajo: () => Promise<T>) => Promise<T>; readonly ahora?: () => Date;
}
const recursoNoDisponible = () => new ErrorAplicacion(404, 'RECURSO_NO_DISPONIBLE', 'El recurso no está disponible.');
const esUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const topeDeContador = 1000;
export const maximoPrioritarios = 20;
const candidatosPrioritarios = 100;

/** Casos de uso de la bandeja (FR-601 a FR-606). Todo se filtra por la cuenta autenticada; el estado de entrega por correo no se expone (FR-619). */
export class AvisosServicio {
  constructor(private readonly d: DependenciasDeAvisos) {}
  private ahora(): Date { return this.d.ahora?.() ?? new Date(); }

  private vista(f: FilaDeAviso, plazos: ReadonlyMap<string, Date>): AvisoVista {
    const e = catalogoAvisos[f.tipo]; const vence = f.tipo === 'SELECCION_RECIBIDA' && f.contratacionId ? plazos.get(f.contratacionId.toLowerCase()) : undefined;
    return { avisoId: f.id, tipo: f.tipo, familia: e.familia, titulo: e.titulo, mensaje: e.mensaje, creadoEn: f.creadoEn.toISOString(), leido: f.leidoEn !== null,
      leidoEn: f.leidoEn?.toISOString() ?? null, enlace: enlaceDe(f.tipo, { solicitudId: f.solicitudId, contratacionId: f.contratacionId }),
      requiereRespuesta: vence ? { venceEn: vence.toISOString() } : null };
  }
  private async plazosDe(cuentaId: string, filas: readonly FilaDeAviso[]): Promise<ReadonlyMap<string, Date>> {
    const ids = [...new Set(filas.filter(f => f.tipo === 'SELECCION_RECIBIDA' && f.contratacionId).map(f => f.contratacionId!.toLowerCase()))];
    return ids.length === 0 ? new Map() : this.d.plazos.abiertosPara(cuentaId, ids);
  }

  async listar(actor: ActorDeAvisos, consulta: { filtro?: string; limite?: number; cursor?: string }): Promise<{ avisos: AvisoVista[]; siguienteCursor: string | null }> {
    const filtro = consulta.filtro ?? 'TODOS'; const limite = consulta.limite ?? 20;
    if (filtro !== 'TODOS' && filtro !== 'NO_LEIDOS') throw datosInvalidos('Parámetro de consulta no válido.');
    if (!Number.isSafeInteger(limite) || limite < 1 || limite > 50) throw datosInvalidos('Parámetro de consulta no válido.');
    const despues = consulta.cursor === undefined ? undefined : decodificarCursor(consulta.cursor);
    const pagina = await this.d.repositorio.listar(actor.cuentaId, { filtro, limite, ...(despues ? { despuesDe: despues } : {}) });
    const plazos = await this.plazosDe(actor.cuentaId, pagina.filas);
    const ultima = pagina.filas.at(-1);
    return { avisos: pagina.filas.map(f => this.vista(f, plazos)), siguienteCursor: pagina.hayMas && ultima ? codificarCursor(ultima.creadoEnMicros, ultima.id) : null };
  }

  async resumir(actor: ActorDeAvisos): Promise<{ noLeidos: number; requierenRespuesta: AvisoVista[] }> {
    const noLeidos = await this.d.repositorio.contarNoLeidos(actor.cuentaId, topeDeContador);
    // Se parte de los avisos de selección MÁS RECIENTES y se consulta el plazo solo de esos contratos: así un prestador con muchas selecciones abiertas siempre ve las nuevas.
    const candidatos = await this.d.repositorio.prioritarios(actor.cuentaId, candidatosPrioritarios);
    const ids = candidatos.flatMap(f => f.contratacionId === null ? [] : [f.contratacionId.toLowerCase()]);
    const abiertos = ids.length === 0 ? new Map<string, Date>() : await this.d.plazos.abiertosPara(actor.cuentaId, ids);
    const filas = candidatos.filter(f => f.contratacionId !== null && abiertos.has(f.contratacionId.toLowerCase())).slice(0, maximoPrioritarios);
    return { noLeidos, requierenRespuesta: filas.map(f => this.vista(f, abiertos)) };
  }

  /** Idempotente: repetirlo devuelve el aviso con su fecha de lectura original. Un aviso ajeno es indistinguible de uno inexistente. */
  async marcarLeido(actor: ActorDeAvisos, clave: string, avisoId: string, cuerpo: unknown): Promise<ResultadoIdempotente> {
    if (!esUuid(avisoId)) throw recursoNoDisponible();
    if (typeof cuerpo !== 'object' || cuerpo === null || Object.keys(cuerpo).length !== 1 || (cuerpo as { leido?: unknown }).leido !== true) throw datosInvalidos('Revise los datos enviados.');
    const cuentaId = (await this.d.identidades.exigir(actor.token)).cuentaId; const id = uuidEnMinusculas(avisoId);
    return conReintentoDeConcurrencia(() => this.d.idempotencia.ejecutar002({
      actor: cuentaId, metodo: 'PATCH', rutaLogica: '/avisos/{avisoId}', clave, ids: { avisoId: id }, cuerpo: { leido: true } as ValorJson, autorizar: async () => cuentaId,
    }, async tx => this.d.traducirEscritura(async () => {
      const fila = await this.d.repositorio.marcarLeido(cuentaId, id, this.ahora(), tx);
      if (!fila) throw recursoNoDisponible();
      return { http: 200, cuerpo: this.vista(fila, await this.plazosDe(cuentaId, [fila])) as unknown as ValorJson };
    })));
  }
}
