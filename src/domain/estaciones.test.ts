import { test, expect } from "bun:test";
import { ESTACIONES, esEstacionDe, resumenDeArea } from "./estaciones";

test("cada área tiene sus estaciones en el orden del taller", () => {
  expect(ESTACIONES.melamina).toEqual(["corte", "canteado", "taladrado", "armado"]);
  expect(ESTACIONES.metal).toEqual(["corte", "soldadura", "pintura", "armado"]);
  expect(ESTACIONES.tercero).toEqual(["recibido"]);
});

test("una estación solo es válida en las áreas que la tienen", () => {
  expect(esEstacionDe("metal", "pintura")).toBe(true);
  expect(esEstacionDe("melamina", "pintura")).toBe(false);
  expect(esEstacionDe("melamina", "corte")).toBe(true);
  expect(esEstacionDe("metal", "casi")).toBe(false);
});

test("sin registros todas las estaciones están en 0 y el área está pendiente", () => {
  const r = resumenDeArea("melamina", {}, 20);
  expect(r.estaciones).toEqual([
    { estacion: "corte", terminadas: 0 }, { estacion: "canteado", terminadas: 0 }, { estacion: "taladrado", terminadas: 0 }, { estacion: "armado", terminadas: 0 },
  ]);
  expect(r).toMatchObject({ terminadas: 0, equivalente: 0, estado: "pendiente" });
});

test("el avance del área es el promedio de sus estaciones y 'terminadas' es lo que ya pasó la última", () => {
  const r = resumenDeArea("melamina", { corte: 20, canteado: 10 }, 20);
  expect(r.equivalente).toBe(7.5); // (20 + 10 + 0 + 0) / 4
  expect(r.terminadas).toBe(0); // ninguna unidad llegó a armado
  expect(r.estado).toBe("en_proceso");
});

test("el área está terminada solo cuando todas las estaciones llegaron a la cantidad", () => {
  expect(resumenDeArea("metal", { corte: 6, soldadura: 6, pintura: 6, armado: 6 }, 6)).toMatchObject({ terminadas: 6, equivalente: 6, estado: "terminado" });
  expect(resumenDeArea("metal", { corte: 6, soldadura: 6, pintura: 6, armado: 5 }, 6).estado).toBe("en_proceso");
});

test("una estación que se pasa de la cantidad se limita a la cantidad", () => {
  const r = resumenDeArea("tercero", { recibido: 99 }, 10);
  expect(r.estaciones[0]!.terminadas).toBe(10);
  expect(r.estado).toBe("terminado");
});

test("las estaciones que no son del área se ignoran", () => {
  const r = resumenDeArea("melamina", { pintura: 20, corte: 4 }, 20);
  expect(r.equivalente).toBe(1); // solo corte cuenta: 4 / 4
});
