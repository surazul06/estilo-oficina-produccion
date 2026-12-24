import { test, expect } from "bun:test";
import { eq } from "drizzle-orm";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { movimientoStock, stock } from "../../db/schema";
import { proyectoConItems } from "../../web/fixturas";

async function entorno() {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const f = await proyectoConItems(deps);
  const contar = (rol: string | null, filas: unknown[]) => app.request("/api/stock/conteo", json(rol, { filas }, "POST"));
  const saldos = () => deps.db.select().from(stock).where(eq(stock.materialId, f.reg));
  return { deps, contar, saldos, id: f.reg };
}

test("el conteo registra el saldo y su movimiento; lo que coincide solo se confirma", async () => {
  const { deps, contar, saldos, id } = await entorno();
  expect((await contar("almacen", [{ materialId: id, color: null, cantidad: 5, revision: null }])).status).toBe(200);
  const [a] = await saldos();
  expect(await (await contar("compras", [{ materialId: id, color: null, cantidad: 3, revision: a!.revision }])).json()).toEqual({ registradas: 1, omitidas: 0 });
  const [b] = await saldos();
  expect(b!.cantidad).toBe(3);
  expect((await contar("almacen", [{ materialId: id, color: null, cantidad: 3, revision: b!.revision }])).status).toBe(200);
  const movs = await deps.db.select().from(movimientoStock);
  expect(movs.map((m) => [m.tipo, m.saldoAntes, m.saldoDespues])).toEqual([["conteo", null, 5], ["conteo", 5, 3]]);
});

test("si un saldo cambió desde que se contó, no se guarda ninguna fila", async () => {
  const { contar, saldos, id } = await entorno();
  await contar("almacen", [{ materialId: id, color: "Negro", cantidad: 5, revision: null }]);
  const res = await contar("almacen", [
    { materialId: id, color: "Rovere", cantidad: 2, revision: null },
    { materialId: id, color: "negro", cantidad: 1, revision: null },
  ]);
  expect(res.status).toBe(409);
  expect((await saldos()).map((s) => [s.color, s.cantidad])).toEqual([["Negro", 5]]);
});

test("valida permisos, filas repetidas y cantidades", async () => {
  const { contar, saldos, id } = await entorno();
  const fila = { materialId: id, color: null, cantidad: 1, revision: null };
  expect((await contar(null, [fila])).status).toBe(401);
  expect((await contar("planta", [fila])).status).toBe(403);
  expect((await contar("almacen", [])).status).toBe(400);
  expect((await contar("almacen", [fila, fila])).status).toBe(400);
  expect((await contar("almacen", [{ ...fila, cantidad: -1 }])).status).toBe(400);
  expect((await contar("almacen", [{ ...fila, materialId: "no-existe" }])).status).toBe(404);
  expect(await saldos()).toEqual([]);
});
