import { test, expect } from "bun:test";
import { etiquetasDeItem, textoCantos } from "./etiquetas";
import type { ItemCorte, PiezaCorte } from "./listado-corte";

const pieza = (o: Partial<PiezaCorte> = {}): PiezaCorte => ({
  descripcion: "Tablero superior", materialId: "mel", claveColor: "melamina", largoMm: 650, anchoMm: 650, cantidadPorUnidad: 1, respetarVeta: false,
  cantoL1: "grueso", cantoL2: "grueso", cantoA1: "grueso", cantoA2: "grueso", ...o,
});
const item = (o: Partial<ItemCorte> = {}): ItemCorte => ({ itemId: "i1", estado: "aprobado_tecnico", cantidad: 2, colores: { melamina: "Haya" }, piezas: [pieza(), pieza({ descripcion: "Base", largoMm: 400, anchoMm: 275, cantidadPorUnidad: 2, cantoL1: null, cantoL2: null, cantoA1: "delgado", cantoA2: null })], ...o });
const nombre = (id: string) => (id === "mel" ? "Melamina 18 mm" : id);

test("una etiqueta por cada pieza física: piezas por unidad × cantidad del ítem", () => {
  const e = etiquetasDeItem(item(), nombre);
  expect(e.length).toBe(6); // (1 + 2) piezas × 2 unidades
});

test("las etiquetas salen agrupadas por mueble, con su número de mueble y de pieza", () => {
  const e = etiquetasDeItem(item(), nombre);
  expect(e.map((x) => [x.mueble, x.piezaNumero, x.descripcion])).toEqual([
    [1, 1, "Tablero superior"], [1, 2, "Base"], [1, 3, "Base"],
    [2, 1, "Tablero superior"], [2, 2, "Base"], [2, 3, "Base"],
  ]);
  expect(e[0]).toMatchObject({ totalMuebles: 2, totalPiezas: 3 });
});

test("cada etiqueta lleva medidas, material con su color y cantos", () => {
  const [a, b] = etiquetasDeItem(item(), nombre);
  expect(a).toMatchObject({ largoMm: 650, anchoMm: 650, material: "Melamina 18 mm", color: "Haya", cantos: "L1, L2, A1, A2 grueso" });
  expect(b).toMatchObject({ largoMm: 400, anchoMm: 275, cantos: "A1 delgado" });
});

test("los cantos se resumen por tipo y sin canto lo dice", () => {
  expect(textoCantos({ cantoL1: "grueso", cantoL2: null, cantoA1: "delgado", cantoA2: "grueso" })).toBe("L1, A2 grueso · A1 delgado");
  expect(textoCantos({ cantoL1: null, cantoL2: null, cantoA1: null, cantoA2: null })).toBe("Sin canto");
});

test("un ítem que no está aprobado no tiene etiquetas", () => {
  expect(etiquetasDeItem(item({ estado: "por_revisar" }), nombre)).toEqual([]);
});

test("el color de la etiqueta sale del color del ítem para esa clave; sin clave no hay color", () => {
  const e = etiquetasDeItem(item({ piezas: [pieza({ claveColor: null })] }), nombre);
  expect(e[0]!.color).toBeNull();
});

test("cada etiqueta lleva la versión del despiece con que se imprimió (para que un QR viejo se note)", () => {
  expect(etiquetasDeItem(item({ versionId: "v7" }), nombre).every((x) => x.versionId === "v7")).toBe(true);
  expect(etiquetasDeItem(item(), nombre)[0]!.versionId).toBeNull();
});
