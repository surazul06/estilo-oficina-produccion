import { test, expect } from "bun:test";
import { parsearCsvMateriales } from "./csv-materiales";

const CABECERA = "nombre,tipo,unidadCompra,unidadConsumo,factorConversion,merma";

test("CSV: una fila inválida no impide importar las válidas", () => {
  const r = parsearCsvMateriales(`${CABECERA}\nMelamina Haya,tablero,plancha,m2,4,0.1\nMalo,tubo,barra,m,0,0\n`);
  expect(r.validos.length).toBe(1);
  expect(r.validos[0]).toMatchObject({ nombre: "Melamina Haya", tipo: "tablero", factorConversion: 4, merma: 0.1 });
  expect(r.errores).toEqual([{ fila: 3, mensaje: expect.stringContaining("factorConversion") }]);
});

test("CSV: respeta comillas, comas dentro del texto y comillas escapadas", () => {
  const r = parsearCsvMateriales(`${CABECERA}\n"Tubo 1"" x 6 m, negro",tubo,barra,m,6,0\n`);
  expect(r.validos[0]!.nombre).toBe('Tubo 1" x 6 m, negro');
});

test("CSV: acepta BOM de Excel, saltos de línea de Windows y líneas vacías al final", () => {
  const r = parsearCsvMateriales(`﻿${CABECERA}\r\nRegatón,accesorio,unidad,unidad,1,0\r\n\r\n`);
  expect(r.errores).toEqual([]);
  expect(r.validos.length).toBe(1);
});

test("CSV: las columnas opcionales de espesor y plancha se leen", () => {
  const r = parsearCsvMateriales(`${CABECERA},espesorMm,planchaLargoMm,planchaAnchoMm\nMelamina 18,tablero,plancha,m2,5.246,0.1,18,2440,2150\n`);
  expect(r.validos[0]).toMatchObject({ espesorMm: 18, planchaLargoMm: 2440, planchaAnchoMm: 2150 });
});

test("CSV: sin una columna obligatoria no se importa nada", () => {
  const r = parsearCsvMateriales("nombre,tipo\nX,tablero\n");
  expect(r.validos).toEqual([]);
  expect(r.errores[0]).toMatchObject({ fila: 1, mensaje: expect.stringContaining("unidadCompra") });
});

test("CSV: tipo desconocido y merma fuera de rango se reportan por fila", () => {
  const r = parsearCsvMateriales(`${CABECERA}\nA,madera,plancha,m2,4,0.1\nB,tablero,plancha,m2,4,1.5\n`);
  expect(r.validos).toEqual([]);
  expect(r.errores.map((e) => e.fila)).toEqual([2, 3]);
});
