import { test, expect } from "bun:test";
import {
  explotarMateriales, necesidadesPorItem, piezasPorArea, areaPiezasM2, verificarOptimizado,
  type ComponenteModelo, type ItemCalculo, type MaterialCalculo,
} from "./explosion";
import { ErrorDominio } from "./errores";

const tablero: MaterialCalculo = { id: "mel", nombre: "Melamina 18 mm", factorConversion: 4, merma: 0.1 };
const regaton: MaterialCalculo = { id: "reg", nombre: "Regatón", factorConversion: 1, merma: 0 };
const tubo: MaterialCalculo = { id: "tubo", nombre: "Tubo 1\"", factorConversion: 6, merma: 0 };
const AHORA = new Date("2026-11-30T12:00:00Z");
const DIA = 24 * 60 * 60 * 1000;

const comp = (o: Partial<ComponenteModelo> = {}): ComponenteModelo => ({
  materialId: "mel", origen: "melamina", consumoPorUnidad: 1.5, claveColor: "melamina",
  descripcion: "Tablero", cantidadPorUnidad: 1, largoMm: null, anchoMm: null, ...o,
});
const item = (o: Partial<ItemCalculo> = {}): ItemCalculo => ({
  itemId: "i1", estado: "aprobado_tecnico", cantidad: 20, colores: { melamina: "Haya" }, componentes: [comp()], ...o,
});
const base = { materiales: [tablero, regaton, tubo], optimizados: [], stocks: [], ahora: AHORA };

test("estima planchas: 20 × 1.5 ÷ 4 × 1.1 = 8.25", () => {
  const { lineas } = explotarMateriales({ ...base, items: [item()] });
  expect(lineas.length).toBe(1);
  expect(lineas[0]!.estimado).toBeCloseTo(8.25);
  expect(lineas[0]!.color).toBe("Haya");
});

test("accesorio: 20 × 4 regatones = 80", () => {
  const regatones = comp({ materialId: "reg", origen: "metal", consumoPorUnidad: 4, claveColor: "regaton", descripcion: "Regatón" });
  const { lineas } = explotarMateriales({ ...base, items: [item({ componentes: [regatones] })] });
  expect(lineas[0]!.requerido).toBe(80);
  expect(lineas[0]!.color).toBeNull();
});

test("ignora ítems por revisar y observados", () => {
  const { lineas } = explotarMateriales({ ...base, items: [item({ estado: "por_revisar" }), item({ itemId: "i2", estado: "observado" })] });
  expect(lineas).toEqual([]);
});

test("incluye aprobado_tecnico y liberado y los suma en una sola línea", () => {
  const { lineas } = explotarMateriales({ ...base, items: [item(), item({ itemId: "i2", estado: "liberado" })] });
  expect(lineas.length).toBe(1);
  expect(lineas[0]!.estimado).toBeCloseTo(16.5);
});

test("el optimizado manda sobre la estimación", () => {
  const { lineas } = explotarMateriales({ ...base, items: [item()], optimizados: [{ materialId: "mel", color: "Haya", cantidad: 9 }] });
  expect(lineas[0]!.requerido).toBe(9);
  expect(lineas[0]!.origenDato).toBe("optimizado");
  expect(lineas[0]!.optimizado).toBe(9);
  expect(lineas[0]!.estimado).toBeCloseTo(8.25);
});

test("separa por color: Haya y Blanco son líneas distintas", () => {
  const { lineas } = explotarMateriales({ ...base, items: [item(), item({ itemId: "i2", colores: { melamina: "Blanco" } })] });
  expect(lineas.map((l) => l.color).sort()).toEqual(["Blanco", "Haya"]);
});

test("faltante = max(0, requerido − stock)", () => {
  const stock = (cantidad: number) => [{ materialId: "mel", color: "Haya", cantidad, actualizadoEn: AHORA }];
  expect(explotarMateriales({ ...base, items: [item()], stocks: stock(10) }).lineas[0]!.faltante).toBe(0);
  expect(explotarMateriales({ ...base, items: [item()], stocks: stock(5) }).lineas[0]!.faltante).toBeCloseTo(3.25);
});

