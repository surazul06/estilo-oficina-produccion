import { esUnidadEntera } from "./unidades";

/**
 * Aún no existe un «stock mínimo» guardado por material, así que el aviso «bajo» es una
 * aproximación: en unidades que se cuentan completas (barras, planchas, piezas…), 3 o menos.
 */
export const UMBRAL_BAJO = 3;

export type EstadoStock = "agotado" | "bajo" | "sin_dato" | "normal";

/** Semáforo de un material: rojo si el total es 0, ámbar si queda poco, gris si nunca se registró. */
export function estadoStock(filas: { cantidad: number }[], unidadCompra: string): EstadoStock {
  if (filas.length === 0) return "sin_dato";
  const total = filas.reduce((suma, s) => suma + s.cantidad, 0);
  if (total <= 0) return "agotado";
  if (esUnidadEntera(unidadCompra) && total <= UMBRAL_BAJO) return "bajo";
  return "normal";
}

/** Orden de la lista: menor número = más urgente. */
export const urgenciaStock = (e: EstadoStock): number => ({ agotado: 0, bajo: 1, sin_dato: 2, normal: 3 })[e];
