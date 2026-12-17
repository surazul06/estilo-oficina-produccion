import { test, expect } from "bun:test";
import { leerExcelAlmacen, nombreCompleto, unidadDe, type Hoja } from "./excel-almacen";

const d = (dia: number) => new Date(Date.UTC(2026, 11, dia));

const ACCESORIOS: Hoja = { sheet: "ACCESORIOS", data: [
  [], [], [],
  [null, null, null, "ACCESORIO/FECHA", null, d(1), d(2), d(3), d(4)],
  [null, null, "BISAGRAS", " LATERALES", null, 182, "FERIADO", 150, null],
  [null, null, null, "CENTRAL", null, 162, 162, 160, null],
  [null, null, "CORNIFIX", "CORNIFIX  BLANCO", null, 10, 10, 9, null],
  [null, null, "TORNILLOS x CAJA", "3.5 X 15 MM", null, 6, 6, 6, null],
  [null, null, null, "4.0 X 35 MM", null, null, null, null, null],
] };
const INSUMOS: Hoja = { sheet: "INSUMOS", data: [
  [], [], [], [], [],
  [null, null, "ITEM", null, d(1), d(2)],
  [null, null, "LIJAS", null, 10, 8],
  [null, null, "THINNER ACRILICO X GALON", null, 7, null],
  [null, "PINTURA AEROSOL", "AEROSOL BLANCO ", null, 2, 2],
] };
const VIDRIOS: Hoja = { sheet: "VIDRIOS", data: [
  [null, null, "STOCK VIDRIO", d(23)],
  [],
  [null, null, null, "MEDIDAS", "6mm", "TRANSPARENTE", "PAVONADO", "LAMINADO"],
  [null, null, null, "90 X 25", "6mm", 2],
  [null, null, null, "116 X 30", "6mm", null, 8, 3],
  [],
  [null, null, null, "ACRILICO", "6mm", "16 un"],
] };
const PERFILES: Hoja = { sheet: "ALUMNIOS PERFILES", data: [
  [null, "CANALETA LED", "METROS", "UN", null, "TUBO ACERO COLGADOR", "METROS", "UN"],
  [null, null, 6, 2, null, null, 3, 1],
  [null, null, 0.5, 1, null, null, 1.5, 1],
  [],
  [null, "ZOCALO L (9CM)", "METROS", "UN"],
  [null, null, 3.18, 1],
] };
const HERRAMIENTAS: Hoja = { sheet: "HERRAMIENTAS", data: [[null, null, "MAQUINAS", "CANTIDAD"], [null, null, "TALADRO", 5]] };

const por = (r: ReturnType<typeof leerExcelAlmacen>, nombre: string, color: string | null = null) => r.items.find((i) => i.nombre === nombre && i.color === color);

test("accesorios: el stock es el último día con número y se saltan feriados y vacíos", () => {
  const r = leerExcelAlmacen([ACCESORIOS]);
  expect(por(r, "BISAGRAS LATERALES")).toMatchObject({ cantidad: 150, tipo: "accesorio", unidad: "unidad", fila: 5 });
  expect(por(r, "BISAGRAS LATERALES")!.fecha!.toISOString().slice(0, 10)).toBe("2026-12-03");
  expect(por(r, "BISAGRAS CENTRAL")!.cantidad).toBe(160); // el grupo de arriba se arrastra
  expect(por(r, "CORNIFIX BLANCO")!.cantidad).toBe(9); // no repite «CORNIFIX»
  expect(por(r, "TORNILLOS 3.5 X 15 MM")).toMatchObject({ cantidad: 6, unidad: "caja" });
});

test("un ítem sin ninguna cantidad se omite con un aviso", () => {
  const r = leerExcelAlmacen([ACCESORIOS]);
  expect(r.items.some((i) => i.nombre.includes("4.0 X 35"))).toBe(false);
  expect(r.avisos.join(" ")).toContain("4.0 X 35 MM");
});

test("insumos: pintura se clasifica aparte, la unidad sale del nombre y la palabra compartida no se repite", () => {
  const r = leerExcelAlmacen([INSUMOS]);
  expect(por(r, "LIJAS")).toMatchObject({ cantidad: 8, tipo: "insumo" });
  expect(por(r, "PINTURA AEROSOL BLANCO")).toMatchObject({ cantidad: 2, tipo: "pintura" });
  expect(por(r, "THINNER ACRILICO X GALON")).toMatchObject({ cantidad: 7, unidad: "galón" });
});

test("vidrios: un material por medida con el tipo como color; el acrílico trae sus unidades", () => {
  const r = leerExcelAlmacen([VIDRIOS]);
  expect(por(r, "VIDRIO 6mm 90 X 25", "Transparente")!.cantidad).toBe(2);
  expect(por(r, "VIDRIO 6mm 116 X 30", "Pavonado")!.cantidad).toBe(8);
  expect(por(r, "VIDRIO 6mm 116 X 30", "Laminado")!.cantidad).toBe(3);
  expect(por(r, "VIDRIO 6mm 116 X 30", "Transparente")).toBeUndefined();
  expect(por(r, "ACRILICO 6mm")!.cantidad).toBe(16);
  expect(por(r, "VIDRIO 6mm 90 X 25", "Transparente")!.fecha!.toISOString().slice(0, 10)).toBe("2026-12-23");
});

test("perfiles: suma metros × unidades de cada retazo", () => {
  const r = leerExcelAlmacen([PERFILES]);
  expect(por(r, "CANALETA LED")).toMatchObject({ cantidad: 12.5, unidad: "m" });
  expect(por(r, "TUBO ACERO COLGADOR")).toMatchObject({ cantidad: 4.5, tipo: "tubo" });
  expect(por(r, "ZOCALO L (9CM)")!.cantidad).toBe(3.18);
});

test("herramientas y hojas desconocidas se omiten y se dice cuáles", () => {
  const r = leerExcelAlmacen([HERRAMIENTAS, ACCESORIOS]);
  expect(r.hojasOmitidas).toEqual(["HERRAMIENTAS"]);
  expect(r.items.every((i) => i.hoja === "ACCESORIOS")).toBe(true);
});

test("un material repetido se queda con el primero y avisa", () => {
  const dup: Hoja = { sheet: "INSUMOS", data: [[], [], [], [], [], [null, null, "ITEM", null, d(1), d(2)], [null, null, "LIJAS", null, 1, 1], [null, null, "LIJAS", null, 5, 5]] };
  const r = leerExcelAlmacen([dup]);
  expect(r.items.length).toBe(1);
  expect(r.items[0]!.cantidad).toBe(1);
  expect(r.avisos.join(" ")).toContain("aparece dos veces");
});

test("una hoja sin fila de fechas avisa en vez de fallar", () => {
  const r = leerExcelAlmacen([{ sheet: "ACCESORIOS", data: [["hola"]] }]);
  expect(r.items).toEqual([]);
  expect(r.avisos.length).toBe(1);
});

test("nombreCompleto y unidadDe", () => {
  expect(nombreCompleto("CHAPAS", "CHAPA PULSO")).toBe("CHAPA PULSO");
  expect(nombreCompleto("TIRADORES", "ALUMINO L 10CM")).toBe("TIRADORES ALUMINO L 10CM");
  expect(nombreCompleto("", "LIJAS")).toBe("LIJAS");
  expect(unidadDe("PAR CORREDERA TELESCÒPICA 10'")).toBe("par");
  expect(unidadDe("WAIPE X BOLSA")).toBe("bolsa");
});
