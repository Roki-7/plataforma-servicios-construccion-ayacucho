import type { CategoriaPublica } from '../modelos/contratos.js';
import type { ApiCategorias } from './puertos.js';

/**
 * Opción de clasificación para los selectores. `nombre` es el texto completo («Raíz» o «Raíz › Subcategoría»); `padreId` y `nombreCorto` permiten a la
 * búsqueda presentar la jerarquía (categoría y especialidad) sin otra consulta. Son opcionales para no exigirlos a quien solo usa la lista plana.
 */
export interface OpcionCategoria { readonly id: string; readonly nombre: string; readonly padreId?: string | null; readonly nombreCorto?: string }

/**
 * Lista plana para los selectores: cada raíz seguida de sus subcategorías («Raíz › Subcategoría»). Una subcategoría cuyo padre no llegó en la respuesta
 * (no activo) no se ofrece: el servidor ya solo entrega clasificaciones efectivamente activas.
 */
export function opcionesDeCategorias(categorias: readonly CategoriaPublica[]): readonly OpcionCategoria[] {
  const raices = categorias.filter(c => c.categoriaPadreId === null);
  const salida: OpcionCategoria[] = [];
  for (const raiz of raices) {
    salida.push({ id: raiz.categoriaId, nombre: raiz.nombre, padreId: null, nombreCorto: raiz.nombre });
    for (const hija of categorias.filter(c => c.categoriaPadreId === raiz.categoriaId)) {
      salida.push({ id: hija.categoriaId, nombre: `${raiz.nombre} › ${hija.nombre}`, padreId: raiz.categoriaId, nombreCorto: hija.nombre });
    }
  }
  return salida;
}

/** Carga las categorías una vez por sesión de la página. Un fallo no se conserva: el siguiente intento vuelve a consultar. */
export class CategoriasWeb {
  private pendiente: Promise<readonly OpcionCategoria[]> | undefined;
  constructor(private readonly api: ApiCategorias) {}
  cargar(): Promise<readonly OpcionCategoria[]> {
    this.pendiente ??= this.api.listar().then(opcionesDeCategorias).catch((error: unknown) => { this.pendiente = undefined; throw error; });
    return this.pendiente;
  }
  /** Descarta lo cargado para reflejar cambios de categorías (por ejemplo, tras un reintento). */
  reiniciar(): void { this.pendiente = undefined; }
}
