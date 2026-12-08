import { test, expect } from "bun:test";
import { aCsvCompras, listaDeCompras, textoCompras, type LineaParaCompra } from "./compras";

const L = (o: Partial<LineaParaCompra> = {}): LineaParaCompra => ({
  materialNombre: "Melamina 18 mm", color: "Haya", unidad: "plancha", requerido: 8.25, stock: 3, faltante: 5.25, stockDesactualizado: false, ...o,
});

test("lo que falta se compra redondeado hacia arriba, en unidades enteras", () => {
  const r = listaDeCompras([L()]);
  expect(r.comprar).toEqual([{ materialNombre: "Melamina 18 mm", color: "Haya", unidad: "plancha", faltante: 5.25, comprar: 6 }]);
});

test("un faltante que ya es entero no se redondea de más (ni por errores de coma flotante)", () => {
  expect(listaDeCompras([L({ faltante: 4 })]).comprar[0]!.comprar).toBe(4);
  expect(listaDeCompras([L({ faltante: 0.1 + 0.2 + 3.7 })]).comprar[0]!.comprar).toBe(4); // 4.000000000000001
});

test("lo que no falta no aparece, y lo que no tiene stock cargado va aparte: hay que confirmarlo, no comprarlo", () => {
  const r = listaDeCompras([
    L({ faltante: 0 }),
    L({ materialNombre: "Regatón", color: null, unidad: "unidad", requerido: 80, stock: null, faltante: null }),
  ]);
  expect(r.comprar).toEqual([]);
  expect(r.confirmarStock).toEqual([{ materialNombre: "Regatón", color: null, unidad: "unidad", requerido: 80 }]);
});

test("un stock desactualizado se marca para confirmar aunque diga que alcanza", () => {
  const r = listaDeCompras([L({ faltante: 0, stockDesactualizado: true })]);
  expect(r.confirmarStock.length).toBe(1);
});

test("el texto para WhatsApp lista qué comprar y qué confirmar", () => {
  const t = textoCompras("CETPRO", listaDeCompras([L(), L({ materialNombre: "Regatón", color: null, unidad: "unidad", requerido: 80, stock: null, faltante: null })]));
  expect(t).toContain("Lista de compras · CETPRO");
  expect(t).toContain("- Melamina 18 mm (Haya): 6 plancha");
  expect(t).toContain("Confirmar stock con Almacén:");
  expect(t).toContain("- Regatón: necesita 80 unidad");
});

test("sin nada que comprar el texto lo dice con claridad", () => {
  expect(textoCompras("CETPRO", listaDeCompras([L({ faltante: 0 })]))).toContain("Nada que comprar");
});

test("el CSV trae material, color, unidad y cantidad a comprar, con comillas cuando hace falta", () => {
  const csv = aCsvCompras(listaDeCompras([L({ materialNombre: 'Tubo 1" x 1.2' })]));
  expect(csv.split("\n")[0]).toBe("material,color,unidad,faltante,comprar");
  expect(csv).toContain('"Tubo 1"" x 1.2",Haya,plancha,5.25,6');
});

test("un stock desactualizado con faltante se confirma con Almacén y no se manda también a comprar", () => {
  const r = listaDeCompras([L({ faltante: 5.25, stockDesactualizado: true })]);
  expect(r.confirmarStock.length).toBe(1);
  expect(r.comprar).toEqual([]);
});
