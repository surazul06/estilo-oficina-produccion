import { test, expect } from "bun:test";
import { avisoDeAreas, resumenPorTipo, textoResumenPorTipo, tipoDeMueble, tiposCompatibles } from "./tipo-mueble";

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

import { avisoDeTipo } from "./tipo-mueble";

test("avisa cuando el modelo asignado es de otro tipo de mueble que la descripción", () => {
  const aviso = avisoDeTipo("ANAQUEL METALICO CON DIVISIONES HORIZONTALES 80X50X1.80", { categoria: "mesa", nombre: "Mesa de melamina con parantes metálicos, porta CPU y porta teclado 65×65×80" });
  expect(aviso).toMatch(/anaquel/);
  expect(aviso).toMatch(/mesa/);
});

test("no avisa cuando coinciden, cuando alguno no se puede clasificar o cuando son de la misma familia de estantes", () => {
  expect(avisoDeTipo("Mesa de melamina 100x50x80", { categoria: "mesa", nombre: "Mesa CPU" })).toBeNull();
  expect(avisoDeTipo("Pizarra acrílica", { categoria: "mesa", nombre: "Mesa" })).toBeNull(); // la descripción no se reconoce
  expect(avisoDeTipo("Mesa de melamina", { categoria: "cajonera", nombre: "Cajonera 3 cajones" })).toBeNull(); // el modelo no se reconoce
  expect(avisoDeTipo("ESTANTERIA METALICA 1.50x40x2.10", { categoria: "anaquel", nombre: "Anaquel metálico" })).toBeNull();
  expect(avisoDeTipo("LIBRERO DE MELAMINE", { categoria: "estante", nombre: "Estante de melamina" })).toBeNull();
});

test("si la categoría no dice el tipo se usa el nombre del modelo", () => {
  expect(avisoDeTipo("Silla Prisma docente", { categoria: "general", nombre: "Escritorio para docente" })).toMatch(/silla/);
});

test("el tipo es el de la primera palabra de la descripción: un mueble nombrado de pasada no cambia el principal", () => {
  expect(tipoDeMueble("Silla de polipropileno para escritorio de docente")).toBe("silla");
  expect(tipoDeMueble("Mesa auxiliar junto al armario")).toBe("mesa");
  expect(tipoDeMueble("Banca con asiento tipo silla")).toBe("banca");
});

test("armario, casillero y locker se nombran de forma intercambiable en la OP: no se rechaza el modelo correcto por eso", () => {
  expect(tiposCompatibles("Casillero metálico (locker) de 12 puertas", { categoria: "armario", nombre: "Armario metálico" })).toBe(true);
  expect(tiposCompatibles("Armario de melamina con puertas", { categoria: "casillero", nombre: "Casillero" })).toBe(true);
  // y lo que de verdad es de otro tipo sigue sin pasar
  expect(tiposCompatibles("Armario de melamina con puertas", { categoria: "mesa", nombre: "Mesa de melamina" })).toBe(false);
});

test("según la norma del Minedu, banca y taburete son tipos de silla: no se rechaza uno por el otro", () => {
  expect(tiposCompatibles("Banca metálica con asiento de madera", { categoria: "taburete", nombre: "Taburete" })).toBe(true);
  expect(tiposCompatibles("Taburete con respaldar movible", { categoria: "banca", nombre: "Banca" })).toBe(true);
  expect(tiposCompatibles("Banca metálica con asiento de madera", { categoria: "mesa", nombre: "Mesa" })).toBe(false);
});

test("una mesa con porta CPU o teclado es, para la norma, un escritorio para computadora: puede llevar un modelo de escritorio", () => {
  const escritorio = { categoria: "escritorio", nombre: "Escritorio para computadora" };
  expect(tiposCompatibles("Mesas de melamine 65x65x80 con porta CPU y porta teclado", escritorio)).toBe(true);
  expect(tiposCompatibles("Mesa de melamina para teclado", escritorio)).toBe(true);
  // una mesa común sigue sin poder llevar un escritorio, y al revés
  expect(tiposCompatibles("Mesa de melamina de 18 mm 100x200x75", escritorio)).toBe(false);
  expect(tiposCompatibles("Escritorio para docentes con 02 cajones", { categoria: "mesa", nombre: "Mesa de melamina con porta CPU" })).toBe(false);
});

test("una descripción que nombra otro mueble como componente o acompañante no bloquea el modelo del mueble principal ni del conjunto", () => {
  // «Escritorio con silla»: el principal es el escritorio; la silla va como acompañante
  expect(tiposCompatibles("Escritorio para docente con silla", { categoria: "escritorio", nombre: "Escritorio docente" })).toBe(true);
  // un conjunto nombra los dos muebles: sirve el modelo de cualquiera de los dos
  expect(tiposCompatibles("Juego de mesa y silla para alumno", { categoria: "silla", nombre: "Silla de alumno" })).toBe(true);
  expect(tiposCompatibles("Juego de mesa y silla para alumno", { categoria: "mesa", nombre: "Mesa de alumno" })).toBe(true);
  // pero un mueble solo mencionado como destino sigue sin valer (como «silla para escritorio»)
  expect(tiposCompatibles("Silla de polipropileno para escritorio de docente", { categoria: "escritorio", nombre: "Escritorio" })).toBe(false);
  expect(tiposCompatibles("Mesa auxiliar junto al armario", { categoria: "armario", nombre: "Armario" })).toBe(false);
  expect(tiposCompatibles("Anaquel metálico", { categoria: "mesa", nombre: "Mesa" })).toBe(false);
});
