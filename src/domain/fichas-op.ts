import { normalizarTexto } from "./texto";
import { tiposCompatibles } from "./tipo-mueble";

/** Resumen de una página de la OP: cuánto texto tiene y cómo empieza. */
export interface PaginaOP {
  pagina: number; fragmentos: number; encabezado: string;
  /** Todo el texto de la página, fragmento por fragmento separados por « | » (de ahí se lee el cajetín con nombre y cantidad). */
  texto?: string;
}

/** Nombre y cantidad que la ficha trae en su cajetín («Nombre: … Código: … Cantidad: …»); lo que no se lee queda en null. */
function cajetin(texto: string | undefined): { nombre: string | null; cantidad: number | null } {
  const t = normalizarTexto(texto ?? "");
  const nombre = /nombre:?[\s|]+(.+?)[\s|]+codigo:/.exec(t)?.[1]?.replace(/\s*\|\s*/g, " ").trim() || null;
  const cantidad = /cantidad:?[\s|]+(\d+)/.exec(t)?.[1];
  return { nombre, cantidad: cantidad === undefined ? null : Number(cantidad) };
}

/** Menos fragmentos de texto que esto = página vacía o solo una imagen (no es una ficha de un mueble). */
const MIN_FRAGMENTOS = 10;

/**
 * Asigna a cada ítem de la OP la página de su ficha técnica. En las OP de Estilo Oficina las fichas vienen después de la
 * tabla y de la ficha de colores, en el mismo orden que los ítems. Solo se asigna si el número de fichas coincide con el de
 * ítems, y además cada ficha debe cuadrar con su ítem: si el cajetín dice otra cantidad o un mueble de otro tipo, no se asigna
 * ninguna (que el total coincida no prueba que el orden sea el correcto). Es mejor no asignar nada que asignar mal.
 */
export function asignarFichas(
  items: { numero: number; descripcion?: string; cantidad?: number | null }[],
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
  for (const [i, it] of orden.entries()) {
    const { nombre, cantidad } = cajetin(fichas[i]!.texto);
    const otraCantidad = cantidad !== null && it.cantidad != null && cantidad !== it.cantidad;
    const otroTipo = nombre !== null && it.descripcion !== undefined && !tiposCompatibles(it.descripcion, { categoria: "", nombre });
    if (otraCantidad || otroTipo) {
      return { porItem: new Map(), aviso: `La ficha de la página ${fichas[i]!.pagina} no parece ser del ítem ${it.numero} (${otraCantidad ? `trae cantidad ${cantidad} y el ítem pide ${it.cantidad}` : `es «${nombre}»`}): no asigné ninguna ficha automáticamente. Sube la ficha de cada ítem a mano.` };
    }
  }
  return { porItem: new Map(orden.map((it, i) => [it.numero, fichas[i]!.pagina] as const)), aviso: null };
}
