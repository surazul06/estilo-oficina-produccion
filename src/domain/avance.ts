import type { Area } from "./tipos";

export const ESTADOS_AVANCE = ["pendiente", "en_proceso", "terminado"] as const;
export type EstadoAvance = (typeof ESTADOS_AVANCE)[number];

const ORDEN_AREAS: readonly Area[] = ["melamina", "metal", "tercero"];
const DIA_MS = 24 * 60 * 60 * 1000;

/** Áreas que intervienen en un ítem, sin repetir y en orden fijo, según el origen de sus piezas y accesorios. */
export function areasDeItem(componentes: { origen: Area }[]): Area[] {
  const presentes = new Set(componentes.map((c) => c.origen));
  return ORDEN_AREAS.filter((a) => presentes.has(a));
}

/** Estado de un área según cuántas unidades se terminaron de las que pide el ítem. */
export function estadoDeArea(terminadas: number, cantidad: number): EstadoAvance {
  if (terminadas <= 0) return "pendiente";
  return terminadas >= cantidad ? "terminado" : "en_proceso";
}

/** Fracción hecha de un área (0 – 1), sin pasarse de las unidades del ítem. */
const fraccion = (terminadas: number, cantidad: number) => (cantidad <= 0 ? 0 : Math.min(terminadas, cantidad) / cantidad);

/** Avance de un ítem: promedio de sus áreas según las unidades terminadas en cada una (0 – 100). Sin registro = 0. */
export function porcentajeItem(areas: Area[], terminadas: Partial<Record<Area, number>>, cantidad: number): number {
  if (areas.length === 0) return 0;
  const suma = areas.reduce((s, a) => s + fraccion(terminadas[a] ?? 0, cantidad), 0);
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

/** Perú es UTC−5 todo el año (sin horario de verano): «hoy» se cuenta con la fecha de Lima. */
const PERU_UTC_MS = 5 * 60 * 60 * 1000;

/**
 * Horas que faltan según lo que Planta cargó. No inventa: lo que no tiene horas y no está terminado
 * se cuenta aparte como "sin estimar", y si no hay ninguna hora cargada el total es null.
 */
export function tiempoRestante(a: { areas: { terminadas: number; cantidad: number; horasEstimadas: number | null }[]; fechaEntrega: Date | null; ahora: Date }) {
  let horas = 0;
  let conDato = false;
  let sinEstimar = 0;
  for (const x of a.areas) {
    const hecho = fraccion(x.terminadas, x.cantidad);
    if (x.horasEstimadas === null) { if (hecho < 1) sinEstimar++; continue; }
    conDato = true;
    horas += x.horasEstimadas * (1 - hecho);
  }
  return {
    horasRestantes: conDato ? Math.round(horas * 100) / 100 : null,
    areasSinEstimar: sinEstimar,
    diasRestantes: a.fechaEntrega ? Math.floor(a.fechaEntrega.getTime() / DIA_MS) - Math.floor((a.ahora.getTime() - PERU_UTC_MS) / DIA_MS) : null,
  };
}
