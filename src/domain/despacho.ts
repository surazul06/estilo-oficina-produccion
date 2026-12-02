import { ErrorDominio } from "./errores";

export type EstadoDespacho = "sin_despachar" | "parcial" | "completo";

/** Cuántas unidades de un ítem ya salieron y cuántas faltan por despachar. Los despachos anulados no se pasan aquí. */
export function resumenDespacho(cantidad: number, despachos: { cantidad: number }[]) {
  const despachadas = Math.min(cantidad, despachos.reduce((s, d) => s + d.cantidad, 0));
  return {
    despachadas,
    pendientes: cantidad - despachadas,
    estado: (despachadas === 0 ? "sin_despachar" : despachadas >= cantidad ? "completo" : "parcial") as EstadoDespacho,
  };
}

/** Un despacho nuevo debe ser un entero positivo y no pasar de lo que falta por despachar. */
export function validarDespacho(cantidad: number, yaDespachadas: number, nuevo: number): void {
  if (!Number.isInteger(nuevo) || nuevo <= 0) throw new ErrorDominio("La cantidad a despachar debe ser un entero mayor que 0");
  const pendientes = cantidad - yaDespachadas;
  if (pendientes <= 0) throw new ErrorDominio("Este ítem ya está despachado por completo", "conflicto");
  if (nuevo > pendientes) throw new ErrorDominio(`Solo quedan ${pendientes} unidades por despachar (pediste ${nuevo})`, "conflicto");
}