test("sin registro de stock para ese material y color → faltante null", () => {
  const { lineas } = explotarMateriales({ ...base, items: [item()], stocks: [{ materialId: "mel", color: "Blanco", cantidad: 99, actualizadoEn: AHORA }] });
  expect(lineas[0]!.stock).toBeNull();
  expect(lineas[0]!.faltante).toBeNull();
});

test("el stock se compara por color: 5 Negro y 10 Griss; 8 de cada uno → falta 3 de Negro y nada de Griss", () => {
  const { lineas } = explotarMateriales({
    ...base,
    items: [item({ colores: { melamina: "Negro" } }), item({ itemId: "i2", colores: { melamina: "Griss" } })],
    optimizados: [{ materialId: "mel", color: "Negro", cantidad: 8 }, { materialId: "mel", color: "Griss", cantidad: 8 }],
    stocks: [
      { materialId: "mel", color: "Negro", cantidad: 5, actualizadoEn: AHORA },
      { materialId: "mel", color: "Griss", cantidad: 10, actualizadoEn: AHORA },
    ],
  });
  expect(lineas.find((l) => l.color === "Negro")!.faltante).toBe(3);
  expect(lineas.find((l) => l.color === "Griss")!.faltante).toBe(0);
});

test("stock de hace 31 días con vigencia 30 → desactualizado; de hace 1 día → vigente", () => {
  const con = (dias: number) => explotarMateriales({ ...base, items: [item()], stocks: [{ materialId: "mel", color: "Haya", cantidad: 5, actualizadoEn: new Date(AHORA.getTime() - dias * DIA) }] }).lineas[0]!;
  expect(con(31).stockDesactualizado).toBe(true);
  expect(con(1).stockDesactualizado).toBe(false);
});

test("piezas de terceros no consumen material y salen como pedido", () => {
  const asiento = comp({ materialId: null, origen: "tercero", consumoPorUnidad: 1, claveColor: "asiento", descripcion: "Asiento polipropileno" });
  const res = explotarMateriales({ ...base, items: [item({ cantidad: 62, componentes: [asiento] })] });
  expect(res.lineas).toEqual([]);
  expect(res.pedidosTerceros).toEqual([{ itemId: "i1", descripcion: "Asiento polipropileno", cantidad: 62 }]);
});

test("factorConversion 0 lanza ErrorDominio", () =>
  expect(() => explotarMateriales({ ...base, materiales: [{ ...tablero, factorConversion: 0 }], items: [item()] })).toThrow(ErrorDominio));

test("merma fuera de 0–1 lanza ErrorDominio", () =>
  expect(() => explotarMateriales({ ...base, materiales: [{ ...tablero, merma: 1.5 }], items: [item()] })).toThrow(ErrorDominio));

test("cantidad 0, negativa o decimal lanza ErrorDominio", () => {
  for (const cantidad of [0, -1, 2.5]) {
    expect(() => explotarMateriales({ ...base, items: [item({ cantidad })] })).toThrow(ErrorDominio);
  }
});

test("un material desconocido lanza ErrorDominio", () =>
  expect(() => explotarMateriales({ ...base, materiales: [], items: [item()] })).toThrow(ErrorDominio));

test("piezasPorArea(metal) lista solo piezas de metal con su total", () => {
  const pata = comp({ materialId: "tubo", origen: "metal", cantidadPorUnidad: 4, claveColor: "metal", descripcion: "Pata" });
  const items = [item({ componentes: [comp(), pata] }), item({ itemId: "i2", estado: "observado", componentes: [pata] })];
  expect(piezasPorArea(items, "metal")).toEqual([{ itemId: "i1", materialId: "tubo", descripcion: "Pata", cantidadTotal: 80 }]);
});

test("areaPiezasM2: 21 techos de 400×450 = 3.78 m²", () => {
  const techo = comp({ cantidadPorUnidad: 1, largoMm: 400, anchoMm: 450, descripcion: "Techo" });
  const items = [item({ cantidad: 21, colores: { melamina: "panela" }, componentes: [techo] })];
  expect(areaPiezasM2(items, "mel", "panela")).toBeCloseTo(3.78);
  expect(areaPiezasM2(items, "mel", "otro color")).toBe(0);
  expect(areaPiezasM2([item({ estado: "observado", cantidad: 21, colores: { melamina: "panela" }, componentes: [techo] })], "mel", "panela")).toBe(0);
});

