import type { Area } from "./tipos";

export const ESTADOS_AVANCE = ["pendiente", "en_proceso", "terminado"] as const;
export type EstadoAvance = (typeof ESTADOS_AVANCE)[number];

/** Cuánto de un área cuenta como hecho. Sin tiempos medidos no hay otra base honesta que esta. */
const PESO: Record<EstadoAvance, number> = { pendiente: 0, en_proceso: 0.5, terminado: 1 };
const ORDEN_AREAS: readonly Area[] = ["melamina", "metal", "tercero"];
const DIA_MS = 24 * 60 * 60 * 1000;

/** Áreas que intervienen en un ítem, sin repetir y en orden fijo, según el origen de sus piezas y accesorios. */
export function areasDeItem(componentes: { origen: Area }[]): Area[] {
  const presentes = new Set(componentes.map((c) => c.origen));
  return ORDEN_AREAS.filter((a) => presentes.has(a));
}

/** Avance de un ítem: promedio de sus áreas (0 – 100). Un área sin registro cuenta como pendiente. */
export function porcentajeItem(areas: Area[], estados: Partial<Record<Area, EstadoAvance>>): number {
  if (areas.length === 0) return 0;
  const suma = areas.reduce((s, a) => s + PESO[estados[a] ?? "pendiente"], 0);
  return Math.round((suma / areas.length) * 100);
}

/** Avance general: promedio de los ítems aprobados ponderado por cantidad. Sin ítems aprobados no hay porcentaje. */
export function avanceProyecto(items: { aprobado: boolean; cantidad: number; porcentaje: number }[]) {
  const contados = items.filter((i) => i.aprobado);
  const unidades = contados.reduce((s, i) => s + i.cantidad, 0);
  return {
    porcentaje: contados.length === 0 || unidades === 0 ? null : Math.round(contados.reduce((s, i) => s + i.cantidad * i.porcentaje, 0) / unidades),
    itemsContados: contados.length,
    itemsSinAprobar: items.length - contados.length,
  };
}

/**
 * Horas que faltan según lo que Planta cargó. No inventa: lo que no tiene horas y no está terminado
 * se cuenta aparte como "sin estimar", y si no hay ninguna hora cargada el total es null.
 */
export function tiempoRestante(a: { areas: { estado: EstadoAvance; horasEstimadas: number | null }[]; fechaEntrega: Date | null; ahora: Date }) {
  let horas = 0;
  let conDato = false;
  let sinEstimar = 0;
  for (const x of a.areas) {
    if (x.horasEstimadas === null) { if (x.estado !== "terminado") sinEstimar++; continue; }
    conDato = true;
    horas += x.horasEstimadas * (1 - PESO[x.estado]);
  }
  return {
    horasRestantes: conDato ? Math.round(horas * 100) / 100 : null,
    areasSinEstimar: sinEstimar,
    diasRestantes: a.fechaEntrega ? Math.ceil((a.fechaEntrega.getTime() - a.ahora.getTime()) / DIA_MS) : null,
  };
}
