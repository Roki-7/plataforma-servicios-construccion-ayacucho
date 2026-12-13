import { normalizarNombre } from '../dominio/gestion-clasificaciones.js';
import type { Alternativa007, CatalogoVigente007, ClasificacionVigente007, Descriptor007, ResolverClasificaciones007 } from './puertos/asistencia-ia.js';

/** Máximo de alternativas que se muestran por propuesta (D-702). */
export const maximoAlternativas007 = 3;

const clave = (a: { readonly filtro: string; readonly clasificacionId: string }) => `${a.filtro}:${a.clasificacionId}`;
/**
 * T066 (decisión del PO del 2026-12-11, opción a). Una categoría principal (sin padre) propuesta con `especialidad` se aplica como `categoria`.
 * Así la búsqueda incluye sus subcategorías, como espera quien la elige: el filtro `especialidad` exige esa clasificación exacta en el perfil del
 * prestador. Una subcategoría conserva el filtro propuesto. Solo cambia el tipo de criterio: el identificador, el nombre y la jerarquía son los del
 * catálogo vigente.
 */
export const filtroAplicable007 = (filtro: Descriptor007['filtro'], c: ClasificacionVigente007): Descriptor007['filtro'] =>
  filtro === 'especialidad' && c.categoriaPadreId === null ? 'categoria' : filtro;
const alternativa = (filtro: Descriptor007['filtro'], c: ClasificacionVigente007): Alternativa007 => ({
  filtro: filtroAplicable007(filtro, c), clasificacionId: c.id, nombre: c.nombre, categoriaPadreId: c.categoriaPadreId, nombrePadre: c.nombrePadre,
});

/**
 * D-702. Traduce los descriptores sin autoridad del intérprete a clasificaciones oficiales efectivamente activas. Compara con la normalización de nombres
 * de la 002 y su jerarquía de dos niveles: un nombre presente bajo varios padres (homónimo) solo se acepta si el descriptor indica el padre y este lo
 * desambigua. Descarta lo inexistente, lo inactivo (incluida la inactividad heredada) y lo ambiguo. Devuelve hasta tres alternativas distintas por el par
 * `filtro` y `clasificacionId`, en el orden propuesto. Una categoría principal propuesta como `especialidad` se normaliza a `categoria` (T066)
 * antes de quitar duplicados.
 */
export class ResolverClasificacionesAsistidas implements ResolverClasificaciones007 {
  constructor(private readonly catalogo: CatalogoVigente007) {}

  async resolver(descriptores: readonly Descriptor007[]): Promise<readonly Alternativa007[]> {
    if (descriptores.length === 0) return [];
    const porNombre = new Map<string, ClasificacionVigente007[]>();
    for (const c of await this.catalogo.vigentes()) {
      const k = normalizarNombre(c.nombre);
      porNombre.set(k, [...(porNombre.get(k) ?? []), c]);
    }
    const elegidas = new Map<string, Alternativa007>();
    for (const d of descriptores) {
      let candidatas = porNombre.get(normalizarNombre(d.nombre)) ?? [];
      if (d.padre !== undefined) {
        const padre = normalizarNombre(d.padre);
        candidatas = candidatas.filter(c => c.nombrePadre !== null && normalizarNombre(c.nombrePadre) === padre);
      }
      const [unica, ...otras] = candidatas;
      if (!unica || otras.length > 0) continue;
      const a = alternativa(d.filtro, unica);
      if (!elegidas.has(clave(a))) elegidas.set(clave(a), a);
      if (elegidas.size === maximoAlternativas007) break;
    }
    return [...elegidas.values()];
  }

  async revalidar(alternativas: readonly Alternativa007[]): Promise<readonly Alternativa007[] | null> {
    const vigentes = new Map((await this.catalogo.vigentes()).map(c => [c.id, c] as const));
    const actuales: Alternativa007[] = [];
    for (const a of alternativas) {
      const c = vigentes.get(a.clasificacionId);
      if (!c || c.categoriaPadreId !== a.categoriaPadreId) return null;
      actuales.push(alternativa(a.filtro, c));
    }
    return actuales;
  }
}
