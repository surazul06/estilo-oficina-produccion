import { test, expect } from "bun:test";
import { aCsv, listadoCorte, metrosCanto, type ItemCorte, type PiezaCorte } from "./listado-corte";

const G = "grueso", D = "delgado";
const pz = (descripcion: string, largoMm: number, anchoMm: number, cantidadPorUnidad: number, cantos: [string | null, string | null, string | null, string | null] = [null, null, null, null], o: Partial<PiezaCorte> = {}): PiezaCorte => ({
  descripcion, materialId: "mel", claveColor: "melamina", largoMm, anchoMm, cantidadPorUnidad, respetarVeta: false,
  cantoL1: cantos[0] as PiezaCorte["cantoL1"], cantoL2: cantos[1] as PiezaCorte["cantoL2"], cantoA1: cantos[2] as PiezaCorte["cantoA1"], cantoA2: cantos[3] as PiezaCorte["cantoA2"], ...o,
});
// Cajonera de los ejemplos de Planta: las marcas G y D tal como se leen en el listado a mano.
const CAJONERA = [
  pz("Techo", 400, 450, 1, [G, G, G, G]), pz("Piso", 400, 430, 1, [D, D, D, D]), pz("Patas", 554, 430, 2, [D, D, null, null]),
  pz("Respaldo", 554, 364, 1), pz("Tapas", 394, 182, 3, [G, G, G, G]),
  pz("LC 400", 400, 140, 6, [D, D, D, null]), pz("LC 301", 301, 140, 6, [D, D, null, null]), pz("FC", 363, 301, 3),
];
const item = (o: Partial<ItemCorte> = {}): ItemCorte => ({ itemId: "i1", estado: "aprobado_tecnico", cantidad: 21, colores: { melamina: "panela" }, piezas: CAJONERA, ...o });
const filas = (items: ItemCorte[] = [item()]) => listadoCorte(items, "mel", "panela");
const fila = (largo: number, ancho: number, items?: ItemCorte[]) => filas(items).find((f) => f.largoMm === largo && f.anchoMm === ancho)!;

test("techo 400×450 con canto grueso en los 4 lados: 21 unidades", () =>
  expect(fila(400, 450)).toMatchObject({ cantidad: 21, cantoL1: "grueso", cantoL2: "grueso", cantoA1: "grueso", cantoA2: "grueso", descripcion: "Techo" }));

test("2 laterales de 554×430 por unidad → 42 piezas", () => expect(fila(554, 430).cantidad).toBe(42));

test("6 laterales de cajón de 400×140 por unidad → 126 piezas", () => expect(fila(400, 140).cantidad).toBe(126));

test("piezas iguales de dos ítems se agrupan sumando", () =>
  expect(fila(400, 450, [item(), item({ itemId: "i2", cantidad: 9 })]).cantidad).toBe(30));

test("piezas con las mismas medidas pero distinto canto no se agrupan", () => {
  const otra = item({ itemId: "i2", piezas: [pz("Techo liso", 400, 450, 1)] });
  expect(filas([item(), otra]).filter((f) => f.largoMm === 400 && f.anchoMm === 450).length).toBe(2);
});

test("un ítem observado o por revisar no aparece en el listado", () => {
  expect(filas([item({ estado: "observado" }), item({ itemId: "i2", estado: "por_revisar" })])).toEqual([]);
  expect(filas([item({ estado: "liberado" })]).length).toBe(8);
});

test("solo entran las piezas del material y del color pedidos", () => {
  expect(listadoCorte([item()], "otro", "panela")).toEqual([]);
  expect(listadoCorte([item()], "mel", "negro")).toEqual([]);
});

test("metros de canto grueso del techo: 2 × (0.4 + 0.45) × 21 = 35.7", () =>
  expect(metrosCanto(filas([item({ piezas: [CAJONERA[0]!] })])).grueso).toBeCloseTo(35.7));

test("canto delgado en L1 y L2 de 554×430 × 42 = 46.536 m", () =>
  expect(metrosCanto(filas([item({ piezas: [CAJONERA[2]!] })])).delgado).toBeCloseTo(46.536));

test("la cajonera completa: ≈ 275.7 m de canto delgado y ≈ 108.3 m de grueso según las marcas del listado", () => {
  const m = metrosCanto(filas());
  expect(m.delgado).toBeCloseTo(275.688, 2);
  expect(m.grueso).toBeCloseTo(108.276, 2);
});

test("el CSV tiene la cabecera y una línea por fila agrupada", () => {
  const f = filas();
  const lineas = aCsv(f).trim().split("\n");
  expect(lineas.length).toBe(f.length + 1);
  expect(lineas[0]).toBe("cantidad,largo,ancho,respetarVeta,L1,L2,A1,A2,descripcion");
  expect(lineas[1]).toBe("21,400,450,no,grueso,grueso,grueso,grueso,Techo");
});

test("el CSV protege comas y comillas en la descripción y marca la veta", () => {
  const f = filas([item({ piezas: [pz('Lateral "A", izq.', 500, 300, 1, [null, null, null, null], { respetarVeta: true })] })]);
  expect(aCsv(f).trim().split("\n")[1]).toBe('21,500,300,si,,,,,"Lateral ""A"", izq."');
});

test("una cantidad de ítem 0 o decimal lanza error", () => {
  expect(() => filas([item({ cantidad: 0 })])).toThrow();
  expect(() => filas([item({ cantidad: 2.5 })])).toThrow();
});

import { aCsvOptimizador } from "./listado-corte";
test("CSV para optimizador: columnas habituales, veta como lock/free y cantos en notes", () => {
  const csv = aCsvOptimizador([
    { cantidad: 21, largoMm: 400, anchoMm: 450, respetarVeta: true, cantoL1: "grueso", cantoL2: "grueso", cantoA1: null, cantoA2: "delgado", descripcion: "Techo / Tapa" },
    { cantidad: 3, largoMm: 363, anchoMm: 301, respetarVeta: false, cantoL1: null, cantoL2: null, cantoA1: null, cantoA2: null, descripcion: "FC, frente" },
  ], "Melamina 18 mm panela");
  expect(csv.split("\n")).toEqual([
    "name,length,width,qty,material,grain,notes",
    "Techo,400,450,21,Melamina 18 mm panela,lock,L1:grueso L2:grueso A2:delgado",
    '"FC, frente",363,301,3,Melamina 18 mm panela,free,',
    "",
  ]);
});
