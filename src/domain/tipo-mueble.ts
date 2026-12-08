import type { Area } from "./tipos";
import { normalizarTexto } from "./texto";

export const TIPOS_MUEBLE = ["escritorio", "librero", "anaquel", "estante", "armario", "casillero", "taburete", "banca", "silla", "mesa", "otro"] as const;
export type TipoMueble = (typeof TIPOS_MUEBLE)[number];

// Gana la palabra que aparece primero en la descripción: «Silla … para escritorio de docente» es una silla. Solo si dos empiezan en el
// mismo lugar manda el orden de esta lista.
const PALABRAS: [TipoMueble, RegExp][] = [
  ["escritorio", /\bescritorio/], ["librero", /\blibrero/], ["anaquel", /\banaquel/], ["estante", /\bestante/],
  ["armario", /\barmario|\bgabinete/], ["casillero", /\bcasillero|\blocker/], ["taburete", /\btaburete/],
  ["banca", /\bbanca/], ["silla", /\bsilla/], ["mesa", /\bmesa/],
];

/** Tipo de mueble según lo que dice la descripción de la OP. Lo que no reconoce queda como «otro», nunca se inventa. */
export function tipoDeMueble(descripcion: string): TipoMueble {
  const t = normalizarTexto(descripcion);
  let mejor: { tipo: TipoMueble; en: number } | null = null;
  for (const [tipo, re] of PALABRAS) {
    const en = t.search(re);
    if (en >= 0 && (mejor === null || en < mejor.en)) mejor = { tipo, en };
  }
  return mejor?.tipo ?? "otro";
}

const PLURAL: Record<TipoMueble, [string, string]> = {
  escritorio: ["escritorio", "escritorios"], librero: ["librero", "libreros"], anaquel: ["anaquel", "anaqueles"], estante: ["estante", "estantes"],
  armario: ["armario", "armarios"], casillero: ["casillero", "casilleros"], taburete: ["taburete", "taburetes"], banca: ["banca", "bancas"],
  silla: ["silla", "sillas"], mesa: ["mesa", "mesas"], otro: ["otro", "otros"],
};
export const nombreDeTipo = (tipo: TipoMueble, cantidad: number): string => PLURAL[tipo][cantidad === 1 ? 0 : 1];

export interface ResumenTipo { tipo: TipoMueble; unidades: number; items: number }

/** Unidades por tipo de mueble, de mayor a menor: «72 sillas · 34 mesas». */
export function resumenPorTipo(items: { tipo: TipoMueble; cantidad: number }[]): ResumenTipo[] {
  const por = new Map<TipoMueble, ResumenTipo>();
  for (const i of items) {
    const actual = por.get(i.tipo) ?? { tipo: i.tipo, unidades: 0, items: 0 };
    actual.unidades += i.cantidad;
    actual.items += 1;
    por.set(i.tipo, actual);
  }
  return [...por.values()].sort((a, b) => b.unidades - a.unidades);
}

export const textoResumenPorTipo = (r: ResumenTipo[]): string => r.map((x) => `${x.unidades} ${nombreDeTipo(x.tipo, x.unidades)}`).join(" · ");

/**
 * Avisa si la descripción de la OP nombra un material (melamina o metal) que el modelo asignado no tiene.
 * Es una alerta para revisar, no un bloqueo: sin modelo o sin piezas cargadas no dice nada.
 */
export function avisoDeAreas(descripcion: string, areasDelModelo: Area[]): string | null {
  if (areasDelModelo.length === 0) return null;
  const t = normalizarTexto(descripcion);
  const faltan: string[] = [];
  if (/melamin/.test(t) && !areasDelModelo.includes("melamina")) faltan.push("melamina");
  if (/\bmetal/.test(t) && !areasDelModelo.includes("metal")) faltan.push("metal");
  if (faltan.length === 0) return null;
  return `La descripción menciona ${faltan.join(" y ")}, pero el modelo asignado no tiene piezas de ${faltan.length === 1 ? "ese material" : "esos materiales"}. Revisa que sea el modelo correcto.`;
}

// Muebles de la misma familia que en la OP se nombran de forma intercambiable (estantería, anaquel, estante, librero; armario, casillero, locker).
// Banca y taburete: la norma del Minedu (RVM 164-2020, art. 9.1 y Cuadro 2) los clasifica los dos como sillas.
const FAMILIAS: readonly (readonly TipoMueble[])[] = [["anaquel", "estante", "librero"], ["armario", "casillero"], ["banca", "taburete"]];
const mismaFamilia = (a: TipoMueble, b: TipoMueble) => a === b || FAMILIAS.some((f) => f.includes(a) && f.includes(b));

/** Tipo de mueble de un modelo de la biblioteca: el de su categoría o, si esa no lo dice, el de su nombre. */
export function tipoDeModelo(modelo: { categoria: string; nombre: string }): TipoMueble {
  const porCategoria = tipoDeMueble(modelo.categoria);
  return porCategoria !== "otro" ? porCategoria : tipoDeMueble(modelo.nombre);
}

/** ¿Pueden ser el mismo mueble? Si alguno no se puede clasificar, se da por posible (no se inventan conflictos). */
export function tiposCompatibles(descripcion: string, modelo: { categoria: string; nombre: string }): boolean {
  const a = tipoDeMueble(descripcion);
  const b = tipoDeModelo(modelo);
  // La norma (art. 9.3.2) llama «escritorio para computadora» al mueble con soporte para CPU o teclado, aunque la OP lo escriba «mesa».
  if (a === "mesa" && b === "escritorio" && /\b(cpu|teclado)\b/.test(normalizarTexto(descripcion))) return true;
  return a === "otro" || b === "otro" || mismaFamilia(a, b);
}

/** Avisa si el modelo asignado es de otro tipo de mueble que el ítem de la OP (por ejemplo, un anaquel con el modelo de una mesa). */
export function avisoDeTipo(descripcion: string, modelo: { categoria: string; nombre: string }): string | null {
  if (tiposCompatibles(descripcion, modelo)) return null;
  return `El ítem es un ${tipoDeMueble(descripcion)}, pero el modelo asignado es de ${nombreDeTipo(tipoDeModelo(modelo), 2)}. Cambia el modelo o déjalo sin modelo.`;
}