test("45.4 m² en planchas de 5.246 m²: 9 planchas → mínimo 9 y muy_ajustado (96 %)", () => {
  const r = verificarOptimizado({ areaPiezasM2: 45.4, areaPlanchaM2: 5.246, planchas: 9 });
  expect(r).toMatchObject({ minimoTeorico: 9, aviso: "muy_ajustado" });
  expect(r.utilizacion).toBeCloseTo(0.9616, 3);
});

test("8 planchas para 45.4 m² → por_debajo_del_minimo", () =>
  expect(verificarOptimizado({ areaPiezasM2: 45.4, areaPlanchaM2: 5.246, planchas: 8 }).aviso).toBe("por_debajo_del_minimo"));

test("10 planchas para 45.4 m² → ninguno", () =>
  expect(verificarOptimizado({ areaPiezasM2: 45.4, areaPlanchaM2: 5.246, planchas: 10 }).aviso).toBe("ninguno"));

test("el umbral de aprovechamiento es configurable", () =>
  expect(verificarOptimizado({ areaPiezasM2: 45.4, areaPlanchaM2: 5.246, planchas: 9, umbralUtilizacion: 0.97 }).aviso).toBe("ninguno"));

test("planchas 0 o área de plancha 0 lanzan ErrorDominio", () => {
  expect(() => verificarOptimizado({ areaPiezasM2: 10, areaPlanchaM2: 5.246, planchas: 0 })).toThrow(ErrorDominio);
  expect(() => verificarOptimizado({ areaPiezasM2: 10, areaPlanchaM2: 0, planchas: 2 })).toThrow(ErrorDominio);
});

test("un optimizado desactualizado no se aplica: manda la estimación y la línea lo marca", () => {
  const { lineas } = explotarMateriales({ ...base, items: [item()], optimizados: [{ materialId: "mel", color: "Haya", cantidad: 3, desactualizado: true }] });
  expect(lineas[0]!.requerido).toBeCloseTo(8.25);
  expect(lineas[0]).toMatchObject({ origenDato: "estimado", optimizado: 3, optimizadoDesactualizado: true });
});

test("un optimizado vigente no se marca como desactualizado", () => {
  const { lineas } = explotarMateriales({ ...base, items: [item()], optimizados: [{ materialId: "mel", color: "Haya", cantidad: 9 }] });
  expect(lineas[0]).toMatchObject({ requerido: 9, optimizadoDesactualizado: false });
});

test("un optimizado sin estimación (por ejemplo, barras de tubo) aparece como línea con estimado 0", () => {
  const { lineas } = explotarMateriales({ ...base, items: [], optimizados: [{ materialId: "tubo", color: null, cantidad: 7 }] });
  expect(lineas).toMatchObject([{ materialId: "tubo", estimado: 0, requerido: 7, origenDato: "optimizado" }]);
});

test("el color se compara sin mayúsculas ni tildes: item 'Negro', optimizado 'negro', stock 'NEGRO'", () => {
  const r = explotarMateriales({
    ...base, items: [item({ colores: { melamina: "Negro" } })],
    optimizados: [{ materialId: "mel", color: "negro", cantidad: 8 }],
    stocks: [{ materialId: "mel", color: "NEGRO", cantidad: 5, actualizadoEn: AHORA }],
  });
  expect(r.lineas.length).toBe(1);
  expect(r.lineas[0]).toMatchObject({ color: "Negro", origenDato: "optimizado", requerido: 8, stock: 5, faltante: 3 });
});

test("areaPiezasM2 compara el color sin distinguir mayúsculas", () => {
  const techo = comp({ cantidadPorUnidad: 1, largoMm: 400, anchoMm: 450 });
  expect(areaPiezasM2([item({ cantidad: 21, colores: { melamina: "Panela" }, componentes: [techo] })], "mel", "panela")).toBeCloseTo(3.78);
});

