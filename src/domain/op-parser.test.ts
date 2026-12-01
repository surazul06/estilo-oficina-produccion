import { test, expect } from "bun:test";
import { leerOrdenDePedido, type Fragmento } from "./op-parser";

let pag = 1;
const f = (texto: string, x: number, y: number, ancho = texto.length * 5.2): Fragmento => ({ texto, x, y, ancho, pagina: pag });

/** Una OP como la de Estilo Oficina: cabecera, tabla de ítems (página 1) y ficha de colores (página 2). Coordenadas tomadas de una OP real. */
function opDePrueba(): Fragmento[] {
  pag = 1;
  const p1 = [
    f("Orden de Pedido N°:", 53, 454, 99), f("Z0100-164", 381, 454, 51), f("6/11/2026", 638, 454, 52),
    f("Cliente:", 52, 442, 25), f("CONSORCIO EJECUTOR A8", 100, 442, 108),
    f("Proyecto:", 52, 425, 32), f("CETPRO GUADALUPE", 100, 426, 64),
    f("Fecha de", 553, 410, 24), f("despacho:", 553, 401, 28),
    f("Fecha de inicio:", 52, 406, 43), f("6/11/2026", 179, 406, 29), f("2/12/2026", 639, 406, 29),
    f("ITEM", 67, 370, 16), f("CODIGO", 110, 370, 25), f("U.M", 163, 370, 13), f("CANTIDAD", 201, 370, 32), f("DESCRIPCIÓN", 376, 370, 41), f("ADJUNTA", 615, 370, 29),
    // 1: descripción en dos líneas, con el número en medio
    f("1", 72, 354, 4), f("unidad", 159, 354, 20), f("20", 213, 354, 7),
    f("MESAS DE MELAMINE DE 18mm", 242, 359, 100), f("65x65x80", 342, 359, 30), f("CON PARANTES METALICOS (A) METAL MELAMINA 18MM", 374, 359, 190), f("CON PORTA CPU Y PORTA TECLADO", 242, 349, 140), f("PLANO", 619, 355, 21),
    f("2", 72, 338, 4), f("unidad", 159, 338, 20), f("11", 213, 338, 7),
    f("ESCRITORIO PARA DOCENTES DE MELAMINA DE 18mm", 242, 338, 160), f("120X60x80", 409, 338, 36), f("CON 02 CAJONES", 445, 338, 60), f("PLANO", 619, 338, 21),
    f("3", 72, 327, 4), f("unidad", 159, 327, 20), f("10", 213, 327, 7), f("SILLA PARA DOCENTES (MODELO PRISMA)", 242, 327, 150), f("PLANO", 619, 327, 21),
    f("217", 211, 316, 11), // total declarado = suma de las cantidades (20 + 11 + 10 = 41 en esta prueba, se ajusta por prueba)
  ];
  pag = 2;
  const p2 = [
    f("FICHA DE COLORES Z0100-164", 327, 518, 146),
    f("ITEM", 54, 496, 14), f("COD.", 78, 496, 14), f("U.M", 115, 496, 12), f("CANTIDAD", 148, 496, 29), f("DESCRIPCIÓN", 280, 496, 36),
    f("ASIENTO", 423, 496, 24), f("RESPALDO", 460, 496, 28), f("MELAMINA", 516, 496, 31), f("CANTO", 586, 496, 19), f("METALICO", 644, 496, 28), f("REGATONES", 707, 496, 33),
    f("1", 59, 478, 3), f("Unidad", 110, 478, 19), f("20", 158, 477, 7),
    f("MESAS DE MELAMINE DE 18mm 65x65x80 CON PARANTES METALICOS (A) METAL", 184, 482, 213), f("MELAMINA 18MM CON PORTA CPU Y PORTA TECLADO", 184, 473, 144),
    f("-", 434, 478, 2), f("-", 473, 478, 2), f("MELAMINA 18MM", 495, 482, 49), f("COLOR", 549, 482, 18), f("HAYA", 524, 473, 15),
    f("NEGRO", 586, 478, 19), f("RAL NEGRO TEXTURADO", 626, 478, 64), f("NEGRO", 713, 478, 19),
    f("3", 59, 425, 3), f("Unidad", 110, 425, 19), f("10", 158, 425, 7), f("SILLA PARA DOCENTES ALT. ASIENTO 50CM (MODELO PRISMA)", 184, 425, 165),
    f("NEGRO", 425, 425, 19), f("NEGRO", 464, 425, 19), f("-", 531, 425, 2), f("-", 594, 425, 2), f("RAL NEGRO TEXTURADO", 626, 425, 64), f("NEGRO", 713, 425, 19),
  ];
  return [...p1, ...p2];
}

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
