/** Unidades en las que no existe media: se compran y se cuentan completas. */
const UNIDADES_ENTERAS = new Set(["plancha", "barra", "unidad", "pieza", "juego", "par", "caja", "paquete", "rollo", "tubo", "bolsa"]);

export const esUnidadEntera = (unidadCompra: string): boolean => UNIDADES_ENTERAS.has(unidadCompra.trim().toLowerCase());
