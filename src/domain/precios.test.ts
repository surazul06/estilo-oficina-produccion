import { test, expect } from "bun:test";
import { masBarata, precioConIgv } from "./precios";

test("lleva los precios a «con IGV» para poder compararlos", () => {
  expect(precioConIgv(100, true)).toBe(100);
  expect(precioConIgv(100, false)).toBe(118);
  expect(precioConIgv(10.5, false)).toBe(12.39);
});

test("la cotización más barata se compara con IGV: 100 sin IGV (118) pierde contra 110 con IGV", () => {
  expect(masBarata([{ precioUnitario: 100, incluyeIgv: false }, { precioUnitario: 110, incluyeIgv: true }])).toBe(1);
  expect(masBarata([])).toBeNull();
  expect(masBarata([{ precioUnitario: 5, incluyeIgv: true }, { precioUnitario: 5, incluyeIgv: true }])).toBe(0);
});
