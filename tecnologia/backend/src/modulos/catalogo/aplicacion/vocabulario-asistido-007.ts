import { normalizarNombre } from '../dominio/gestion-clasificaciones.js';
import type { CandidataVocabulario007, ClasificacionVigente007, Descriptor007 } from './puertos/asistencia-ia.js';
import { cotaAdmitida007 } from './validar-descripcion-asistida.js';

/**
 * Decisión I-4, opción A (2026-12-10). El intérprete solo puede proponer valores de una lista cerrada construida con el catálogo vigente.
 *
 * Política de selección, sin llamadas y con la cota local del intérprete:
 * 1. **Completo.** Todas las clasificaciones vigentes, si la solicitud cabe en el límite de entrada.
 * 2. **Progresivo por categorías.** Todas las categorías raíz y, después, grupos **completos** de subcategorías de una misma categoría, empezando por los
 *    de menor coste, mientras quepan. En las categorías incluidas se conserva la identificación exacta. En las demás solo puede proponerse la categoría,
 *    y el cliente precisa con los filtros manuales.
 * 3. **Sin vocabulario apto** (`null`): ni las categorías caben. La aplicación responde sin consumir cuota y mantiene la búsqueda manual.
 */
export interface SeleccionVocabulario007 {
  readonly vocabulario: readonly CandidataVocabulario007[];
  readonly completo: boolean;
  readonly cota: number;
}

const candidata = (c: ClasificacionVigente007): CandidataVocabulario007 => ({ nombre: c.nombre, padre: c.nombrePadre });

export function seleccionarVocabulario007(
  vigentes: readonly ClasificacionVigente007[],
  cota: (vocabulario: readonly CandidataVocabulario007[]) => number,
): SeleccionVocabulario007 | null {
  if (vigentes.length === 0) return null;
  const todas = vigentes.map(candidata);
  const completa = cota(todas);
  if (cotaAdmitida007(completa)) return { vocabulario: todas, completo: true, cota: completa };

  let actual = vigentes.filter(c => c.categoriaPadreId === null).map(candidata);
  if (actual.length === 0) return null;
  let costeActual = cota(actual);
  if (!cotaAdmitida007(costeActual)) return null;

  const grupos = new Map<string, ClasificacionVigente007[]>();
  for (const c of vigentes) if (c.categoriaPadreId !== null) grupos.set(c.categoriaPadreId, [...(grupos.get(c.categoriaPadreId) ?? []), c]);
  const base = actual;
  const baseCoste = costeActual;
  const ordenados = [...grupos.values()]
    .map(g => ({ g, coste: cota([...base, ...g.map(candidata)]) - baseCoste, clave: normalizarNombre(g[0]!.nombrePadre ?? '') }))
    .sort((a, b) => a.coste - b.coste || a.clave.localeCompare(b.clave));
  for (const { g } of ordenados) {
    const prueba = [...actual, ...g.map(candidata)];
    const coste = cota(prueba);
    if (cotaAdmitida007(coste)) { actual = prueba; costeActual = coste; }
  }
  return { vocabulario: actual, completo: false, cota: costeActual };
}

/** Un descriptor del intérprete pertenece al vocabulario enviado si coincide el nombre normalizado y, cuando lo indica, el padre. */
export function enVocabulario007(d: Descriptor007, vocabulario: readonly CandidataVocabulario007[]): boolean {
  const nombre = normalizarNombre(d.nombre);
  const padre = d.padre === undefined ? undefined : normalizarNombre(d.padre);
  return vocabulario.some(v => normalizarNombre(v.nombre) === nombre && (padre === undefined || (v.padre !== null && normalizarNombre(v.padre) === padre)));
}
