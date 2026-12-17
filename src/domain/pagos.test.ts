import { test, expect } from "bun:test";
import { estadoInicialComprobante, estadoPago, totalCompra } from "./pagos";

test("el total de una compra lleva IGV: sin IGV se le suma el 18 %", () => {
  expect(totalCompra(10, 5, true)).toBe(50);
  expect(totalCompra(10, 5, false)).toBe(59);
});

test("estado de pago: sin pagar, parcial y pagado (con tolerancia de centavos)", () => {
  expect(estadoPago(59, 0)).toBe("sin_pagar");
  expect(estadoPago(59, 20)).toBe("parcial");
  expect(estadoPago(59, 59)).toBe("pagado");
  expect(estadoPago(59, 58.95)).toBe("pagado");
});

test("un comprobante que no cuadra con lo comprado queda en revisión", () => {
  expect(estadoInicialComprobante(59, 59)).toBe("pendiente");
  expect(estadoInicialComprobante(59.05, 59)).toBe("pendiente");
  expect(estadoInicialComprobante(70, 59)).toBe("en_revision");
});
