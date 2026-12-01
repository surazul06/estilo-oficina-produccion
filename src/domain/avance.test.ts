import { test, expect } from "bun:test";
import { areasDeItem, avanceProyecto, porcentajeItem, tiempoRestante } from "./avance";

const DIA = 24 * 60 * 60 * 1000;
const AHORA = new Date("2026-12-01T12:00:00Z");

test("un ítem con melamina y metal: ninguna área empezada es 0 %, una terminada es 50 %, ambas 100 %", () => {
  expect(porcentajeItem(["melamina", "metal"], {})).toBe(0);
  expect(porcentajeItem(["melamina", "metal"], { melamina: "terminado" })).toBe(50);
  expect(porcentajeItem(["melamina", "metal"], { melamina: "terminado", metal: "terminado" })).toBe(100);
});

test("en proceso vale la mitad de un área", () => {
  expect(porcentajeItem(["melamina"], { melamina: "en_proceso" })).toBe(50);
  expect(porcentajeItem(["melamina", "metal"], { melamina: "en_proceso", metal: "terminado" })).toBe(75);
});

test("un ítem sin áreas no tiene avance que medir (0 %), no divide entre cero", () => {
  expect(porcentajeItem([], {})).toBe(0);
});

test("las piezas de terceros cuentan como un área más", () => {
  expect(porcentajeItem(["metal", "tercero"], { metal: "terminado" })).toBe(50);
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
      { estado: "pendiente", horasEstimadas: 8 },
      { estado: "en_proceso", horasEstimadas: 10 },
      { estado: "terminado", horasEstimadas: 6 },
    ],
  });
  expect(r.horasRestantes).toBe(13); // 8 + 10 × 0,5 + 0
  expect(r.areasSinEstimar).toBe(0);
  expect(r.diasRestantes).toBe(10);
});

test("lo que no tiene horas y no está terminado queda 'sin estimar', no se cuenta como 0 h", () => {
  const r = tiempoRestante({
    ahora: AHORA, fechaEntrega: null,
    areas: [{ estado: "pendiente", horasEstimadas: null }, { estado: "terminado", horasEstimadas: null }, { estado: "pendiente", horasEstimadas: 4 }],
  });
  expect(r.horasRestantes).toBe(4);
  expect(r.areasSinEstimar).toBe(1);
  expect(r.diasRestantes).toBeNull();
});

test("si no hay ninguna hora cargada, las horas restantes son null, no 0", () => {
  expect(tiempoRestante({ ahora: AHORA, fechaEntrega: null, areas: [{ estado: "pendiente", horasEstimadas: null }] }).horasRestantes).toBeNull();
});

test("una fecha de entrega vencida da días negativos", () => {
  expect(tiempoRestante({ ahora: AHORA, fechaEntrega: new Date(AHORA.getTime() - 3 * DIA), areas: [] }).diasRestantes).toBe(-3);
});
