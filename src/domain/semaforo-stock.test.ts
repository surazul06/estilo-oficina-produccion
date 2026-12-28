import { test, expect } from "bun:test";
import { estadoStock, urgenciaStock, UMBRAL_BAJO } from "./semaforo-stock";

const f = (cantidad: number) => ({ cantidad });

test("sin registros de stock es «sin_dato», no cero", () => {
  expect(estadoStock([], "barra")).toBe("sin_dato");
});

test("stock total 0 es «agotado» (rojo)", () => {
  expect(estadoStock([f(0)], "barra")).toBe("agotado");
  expect(estadoStock([f(0), f(0)], "plancha")).toBe("agotado");
});

test("un color en 0 no pinta rojo si el total alcanza", () => {
  expect(estadoStock([f(0), f(10)], "plancha")).toBe("normal");
});

test("en unidades enteras, hasta el umbral es «bajo» (ámbar)", () => {
  expect(estadoStock([f(UMBRAL_BAJO)], "unidad")).toBe("bajo");
  expect(estadoStock([f(1), f(1)], "barra")).toBe("bajo");
  expect(estadoStock([f(UMBRAL_BAJO + 1)], "unidad")).toBe("normal");
});

test("en medidas continuas (m, kg) no se inventa un «bajo»", () => {
  expect(estadoStock([f(1.5)], "m")).toBe("normal");
});

test("lo urgente va primero: agotado, bajo, sin dato, normal", () => {
  const orden = (["normal", "sin_dato", "bajo", "agotado"] as const).map(urgenciaStock);
  expect([...orden].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
  expect(urgenciaStock("agotado")).toBeLessThan(urgenciaStock("bajo"));
  expect(urgenciaStock("bajo")).toBeLessThan(urgenciaStock("sin_dato"));
  expect(urgenciaStock("sin_dato")).toBeLessThan(urgenciaStock("normal"));
});
