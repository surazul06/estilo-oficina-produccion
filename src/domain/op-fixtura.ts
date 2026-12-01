// OP sintética con la forma de una real (coordenadas tomadas de una Orden de Pedido de Estilo Oficina). Solo para pruebas.
import type { Fragmento } from "./op-parser";

let pag = 1;
const f = (texto: string, x: number, y: number, ancho = texto.length * 5.2): Fragmento => ({ texto, x, y, ancho, pagina: pag });

/** Una OP como la de Estilo Oficina: cabecera, tabla de ítems (página 1) y ficha de colores (página 2). Coordenadas tomadas de una OP real. */
export function opDePrueba(): Fragmento[] {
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

