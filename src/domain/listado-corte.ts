import { ErrorDominio } from "./errores";
import type { Canto, ClaveColor, EstadoItem } from "./tipos";

export interface PiezaCorte {
  descripcion: string;
  materialId: string;
  claveColor: ClaveColor | null;
  largoMm: number;
  anchoMm: number;
  cantidadPorUnidad: number;
  respetarVeta: boolean;
  cantoL1: Canto; cantoL2: Canto; cantoA1: Canto; cantoA2: Canto;
}
export interface ItemCorte {
  itemId: string;
  estado: EstadoItem;
  cantidad: number;
  colores: Partial<Record<ClaveColor, string>>;
  /** Versión congelada del despiece de la que salen las piezas (va en el QR de las etiquetas). */
  versionId?: string | null;
  piezas: PiezaCorte[];
}
export interface FilaListado {
  cantidad: number;
  largoMm: number;
  anchoMm: number;
  respetarVeta: boolean;
  cantoL1: Canto; cantoL2: Canto; cantoA1: Canto; cantoA2: Canto;
  descripcion: string;
}

/** Piezas a cortar de un material y color: cantidad = piezas por unidad × cantidad del ítem; iguales se agrupan. */
export function listadoCorte(items: ItemCorte[], materialId: string, color: string | null): FilaListado[] {
  for (const i of items) {
    if (!Number.isInteger(i.cantidad) || i.cantidad <= 0) throw new ErrorDominio(`La cantidad del ítem ${i.itemId} debe ser un entero mayor que 0`);
  }
  const grupos = new Map<string, FilaListado>();
  for (const item of items) {
    if (item.estado !== "aprobado_tecnico" && item.estado !== "liberado") continue;
    for (const p of item.piezas) {
      if (p.materialId !== materialId) continue;
      if ((p.claveColor ? item.colores[p.claveColor] ?? null : null) !== color) continue;
      const clave = [p.largoMm, p.anchoMm, p.respetarVeta, p.cantoL1, p.cantoL2, p.cantoA1, p.cantoA2].join("|");
      const cantidad = p.cantidadPorUnidad * item.cantidad;
      const previa = grupos.get(clave);
      if (previa) {
        previa.cantidad += cantidad;
        if (!previa.descripcion.split(" / ").includes(p.descripcion)) previa.descripcion += ` / ${p.descripcion}`;
      } else {
        grupos.set(clave, { cantidad, largoMm: p.largoMm, anchoMm: p.anchoMm, respetarVeta: p.respetarVeta, cantoL1: p.cantoL1, cantoL2: p.cantoL2, cantoA1: p.cantoA1, cantoA2: p.cantoA2, descripcion: p.descripcion });
      }
    }
  }
  return [...grupos.values()];
}

/** L1 y L2 miden el largo; A1 y A2, el ancho. Resultado en metros. */
export function metrosCanto(filas: FilaListado[]): { delgado: number; grueso: number } {
  const total = { delgado: 0, grueso: 0 };
  for (const f of filas) {
    const lados: [Canto, number][] = [[f.cantoL1, f.largoMm], [f.cantoL2, f.largoMm], [f.cantoA1, f.anchoMm], [f.cantoA2, f.anchoMm]];
    for (const [canto, mm] of lados) if (canto) total[canto] += (mm / 1000) * f.cantidad;
  }
  return total;
}

const celda = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function aCsv(filas: FilaListado[]): string {
  const cabecera = "cantidad,largo,ancho,respetarVeta,L1,L2,A1,A2,descripcion";
  const lineas = filas.map((f) => [f.cantidad, f.largoMm, f.anchoMm, f.respetarVeta ? "si" : "no", f.cantoL1 ?? "", f.cantoL2 ?? "", f.cantoA1 ?? "", f.cantoA2 ?? "", celda(f.descripcion)].join(","));
  return [cabecera, ...lineas].join("\n") + "\n";
}

/**
 * Listado listo para pegar o importar en un optimizador de planchas (columnas habituales: name,length,width,qty,material,grain,notes).
 * `grain` es «lock» cuando la pieza respeta la veta y «free» si se puede girar. Los cantos van en notes: L = largo, A = ancho.
 */
export function aCsvOptimizador(filas: FilaListado[], material: string): string {
  const cabecera = "name,length,width,qty,material,grain,notes";
  const lineas = filas.map((f, i) => {
    const cantos = ([["L1", f.cantoL1], ["L2", f.cantoL2], ["A1", f.cantoA1], ["A2", f.cantoA2]] as const)
      .filter(([, c]) => c).map(([lado, c]) => `${lado}:${c}`).join(" ");
    const nombre = f.descripcion.split(" / ")[0] || `Pieza ${i + 1}`;
    return [celda(nombre), f.largoMm, f.anchoMm, f.cantidad, celda(material), f.respetarVeta ? "lock" : "free", celda(cantos)].join(",");
  });
  return [cabecera, ...lineas].join("\n") + "\n";
}
