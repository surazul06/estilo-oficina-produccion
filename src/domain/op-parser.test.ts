import { test, expect } from "bun:test";
import { opDePrueba } from "./op-fixtura";
import { leerOrdenDePedido, type Fragmento } from "./op-parser";

const f = (texto: string, x: number, y: number, ancho = texto.length * 5.2): Fragmento => ({ texto, x, y, ancho, pagina: 1 });

test("lee los datos de cabecera: OP, cliente, proyecto y fechas", () => {
  const r = leerOrdenDePedido(opDePrueba());
  expect(r.codigoOp).toBe("Z0100-164");
  expect(r.cliente).toBe("CONSORCIO EJECUTOR A8");
  expect(r.proyecto).toBe("CETPRO GUADALUPE");
  expect(r.fechaInicio).toBe("2026-11-06");
  expect(r.fechaDespacho).toBe("2026-12-02");
});

test("lee cada ítem con su número, cantidad, unidad y la descripción completa aunque ocupe varias líneas", () => {
  const r = leerOrdenDePedido(opDePrueba());
  expect(r.items.map((i) => [i.numero, i.cantidad, i.unidad])).toEqual([[1, 20, "unidad"], [2, 11, "unidad"], [3, 10, "unidad"]]);
  expect(r.items[0]!.descripcion).toBe("MESAS DE MELAMINE DE 18mm 65x65x80 CON PARANTES METALICOS (A) METAL MELAMINA 18MM CON PORTA CPU Y PORTA TECLADO");
  expect(r.items[1]!.descripcion).toBe("ESCRITORIO PARA DOCENTES DE MELAMINA DE 18mm 120X60x80 CON 02 CAJONES");
});

test("la columna 'ADJUNTA' (PLANO) no entra en la descripción", () => {
  const r = leerOrdenDePedido(opDePrueba());
  expect(r.items.every((i) => !i.descripcion.includes("PLANO"))).toBe(true);
});

test("lee la ficha de colores de cada ítem: melamina, canto, metal y regatones; los guiones no son color", () => {
  const r = leerOrdenDePedido(opDePrueba());
  expect(r.items[0]!.colores).toEqual({ melamina: "Haya", canto: "Negro", metal: "RAL negro texturado", regaton: "Negro" });
  expect(r.items[2]!.colores).toEqual({ asiento: "Negro", respaldo: "Negro", metal: "RAL negro texturado", regaton: "Negro" });
  expect(r.items[1]!.colores).toEqual({}); // sin fila en la ficha: no se inventa nada
});

test("compara la suma de cantidades con el total que trae el documento y avisa si no coincide", () => {
  const r = leerOrdenDePedido(opDePrueba());
  expect(r.totalDeclarado).toBe(217);
  expect(r.avisos.some((a) => /suma de las cantidades.*41.*217/i.test(a))).toBe(true);
});

test("si la suma coincide con el total declarado no hay aviso de suma", () => {
  const frag = opDePrueba().map((x) => (x.texto === "217" ? { ...x, texto: "41" } : x));
  const r = leerOrdenDePedido(frag);
  expect(r.totalDeclarado).toBe(41);
  expect(r.avisos.some((a) => /suma/i.test(a))).toBe(false);
});

test("el total declarado no se confunde con la cantidad del último ítem", () => {
  const r = leerOrdenDePedido(opDePrueba());
  expect(r.items.at(-1)!.cantidad).toBe(10);
});

test("un ítem sin cantidad legible se avisa y no se inventa", () => {
  const frag = opDePrueba().filter((x) => !(x.texto === "11" && x.pagina === 1));
  const r = leerOrdenDePedido(frag);
  expect(r.items[1]!.cantidad).toBeNull();
  expect(r.avisos.some((a) => /ítem 2.*cantidad/i.test(a))).toBe(true);
});

test("un documento sin la tabla de ítems devuelve vacío con un aviso claro, sin fallar", () => {
  const r = leerOrdenDePedido([f("Hola", 10, 10, 20)]);
  expect(r.items).toEqual([]);
  expect(r.avisos.some((a) => /no encontré la tabla de ítems/i.test(a))).toBe(true);
});

test("los números sueltos que no siguen la numeración 1, 2, 3… (por ejemplo un número de página) no son ítems", () => {
  const frag = [...opDePrueba(), f("45", 72, 300, 8)];
  const r = leerOrdenDePedido(frag);
  expect(r.items.length).toBe(3);
});

test("sin ficha de colores igual lee los ítems y avisa que faltan los colores", () => {
  const r = leerOrdenDePedido(opDePrueba().filter((x) => x.pagina === 1));
  expect(r.items.length).toBe(3);
  expect(r.items.every((i) => Object.keys(i.colores).length === 0)).toBe(true);
  expect(r.avisos.some((a) => /ficha de colores/i.test(a))).toBe(true);
});
