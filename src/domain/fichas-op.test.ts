import { test, expect } from "bun:test";
import { asignarFichas, type PaginaOP } from "./fichas-op";

// Estructura de la OP Z0100-164: pág. 1 tabla, pág. 2 ficha de colores, págs. 3–16 fichas técnicas (la 8 sin texto).
const REAL: PaginaOP[] = [
  { pagina: 1, fragmentos: 180, encabezado: "Orden de Pedido N°: Z0100-164" },
  { pagina: 2, fragmentos: 150, encabezado: "FICHA DE COLORES Z0100-164" },
  ...[3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16].map((p) => ({ pagina: p, fragmentos: 60, encabezado: "Vista Planta" })),
  { pagina: 8, fragmentos: 0, encabezado: "" },
].sort((a, b) => a.pagina - b.pagina);
const items13 = Array.from({ length: 13 }, (_, i) => ({ numero: i + 1 }));

test("cada ítem recibe la ficha que está en su mismo orden, saltando páginas sin contenido", () => {
  const r = asignarFichas(items13, REAL, 1);
  expect(r.porItem.get(1)).toBe(3);
  expect(r.porItem.get(5)).toBe(7);
  expect(r.porItem.get(6)).toBe(9); // la página 8 está vacía y no cuenta
  expect(r.porItem.get(13)).toBe(16);
  expect(r.porItem.size).toBe(13);
  expect(r.aviso).toBeNull();
});

test("si el número de fichas no coincide con el de ítems no se asigna nada y se avisa", () => {
  const out = asignarFichas(items13.slice(0, 12), REAL, 1);
  expect(out.porItem.size).toBe(0);
  expect(out.aviso).toMatch(/13 fichas/);
  expect(out.aviso).toMatch(/12 ítems/);
});

test("sin fichas no hay nada que asignar ni aviso que dar", () => {
  const out = asignarFichas(items13, REAL.slice(0, 2), 1);
  expect(out.porItem.size).toBe(0);
  expect(out.aviso).toBeNull();
});

test("si la tabla ocupa dos páginas, las fichas empiezan después de la última", () => {
  const paginas: PaginaOP[] = [
    { pagina: 1, fragmentos: 100, encabezado: "Orden de Pedido" }, { pagina: 2, fragmentos: 100, encabezado: "continuación" },
    { pagina: 3, fragmentos: 100, encabezado: "FICHA DE COLORES" }, { pagina: 4, fragmentos: 40, encabezado: "plano" }, { pagina: 5, fragmentos: 40, encabezado: "plano" },
  ];
  const out = asignarFichas([{ numero: 1 }, { numero: 2 }], paginas, 2);
  expect([...out.porItem.entries()]).toEqual([[1, 4], [2, 5]]);
});

// Cada ficha trae su cajetín: «Nombre», «Código» y «Cantidad».
const ficha = (pagina: number, nombre: string, cantidad: number): PaginaOP => ({
  pagina, fragmentos: 60, encabezado: "Planta", texto: `Planta | Nombre: | ${nombre} | Código: | X-1 | Cantidad: | ${cantidad} | Proyecto:`,
});
const tabla = (...p: PaginaOP[]): PaginaOP[] => [{ pagina: 1, fragmentos: 100, encabezado: "Orden de Pedido" }, ...p];

test("si la ficha trae la misma cantidad y un mueble del mismo tipo, se asigna", () => {
  const items = [{ numero: 1, descripcion: "ESCRITORIO PARA DOCENTES 120X60x80", cantidad: 11 }, { numero: 2, descripcion: "Silla de polipropileno", cantidad: 62 }];
  const out = asignarFichas(items, tabla(ficha(2, "Escritorio para docente", 11), ficha(3, "Silla Prisma", 62)), 1);
  expect([...out.porItem.entries()]).toEqual([[1, 2], [2, 3]]);
});

test("misma cantidad de fichas e ítems pero en otro orden: no se asigna nada y se dice qué ítem no cuadra", () => {
  const items = [{ numero: 1, descripcion: "Escritorio para docentes", cantidad: 11 }, { numero: 2, descripcion: "Silla de polipropileno", cantidad: 62 }];
  const out = asignarFichas(items, tabla(ficha(2, "Silla Prisma", 62), ficha(3, "Escritorio para docente", 11)), 1);
  expect(out.porItem.size).toBe(0);
  expect(out.aviso).toMatch(/ítem 1/i);
});

test("si la cantidad de la ficha no coincide con la del ítem, no se asigna", () => {
  const out = asignarFichas([{ numero: 1, descripcion: "Escritorio para docentes", cantidad: 11 }], tabla(ficha(2, "Escritorio para docente", 9)), 1);
  expect(out.porItem.size).toBe(0);
  expect(out.aviso).toMatch(/ítem 1/i);
});

test("una ficha sin cajetín legible no contradice: se asigna por el orden", () => {
  const out = asignarFichas([{ numero: 1, descripcion: "Escritorio", cantidad: 11 }], tabla({ pagina: 2, fragmentos: 60, encabezado: "Planta", texto: "Planta | Elevación" }), 1);
  expect(out.porItem.get(1)).toBe(2);
});
