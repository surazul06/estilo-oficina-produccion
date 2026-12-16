import { ErrorDominio } from "./errores";

export const TOLERANCIA = 1e-9;

export type EstadoLinea = "pedida" | "comprada_parcial" | "comprada" | "recibida_parcial" | "recibida";
export type EstadoPedido = "pedido" | "en_compra" | "recibido_parcial" | "recibido";

/** Estado de una línea según lo pedido, lo comprado y lo recibido (todo en unidad de compra; las compras y recepciones anuladas no se pasan). */
export function estadoLinea(pedido: number, comprado: number, recibido: number): EstadoLinea {
  if (recibido >= pedido - TOLERANCIA) return "recibida";
  if (recibido > TOLERANCIA) return "recibida_parcial";
  if (comprado >= pedido - TOLERANCIA) return "comprada";
  if (comprado > TOLERANCIA) return "comprada_parcial";
  return "pedida";
}

/** Estado del pedido a partir del estado de todas sus líneas. */
export function estadoPedido(lineas: EstadoLinea[]): EstadoPedido {
  if (lineas.length > 0 && lineas.every((l) => l === "recibida")) return "recibido";
  if (lineas.some((l) => l === "recibida" || l === "recibida_parcial")) return "recibido_parcial";
  if (lineas.some((l) => l === "comprada" || l === "comprada_parcial")) return "en_compra";
  return "pedido";
}

/** Una compra nueva debe ser mayor que 0 y no hacer que lo comprado pase de lo pedido. */
export function validarCompra(pedido: number, yaComprado: number, nueva: number): void {
  if (!(nueva > 0)) throw new ErrorDominio("La cantidad a comprar debe ser mayor que 0");
  if (yaComprado + nueva > pedido + TOLERANCIA) {
    throw new ErrorDominio(`Solo quedan ${Math.max(0, pedido - yaComprado)} por comprar (pediste ${nueva})`, "conflicto");
  }
}

/** Una recepción nueva debe ser mayor que 0 y no hacer que lo recibido pase de lo comprado. */
export function validarRecepcion(comprada: number, yaRecibido: number, nueva: number): void {
  if (!(nueva > 0)) throw new ErrorDominio("La cantidad a recibir debe ser mayor que 0");
  if (yaRecibido + nueva > comprada + TOLERANCIA) {
    throw new ErrorDominio(`Solo quedan ${Math.max(0, comprada - yaRecibido)} por recibir (intentas recibir ${nueva})`, "conflicto");
  }
}
