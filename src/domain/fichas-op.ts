import { normalizarTexto } from "./texto";

/** Resumen de una página de la OP: cuánto texto tiene y cómo empieza. */
export interface PaginaOP { pagina: number; fragmentos: number; encabezado: string }

/** Menos fragmentos de texto que esto = página vacía o solo una imagen (no es una ficha de un mueble). */
const MIN_FRAGMENTOS = 10;

/**
 * Asigna a cada ítem de la OP la página de su ficha técnica. En las OP de Estilo Oficina las fichas vienen después de la
 * tabla y de la ficha de colores, en el mismo orden que los ítems. Solo se asigna si el número de fichas coincide con el de
 * ítems; si no, es mejor no asignar nada que asignar mal.
 */
export function asignarFichas(
  items: { numero: number }[],
  paginas: PaginaOP[],
  ultimaPaginaTabla: number,
): { porItem: Map<number, number>; aviso: string | null } {
  const fichas = paginas
    .filter((p) => p.pagina > ultimaPaginaTabla && p.fragmentos >= MIN_FRAGMENTOS && !normalizarTexto(p.encabezado).includes("ficha de colores"))
    .sort((a, b) => a.pagina - b.pagina);
  if (fichas.length === 0) return { porItem: new Map(), aviso: null };
  const orden = [...items].sort((a, b) => a.numero - b.numero);
  if (fichas.length !== orden.length) {
    return { porItem: new Map(), aviso: `La OP trae ${fichas.length} fichas y ${orden.length} ítems: no las asigné automáticamente para no equivocarme. Sube la ficha de cada ítem a mano.` };
  }
  return { porItem: new Map(orden.map((it, i) => [it.numero, fichas[i]!.pagina] as const)), aviso: null };
}
