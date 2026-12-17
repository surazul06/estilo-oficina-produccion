import { test, expect } from "bun:test";
import { analizarCargaStock, detectarDelimitador, type MaterialConocido } from "./carga-stock";

const conocidos: MaterialConocido[] = [
  { id: "m1", nombre: "Melamina 18 mm", unidadCompra: "plancha", ubicacion: null, stock: [{ color: "Haya", cantidad: 10 }, { color: "Negro", cantidad: 4 }] },
  { id: "m2", nombre: "Tubo redondo 1 pulgada", unidadCompra: "barra", ubicacion: "Estante 2", stock: [] },
  { id: "m3", nombre: "Pintura al horno", unidadCompra: "kg", ubicacion: null, stock: [{ color: null, cantidad: 2.5 }] },
];

test("detecta el separador: tabulación al pegar desde Excel, «;» en el CSV de Excel en español, «,» por defecto", () => {
  expect(detectarDelimitador("material\tcantidad\n")).toBe("\t");
  expect(detectarDelimitador("material;cantidad;color\n")).toBe(";");
  expect(detectarDelimitador("material,cantidad\n")).toBe(",");
});

test("clasifica cada fila: crea, actualiza, sin cambio, no encontrada y con error", () => {
  const csv = [
    "material,cantidad,color,unidad",
    "melamina 18 MM,12,haya,plancha", // actualiza (sin importar mayúsculas ni tildes)
    "Melamina 18 mm,4,Negro,", // sin cambio
    "Melamina 18 mm,7,Gris,", // crea (color nuevo)
    "Tubo redondo 1 pulgada,3,,plancha", // unidad distinta
    "Tubo redondo 1 pulgada,2.5,,", // media barra
    "Pintura al horno,3.5,,kg", // decimal permitido
    "Tornillo 2 pulgadas,100,,", // no existe
    "Melamina 18 mm,99,Gris,", // repetida en el archivo
    "Melamina 18 mm,-1,Rojo,", // cantidad inválida
    ",5,,", // sin nombre
  ].join("\n");
  const { filas } = analizarCargaStock(csv, conocidos);
  expect(filas.map((f) => f.accion)).toEqual(["actualiza", "sin_cambio", "crea", "error", "error", "actualiza", "no_encontrado", "error", "error", "error"]);
  expect(filas[0]).toMatchObject({ materialId: "m1", antes: 10, cantidad: 12, color: "haya" });
  expect(filas[2]).toMatchObject({ antes: null, cantidad: 7 });
  expect(filas[3]!.mensaje).toContain("barra");
  expect(filas[6]!.parecidos).toEqual([]);
  expect(filas[7]!.mensaje).toContain("ya aparecen");
});

test("sugiere materiales parecidos cuando el nombre no coincide", () => {
  const { filas } = analizarCargaStock("material,cantidad\nMelamina 15 mm,3", conocidos);
  expect(filas[0]).toMatchObject({ accion: "no_encontrado", parecidos: ["Melamina 18 mm"] });
});

test("acepta Excel en español: separador «;» y coma decimal; y pegado con tabulaciones", () => {
  const a = analizarCargaStock("material;cantidad\nPintura al horno;1,5", conocidos).filas;
  expect(a[0]).toMatchObject({ accion: "actualiza", cantidad: 1.5 });
  const b = analizarCargaStock("Material\tStock\tColor\nMelamina 18 mm\t5\tHaya", conocidos).filas;
  expect(b[0]).toMatchObject({ accion: "actualiza", cantidad: 5, antes: 10 });
});

test("cambiar solo la ubicación cuenta como actualización; sin las columnas obligatorias se rechaza el archivo", () => {
  const { filas } = analizarCargaStock("material,cantidad,color,ubicacion\nMelamina 18 mm,10,Haya,Estante 5", conocidos);
  expect(filas[0]).toMatchObject({ accion: "actualiza", ubicacion: "Estante 5" });
  expect(analizarCargaStock("nombre,precio\nX,1", conocidos).errorGeneral).toContain("material");
});
