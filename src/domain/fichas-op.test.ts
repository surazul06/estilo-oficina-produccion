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
