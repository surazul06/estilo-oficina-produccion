import { test, expect } from "bun:test";
import { avisoDeAreas, resumenPorTipo, textoResumenPorTipo, tipoDeMueble } from "./tipo-mueble";

test("reconoce el tipo de mueble por la descripción de la OP", () => {
  const casos: [string, string][] = [
    ["Mesas de melamine de 18 mm 65x65x80 con parantes metálicos, porta CPU y porta teclado", "mesa"],
    ["ESCRITORIO PARA DOCENTES DE MELAMINA DE 18mm 120X60x80 CON 02 CAJONES", "escritorio"],
    ["Silla de polipropileno para alumnos (modelo Prisma)", "silla"],
    ["BANCA REDONDA METÁLICA CON ASIENTO DE MADERA D=0.30 H=0.80 (REGULABLE)", "banca"],
    ["Taburete con respaldar movible y nivelable", "taburete"],
    ["ANAQUEL METALICO CON DIVISIONES HORIZONTALES CADA 0.50 CM (4 niveles)", "anaquel"],
    ["ESTANTE DE MELAMINA 1.20x60x2.10", "estante"],
    ["ESTANTERIA METALICA DE 1.50x40x2.10 con 05 bandejas", "estante"],
    ["LIBRERO DE MELAMINE CON 05 DIVISIONES HORIZONTALES CADA 1.60x40x2.10", "librero"],
    ["Armario de melamina con puertas", "armario"],
    ["Pizarra acrílica", "otro"],
  ];
  for (const [texto, tipo] of casos) expect(tipoDeMueble(texto)).toBe(tipo as never);
});

test("el resumen agrupa por tipo, suma unidades y ordena de mayor a menor", () => {
  const r = resumenPorTipo([
    { tipo: "mesa", cantidad: 20 }, { tipo: "silla", cantidad: 62 }, { tipo: "mesa", cantidad: 14 }, { tipo: "silla", cantidad: 10 }, { tipo: "armario", cantidad: 1 },
  ]);
  expect(r).toEqual([{ tipo: "silla", unidades: 72, items: 2 }, { tipo: "mesa", unidades: 34, items: 2 }, { tipo: "armario", unidades: 1, items: 1 }]);
  expect(textoResumenPorTipo(r)).toBe("72 sillas · 34 mesas · 1 armario");
});

test("los plurales irregulares salen bien", () => {
  expect(textoResumenPorTipo([{ tipo: "anaquel", unidades: 6, items: 1 }, { tipo: "otro", unidades: 2, items: 1 }])).toBe("6 anaqueles · 2 otros");
});

test("avisa cuando la descripción menciona un material que el modelo no tiene", () => {
  expect(avisoDeAreas("ANAQUEL METALICO CON DIVISIONES", ["melamina"])).toMatch(/metal/i);
  expect(avisoDeAreas("Escritorio de melamine con 2 cajones", ["metal"])).toMatch(/melamina/i);
  expect(avisoDeAreas("Mesa de melamine con parantes metálicos", ["melamina"])).toMatch(/metal/i);
});

test("no avisa cuando todo coincide, cuando no hay modelo o cuando la descripción no dice el material", () => {
  expect(avisoDeAreas("Mesa de melamine con parantes metálicos", ["melamina", "metal"])).toBeNull();
  expect(avisoDeAreas("ANAQUEL METALICO", ["metal"])).toBeNull();
  expect(avisoDeAreas("ANAQUEL METALICO", [])).toBeNull();
  expect(avisoDeAreas("Silla Prisma", ["tercero", "metal"])).toBeNull();
});