test("una pieza de metal sin consumo estimado no aporta estimación ni falla; el optimizado de Planta sí cuenta", () => {
  const metal = comp({ materialId: "tubo", origen: "metal", consumoPorUnidad: null, claveColor: "metal", descripcion: "Pata" });
  const sinOptimizado = explotarMateriales({ ...base, items: [item({ colores: { metal: "Negro" }, componentes: [metal] })] });
  expect(sinOptimizado.lineas).toEqual([]);
  const conOptimizado = explotarMateriales({
    ...base, items: [item({ colores: { metal: "Negro" }, componentes: [metal] })],
    optimizados: [{ materialId: "tubo", color: "Negro", cantidad: 12 }],
  });
  expect(conOptimizado.lineas[0]).toMatchObject({ requerido: 12, origenDato: "optimizado", estimado: 0 });
});

test("necesidadesPorItem: por cada ítem aprobado dice si hay material, si falta, si no hay dato de stock o si aún no hay cálculo", () => {
  const items = [
    item({ itemId: "a", colores: { melamina: "Haya", metal: "Negro" }, componentes: [
      comp({ materialId: "mel" }),
      comp({ materialId: "reg", origen: "metal", consumoPorUnidad: 4, claveColor: "regaton", descripcion: "Regatón", cantidadPorUnidad: 4 }),
      comp({ materialId: "tubo", origen: "metal", consumoPorUnidad: null, claveColor: "metal", descripcion: "Pata" }),
    ] }),
    item({ itemId: "pend", estado: "por_revisar" }),
  ];
  const r = explotarMateriales({
    ...base, items,
    stocks: [{ materialId: "mel", color: "Haya", cantidad: 3, actualizadoEn: AHORA }],
  });
  const n = necesidadesPorItem(items, r.lineas);
  expect(Object.keys(n)).toEqual(["a"]); // el ítem por revisar no tiene necesidades
  const por = Object.fromEntries(n.a!.map((x) => [x.materialId, x.estado]));
  expect(por).toEqual({ mel: "falta", reg: "sin_dato_stock", tubo: "sin_calculo" });
  expect(n.a!.find((x) => x.materialId === "mel")).toMatchObject({ color: "Haya", faltante: expect.any(Number), stock: 3 });
});

test("necesidadesPorItem: con stock suficiente el estado es 'hay'", () => {
  const items = [item()];
  const r = explotarMateriales({ ...base, items, stocks: [{ materialId: "mel", color: "Haya", cantidad: 100, actualizadoEn: AHORA }] });
  expect(necesidadesPorItem(items, r.lineas).i1![0]).toMatchObject({ estado: "hay", faltante: 0 });
});

test("necesidadesPorItem: un stock vencido se marca, aunque alcance en cantidad", () => {
  const items = [item()];
  const r = explotarMateriales({ ...base, items, stocks: [{ materialId: "mel", color: "Haya", cantidad: 100, actualizadoEn: new Date(AHORA.getTime() - 60 * DIA) }] });
  expect(necesidadesPorItem(items, r.lineas).i1![0]).toMatchObject({ estado: "hay", stockDesactualizado: true });
});

test("necesidadesPorItem con materiales: cada ítem trae su propia cantidad estimada de cada material", () => {
  const items = [
    item({ itemId: "a", cantidad: 20 }),
    item({ itemId: "b", cantidad: 10, componentes: [comp(), comp({ descripcion: "Panel", consumoPorUnidad: 0.5 })] }),
  ];
  const r = explotarMateriales({ ...base, items });
  const n = necesidadesPorItem(items, r.lineas, base.materiales);
  expect(n.a![0]!.estimado).toBeCloseTo(8.25); // 20 × 1.5 ÷ 4 × 1.1
  expect(n.b![0]!.estimado).toBeCloseTo(((10 * 1.5 + 10 * 0.5) / 4) * 1.1); // las dos piezas del mismo material se suman
  expect(r.lineas[0]!.estimado).toBeCloseTo(n.a![0]!.estimado! + n.b![0]!.estimado!); // y la suma por ítem es el total
});

test("necesidadesPorItem: si una pieza del material no tiene consumo, no se da una cantidad a medias (null)", () => {
  const items = [item({ colores: { metal: "Negro" }, componentes: [
    comp({ materialId: "tubo", origen: "metal", claveColor: "metal", consumoPorUnidad: 2 }),
    comp({ materialId: "tubo", origen: "metal", claveColor: "metal", consumoPorUnidad: null, descripcion: "Pata" }),
  ] })];
  const r = explotarMateriales({ ...base, items });
  expect(necesidadesPorItem(items, r.lineas, base.materiales).i1![0]!.estimado).toBeNull();
});

