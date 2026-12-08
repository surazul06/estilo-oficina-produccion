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

/**
 * Un despacho nuevo debe ser un entero positivo, no pasar de lo que falta por despachar y no pasar de lo que Planta ya terminó
 * (`listas`: unidades que pasaron todas las áreas del ítem; null si el ítem no tiene áreas de producción que comparar).
 */
export function validarDespacho(cantidad: number, yaDespachadas: number, nuevo: number, listas: number | null = null): void {
  if (!Number.isInteger(nuevo) || nuevo <= 0) throw new ErrorDominio("La cantidad a despachar debe ser un entero mayor que 0");
  const pendientes = cantidad - yaDespachadas;
  if (pendientes <= 0) throw new ErrorDominio("Este ítem ya está despachado por completo", "conflicto");
  if (nuevo > pendientes) throw new ErrorDominio(`Solo quedan ${pendientes} unidades por despachar (pediste ${nuevo})`, "conflicto");
  if (listas !== null && yaDespachadas + nuevo > listas) {
    throw new ErrorDominio(`Solo hay ${Math.max(0, listas - yaDespachadas)} unidades terminadas por despachar (pediste ${nuevo}): Planta debe terminarlas primero`, "conflicto");
  }
}
