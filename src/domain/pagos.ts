import { precioConIgv } from "./precios";

/** Diferencia de dinero que se tolera por redondeos (en soles). */
export const TOLERANCIA_SOLES = 0.1;

export const redondear2 = (n: number): number => Math.round(n * 100) / 100;

/** Lo que cuesta una compra, con IGV. */
export const totalCompra = (cantidad: number, precioUnitario: number, incluyeIgv: boolean): number => redondear2(cantidad * precioConIgv(precioUnitario, incluyeIgv));

export type EstadoPago = "sin_pagar" | "parcial" | "pagado";

export function estadoPago(total: number, pagado: number): EstadoPago {
  if (pagado <= 1e-9) return total <= TOLERANCIA_SOLES ? "pagado" : "sin_pagar";
  return pagado + TOLERANCIA_SOLES >= total ? "pagado" : "parcial";
}

/** Al subirse, un comprobante queda pendiente de control; si su monto no cuadra con lo comprado, queda en revisión (sin bloquear nada). */
export function estadoInicialComprobante(monto: number, esperado: number): "pendiente" | "en_revision" {
  return Math.abs(monto - esperado) <= TOLERANCIA_SOLES ? "pendiente" : "en_revision";
}
