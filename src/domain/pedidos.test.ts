import { test, expect } from "bun:test";
import { estadoLinea, estadoPedido, validarCompra, validarRecepcion } from "./pedidos";
import { ErrorDominio } from "./errores";

test("una línea de 20 planchas pasa de pedida a recibida según lo comprado y lo recibido", () => {
  expect(estadoLinea(20, 0, 0)).toBe("pedida");
  expect(estadoLinea(20, 12, 0)).toBe("comprada_parcial");
  expect(estadoLinea(20, 20, 0)).toBe("comprada");
  expect(estadoLinea(20, 20, 12)).toBe("recibida_parcial");
  expect(estadoLinea(20, 20, 20)).toBe("recibida");
});

test("la recepción manda sobre la compra y la tolerancia absorbe el error de coma flotante", () => {
  expect(estadoLinea(20, 12, 5)).toBe("recibida_parcial");
  expect(estadoLinea(0.3, 0.3, 0.1 + 0.2)).toBe("recibida");
  expect(estadoLinea(0.3, 0.1 + 0.2, 0)).toBe("comprada");
});

test("el estado del pedido sale de sus líneas", () => {
  expect(estadoPedido(["pedida", "pedida"])).toBe("pedido");
  expect(estadoPedido(["pedida", "comprada_parcial"])).toBe("en_compra");
  expect(estadoPedido(["comprada", "comprada"])).toBe("en_compra");
  expect(estadoPedido(["recibida", "comprada"])).toBe("recibido_parcial");
  expect(estadoPedido(["recibida_parcial", "pedida"])).toBe("recibido_parcial");
  expect(estadoPedido(["recibida", "recibida"])).toBe("recibido");
});

test("no se puede comprar más de lo pedido", () => {
  expect(() => validarCompra(20, 12, 9)).toThrow(ErrorDominio);
  expect(() => validarCompra(20, 12, 8)).not.toThrow();
});

test("no se puede recibir más de lo comprado", () => {
  expect(() => validarRecepcion(12, 12, 1)).toThrow(ErrorDominio);
  expect(() => validarRecepcion(12, 4, 9)).toThrow(/Solo quedan 8 por recibir \(intentas recibir 9\)/);
  expect(() => validarRecepcion(12, 4, 8)).not.toThrow();
});

test("una cantidad cero o negativa se rechaza", () => {
  expect(() => validarCompra(20, 0, 0)).toThrow(ErrorDominio);
  expect(() => validarCompra(20, 0, -1)).toThrow(ErrorDominio);
  expect(() => validarRecepcion(12, 0, 0)).toThrow(ErrorDominio);
  expect(() => validarRecepcion(12, 0, -2)).toThrow(ErrorDominio);
});
