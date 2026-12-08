import { test, expect } from "bun:test";
import { resumenDespacho, validarDespacho } from "./despacho";

test("sin despachos el ítem está sin despachar y todo queda pendiente", () => {
  expect(resumenDespacho(20, [])).toEqual({ despachadas: 0, pendientes: 20, estado: "sin_despachar" });
});

test("los despachos parciales se suman y el ítem queda parcial", () => {
  expect(resumenDespacho(20, [{ cantidad: 5 }, { cantidad: 8 }])).toEqual({ despachadas: 13, pendientes: 7, estado: "parcial" });
});

test("con todas las unidades despachadas el ítem está completo", () => {
  expect(resumenDespacho(20, [{ cantidad: 12 }, { cantidad: 8 }])).toEqual({ despachadas: 20, pendientes: 0, estado: "completo" });
});

test("un despacho no puede superar lo que falta por despachar", () => {
  expect(() => validarDespacho(20, 13, 8)).toThrow(/Solo quedan 7/);
  expect(() => validarDespacho(20, 13, 7)).not.toThrow();
});

test("un despacho debe ser un entero mayor que 0", () => {
  for (const n of [0, -2, 1.5, Number.NaN]) expect(() => validarDespacho(20, 0, n)).toThrow(/entero mayor que 0/);
});

test("si ya está completo no se puede despachar más y el mensaje lo dice", () => {
  expect(() => validarDespacho(20, 20, 1)).toThrow(/ya está despachado por completo/);
});

test("no se despacha más de lo que ya está terminado", () => {
  expect(() => validarDespacho(20, 4, 3, 6)).toThrow(/2 unidades terminadas/); // 6 listas, 4 ya salieron: quedan 2
  expect(() => validarDespacho(20, 0, 1, 0)).toThrow(/terminad/);
  expect(() => validarDespacho(20, 4, 2, 6)).not.toThrow();
  expect(() => validarDespacho(20, 4, 10, null)).not.toThrow(); // sin áreas de producción no hay nada que comparar
});
