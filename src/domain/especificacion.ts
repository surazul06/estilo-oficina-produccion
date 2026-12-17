import { normalizarTexto } from "./texto";

export interface Especificacion { material: string | null; medida: string | null }

const MATERIALES: [RegExp, string][] = [
  [/polipropileno/, "Polipropileno"],
  [/melamina|melamine/, "Melamina"],
  [/\bmdf\b/, "MDF"],
  [/madera|tablero/, "Madera"],
  [/acero inoxidable/, "Acero inoxidable"],
  [/vidrio/, "Vidrio"],
  [/\bpvc\b/, "PVC"],
];

/**
 * Saca el material principal y la medida del título del mueble tal como viene en la OP
 * («SILLA DOCENTE EN POLIPROPILENO … (40x40,h=86cm)»). Solo lo que el texto dice con claridad; si no, null.
 */
export function especificacionDeDescripcion(descripcion: string): Especificacion {
  const t = normalizarTexto(descripcion);
  const material = MATERIALES.find(([re]) => re.test(t))?.[1] ?? null;
  const m = /\((\d[^()]*?(?:x|×)[^()]*)\)/i.exec(descripcion) ?? /\((\d[^()]*?h\s*=[^()]*)\)/i.exec(descripcion);
  const medida = m ? m[1]!.replace(/\s+/g, " ").replace(/,\s*/g, ", ").replace(/(\d)\s*cm\b/i, "$1 cm").trim() : null;
  return { material, medida };
}
