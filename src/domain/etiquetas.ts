import type { ItemCorte } from "./listado-corte";
import type { Canto } from "./tipos";

export interface EtiquetaPieza {
  itemId: string;
  /** Versión del despiece con que se imprime; null si el ítem no la trae. */
  versionId: string | null;
  descripcion: string;
  largoMm: number;
  anchoMm: number;
  material: string;
  color: string | null;
  cantos: string;
  /** Mueble 1 de 20 y pieza 2 de 8 de ese mueble. */
  mueble: number;
  totalMuebles: number;
  piezaNumero: number;
  totalPiezas: number;
}

type Cantos = { cantoL1: Canto; cantoL2: Canto; cantoA1: Canto; cantoA2: Canto };

/** «L1, A2 grueso · A1 delgado»: qué lados llevan canto y de qué tipo. */
export function textoCantos(p: Cantos): string {
  const lados: [string, Canto][] = [["L1", p.cantoL1], ["L2", p.cantoL2], ["A1", p.cantoA1], ["A2", p.cantoA2]];
  const partes = (["grueso", "delgado"] as const)
    .map((tipo) => ({ tipo, nombres: lados.filter(([, c]) => c === tipo).map(([n]) => n) }))
    .filter((x) => x.nombres.length > 0)
    .map((x) => `${x.nombres.join(", ")} ${x.tipo}`);
  return partes.length > 0 ? partes.join(" · ") : "Sin canto";
}

/**
 * Una etiqueta por cada pieza física a cortar de un ítem aprobado (piezas por unidad × cantidad), agrupadas por mueble
 * para poder armar un mueble con sus etiquetas seguidas. Solo piezas con material y medidas (las de corte).
 */
export function etiquetasDeItem(item: ItemCorte, nombreMaterial: (materialId: string) => string): EtiquetaPieza[] {
  if (item.estado !== "aprobado_tecnico" && item.estado !== "liberado") return [];
  const porMueble = item.piezas.flatMap((p) => Array.from({ length: p.cantidadPorUnidad }, () => p));
  const salida: EtiquetaPieza[] = [];
  for (let mueble = 1; mueble <= item.cantidad; mueble++) {
    porMueble.forEach((p, i) => {
      salida.push({
        itemId: item.itemId, versionId: item.versionId ?? null, descripcion: p.descripcion, largoMm: p.largoMm, anchoMm: p.anchoMm,
        material: nombreMaterial(p.materialId), color: p.claveColor ? item.colores[p.claveColor] ?? null : null,
        cantos: textoCantos(p), mueble, totalMuebles: item.cantidad, piezaNumero: i + 1, totalPiezas: porMueble.length,
      });
    });
  }
  return salida;
}
