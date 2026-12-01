import { randomInt } from "node:crypto";

// Sin letras ni números que se confunden al leerlos (0/o, 1/l/i).
const LETRAS = "abcdefghjkmnpqrstuvwxyz23456789";

/** Clave inicial legible para dictar o copiar: «est-» y ocho caracteres al azar. */
export function generarClave(): string {
  return `est-${Array.from({ length: 8 }, () => LETRAS[randomInt(LETRAS.length)]).join("")}`;
}
