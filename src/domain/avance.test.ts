import { test, expect } from "bun:test";
import { areasDeItem, avanceProyecto, estadoDeArea, porcentajeItem, tiempoRestante } from "./avance";

const DIA = 24 * 60 * 60 * 1000;
const AHORA = new Date("2026-12-01T12:00:00Z");

test("el estado de un área sale de las unidades terminadas", () => {
  expect(estadoDeArea(0, 10)).toBe("pendiente");
  expect(estadoDeArea(3, 10)).toBe("en_proceso");
  expect(estadoDeArea(10, 10)).toBe("terminado");
  expect(estadoDeArea(12, 10)).toBe("terminado");
});

test("el avance de un ítem es el promedio de sus áreas según las unidades terminadas", () => {
  expect(porcentajeItem(["melamina", "metal"], {}, 20)).toBe(0);
  expect(porcentajeItem(["melamina", "metal"], { melamina: 20 }, 20)).toBe(50);
  expect(porcentajeItem(["melamina", "metal"], { melamina: 20, metal: 20 }, 20)).toBe(100);
  expect(porcentajeItem(["melamina", "metal"], { melamina: 12, metal: 3 }, 20)).toBe(38); // (60 % + 15 %) / 2
});

test("terminar más unidades de las que hay no pasa de 100 %", () => {
  expect(porcentajeItem(["melamina"], { melamina: 99 }, 10)).toBe(100);
});

test("un ítem sin áreas no tiene avance que medir (0 %), no divide entre cero", () => {
  expect(porcentajeItem([], {}, 5)).toBe(0);
});

test("las piezas de terceros cuentan como un área más", () => {
  expect(porcentajeItem(["metal", "tercero"], { metal: 4 }, 4)).toBe(50);
});

test("las áreas del ítem salen de sus componentes, sin repetir y en orden fijo", () => {
  expect(areasDeItem([{ origen: "metal" }, { origen: "melamina" }, { origen: "metal" }])).toEqual(["melamina", "metal"]);
  expect(areasDeItem([{ origen: "tercero" }, { origen: "metal" }])).toEqual(["metal", "tercero"]);
  expect(areasDeItem([])).toEqual([]);
});

test("el avance del proyecto se pondera por cantidad: 10 mesas al 0 % y 1 silla al 100 % no es 50 %", () => {
  const r = avanceProyecto([
    { aprobado: true, cantidad: 10, porcentaje: 0 },
    { aprobado: true, cantidad: 1, porcentaje: 100 },
  ]);
  expect(r.porcentaje).toBe(9);
  expect(r.itemsContados).toBe(2);
});

test("los ítems sin aprobar no cuentan en el porcentaje y se avisa cuántos son", () => {
  const r = avanceProyecto([
    { aprobado: true, cantidad: 2, porcentaje: 100 },
    { aprobado: false, cantidad: 50, porcentaje: 0 },
  ]);
  expect(r).toEqual({ porcentaje: 100, itemsContados: 1, itemsSinAprobar: 1 });
});

test("un proyecto sin ítems aprobados no inventa un porcentaje", () => {
  expect(avanceProyecto([{ aprobado: false, cantidad: 3, porcentaje: 0 }]).porcentaje).toBeNull();
  expect(avanceProyecto([]).porcentaje).toBeNull();
});

test("las horas restantes suman solo lo que tiene dato y descuentan lo avanzado", () => {
  const r = tiempoRestante({
    ahora: AHORA, fechaEntrega: new Date(AHORA.getTime() + 10 * DIA),
    areas: [
      { terminadas: 0, cantidad: 10, horasEstimadas: 8 },
      { terminadas: 5, cantidad: 10, horasEstimadas: 10 },
      { terminadas: 10, cantidad: 10, horasEstimadas: 6 },
    ],
  });
  expect(r.horasRestantes).toBe(13); // 8 + 10 × 0,5 + 0
  expect(r.areasSinEstimar).toBe(0);
  expect(r.diasRestantes).toBe(10);
});

test("lo que no tiene horas y no está terminado queda 'sin estimar', no se cuenta como 0 h", () => {
  const r = tiempoRestante({
    ahora: AHORA, fechaEntrega: null,
    areas: [{ terminadas: 0, cantidad: 2, horasEstimadas: null }, { terminadas: 2, cantidad: 2, horasEstimadas: null }, { terminadas: 0, cantidad: 2, horasEstimadas: 4 }],
  });
  expect(r.horasRestantes).toBe(4);
  expect(r.areasSinEstimar).toBe(1);
  expect(r.diasRestantes).toBeNull();
});

test("si no hay ninguna hora cargada, las horas restantes son null, no 0", () => {
  expect(tiempoRestante({ ahora: AHORA, fechaEntrega: null, areas: [{ terminadas: 0, cantidad: 1, horasEstimadas: null }] }).horasRestantes).toBeNull();
});

test("una fecha de entrega vencida da días negativos", () => {
  expect(tiempoRestante({ ahora: AHORA, fechaEntrega: new Date(AHORA.getTime() - 3 * DIA), areas: [] }).diasRestantes).toBe(-3);
});

test("los días restantes cuentan fechas de calendario en Perú: la entrega se guarda como medianoche UTC del día elegido", () => {
  const entrega = new Date("2026-12-20T00:00:00Z"); // «20 de diciembre»
  const dias = (ahora: string) => tiempoRestante({ ahora: new Date(ahora), fechaEntrega: entrega, areas: [] }).diasRestantes;
  expect(dias("2026-12-19T22:00:00Z")).toBe(1); // 17:00 del 19 en Lima: queda 1 día (antes salía 0)
  expect(dias("2026-12-20T03:00:00Z")).toBe(1); // 22:00 del 19 en Lima: sigue siendo 19 (antes salía 0)
  expect(dias("2026-12-20T14:00:00Z")).toBe(0); // 09:00 del 20 en Lima: es hoy
  expect(dias("2026-12-21T12:00:00Z")).toBe(-1); // ya venció ayer
});