test("necesidadesPorItem sin materiales no calcula cantidades (null)", () => {
  const items = [item()];
  const r = explotarMateriales({ ...base, items });
  expect(necesidadesPorItem(items, r.lineas).i1![0]!.estimado).toBeNull();
});

test("stock comprometido: lo que otros proyectos ya necesitan se descuenta del stock disponible", () => {
  // Este proyecto necesita 8.25 planchas; hay 10 en stock, pero otro proyecto ya cuenta con 6.
  const stocks = [{ materialId: "mel", color: "Haya", cantidad: 10, actualizadoEn: AHORA }];
  const solo = explotarMateriales({ ...base, items: [item()], stocks }).lineas[0]!;
  expect(solo.faltante).toBe(0);
  expect(solo.comprometidoOtros).toBe(0);
  expect(solo.disponible).toBe(10);

  const conOtro = explotarMateriales({ ...base, items: [item()], stocks, comprometido: [{ materialId: "mel", color: "haya", cantidad: 6 }] }).lineas[0]!; // "haya" = "Haya"
  expect(conOtro.comprometidoOtros).toBe(6);
  expect(conOtro.disponible).toBe(4);
  expect(conOtro.faltante).toBeCloseTo(4.25); // 8.25 − (10 − 6)
  expect(conOtro.stock).toBe(10); // el stock real no cambia
});

test("stock comprometido: nunca da un disponible negativo y solo cuenta el mismo material y color", () => {
  const stocks = [{ materialId: "mel", color: "Haya", cantidad: 3, actualizadoEn: AHORA }];
  const l = explotarMateriales({
    ...base, items: [item()], stocks,
    comprometido: [{ materialId: "mel", color: "Haya", cantidad: 50 }, { materialId: "mel", color: "Negro", cantidad: 99 }, { materialId: "reg", color: "Haya", cantidad: 99 }],
  }).lineas[0]!;
  expect(l.comprometidoOtros).toBe(50);
  expect(l.disponible).toBe(0);
  expect(l.faltante).toBeCloseTo(8.25);
});

test("stock comprometido: sin stock registrado sigue siendo 'sin dato' (null), no un faltante inventado", () => {
  const l = explotarMateriales({ ...base, items: [item()], comprometido: [{ materialId: "mel", color: "Haya", cantidad: 6 }] }).lineas[0]!;
  expect(l.faltante).toBeNull();
  expect(l.disponible).toBeNull();
});

test("una pieza de metal sin consumo cargado se avisa: el requerimiento no la calcula en silencio", () => {
  const sinConsumo = comp({ materialId: "tubo", origen: "metal", consumoPorUnidad: null, claveColor: null, descripcion: "Tubo del marco" });
  const { lineas, sinConsumo: avisos } = explotarMateriales({ ...base, items: [item({ componentes: [comp(), sinConsumo] })] });
  expect(lineas.map((l) => l.materialId)).toEqual(["mel"]);
  expect(avisos).toEqual([{ itemId: "i1", materialId: "tubo", descripcion: "Tubo del marco" }]);
});

test("si Planta ya registró el optimizado de ese material, la pieza sin consumo no se avisa", () => {
  const sinConsumo = comp({ materialId: "tubo", origen: "metal", consumoPorUnidad: null, claveColor: null, descripcion: "Tubo del marco" });
  const { sinConsumo: avisos } = explotarMateriales({
    ...base, items: [item({ componentes: [sinConsumo] })], optimizados: [{ materialId: "tubo", color: null, cantidad: 12 }],
  });
  expect(avisos).toEqual([]);
});

test("un ítem sin aprobar no genera avisos de consumo", () => {
  const sinConsumo = comp({ materialId: "tubo", origen: "metal", consumoPorUnidad: null, claveColor: null });
  expect(explotarMateriales({ ...base, items: [item({ estado: "por_revisar", componentes: [sinConsumo] })] }).sinConsumo).toEqual([]);
});
