export interface LineaParaCompra {
  materialNombre: string;
  color: string | null;
  /** Unidad de compra del material (plancha, barra, unidad…). */
  unidad: string;
  requerido: number;
  stock: number | null;
  /** Lo que falta contra el stock disponible; null si no hay stock registrado. */
  faltante: number | null;
  stockDesactualizado: boolean;
}
export interface LineaComprar { materialNombre: string; color: string | null; unidad: string; faltante: number; comprar: number }
export interface LineaConfirmar { materialNombre: string; color: string | null; unidad: string; requerido: number }
export interface ListaDeCompras { comprar: LineaComprar[]; confirmarStock: LineaConfirmar[] }

const EPSILON = 1e-9;
const redondear = (n: number) => Math.round(n * 100) / 100;
const numero = (n: number) => String(redondear(n));

/**
 * Qué comprar y qué confirmar. Lo que falta se compra en unidades enteras (hacia arriba); lo que no tiene stock cargado
 * o lo tiene viejo NO se manda a comprar: primero hay que confirmar con Almacén, porque quizá no falta nada.
 */
export function listaDeCompras(lineas: LineaParaCompra[]): ListaDeCompras {
  const comprar: LineaComprar[] = [];
  const confirmarStock: LineaConfirmar[] = [];
  for (const l of lineas) {
    if (l.stock === null || l.faltante === null || l.stockDesactualizado) {
      confirmarStock.push({ materialNombre: l.materialNombre, color: l.color, unidad: l.unidad, requerido: l.requerido });
    }
    if (l.faltante !== null && l.faltante > EPSILON && l.stock !== null && !l.stockDesactualizado) {
      comprar.push({ materialNombre: l.materialNombre, color: l.color, unidad: l.unidad, faltante: redondear(l.faltante), comprar: Math.ceil(l.faltante - EPSILON) });
    }
  }
  return { comprar, confirmarStock };
}

const etiqueta = (nombre: string, color: string | null) => `${nombre}${color ? ` (${color})` : ""}`;

export function textoCompras(proyecto: string, lista: ListaDeCompras): string {
  const bloque = (titulo: string, filas: string[]) => `${titulo}\n${filas.map((f) => `- ${f}`).join("\n")}`;
  return [
    `Lista de compras · ${proyecto}`,
    lista.comprar.length > 0
      ? bloque("Comprar:", lista.comprar.map((l) => `${etiqueta(l.materialNombre, l.color)}: ${l.comprar} ${l.unidad}`))
      : "Nada que comprar con el stock que hay registrado",
    ...(lista.confirmarStock.length > 0
      ? [bloque("Confirmar stock con Almacén:", lista.confirmarStock.map((l) => `${l.materialNombre}${l.color ? ` (${l.color})` : ""}: necesita ${numero(l.requerido)} ${l.unidad}`))]
      : []),
  ].join("\n");
}

const celda = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function aCsvCompras(lista: ListaDeCompras): string {
  const filas = lista.comprar.map((l) => [celda(l.materialNombre), celda(l.color ?? ""), celda(l.unidad), numero(l.faltante), l.comprar].join(","));
  return ["material,color,unidad,faltante,comprar", ...filas].join("\n") + "\n";
}
