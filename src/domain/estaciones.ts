import { estadoDeArea, type EstadoAvance } from "./avance";
import type { Area } from "./tipos";

/** Estaciones del taller por área, en el orden en que pasa el trabajo. */
export const ESTACIONES = {
  melamina: ["corte", "canteado", "taladrado", "armado"],
  metal: ["corte", "soldadura", "pintura", "armado"],
  tercero: ["recibido"],
} as const satisfies Record<Area, readonly string[]>;

export type Estacion = (typeof ESTACIONES)[Area][number];

export const esEstacionDe = (area: Area, estacion: string): boolean => (ESTACIONES[area] as readonly string[]).includes(estacion);

export interface ResumenArea {
  estaciones: { estacion: string; terminadas: number }[];
  /** Unidades que ya pasaron TODAS las estaciones del área, es decir, la última. */
  terminadas: number;
  /** Avance del área en «unidades equivalentes»: el promedio de lo hecho en cada estación (0 a cantidad). */
  equivalente: number;
  estado: EstadoAvance;
}

/** Junta lo que Planta anotó en cada estación de un área. Lo que no está anotado cuenta como 0. */
export function resumenDeArea(area: Area, contadores: Partial<Record<string, number>>, cantidad: number): ResumenArea {
  const estaciones = (ESTACIONES[area] as readonly string[]).map((estacion) => ({ estacion, terminadas: Math.min(Math.max(contadores[estacion] ?? 0, 0), cantidad) }));
  const equivalente = estaciones.reduce((s, e) => s + e.terminadas, 0) / estaciones.length;
  return { estaciones, terminadas: estaciones.at(-1)!.terminadas, equivalente, estado: estadoDeArea(equivalente, cantidad) };
}
