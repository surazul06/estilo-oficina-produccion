import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba } from "../prueba";

const json = (rol: string | null, cuerpo?: unknown, metodo = "POST") => ({
  method: metodo,
  headers: { "content-type": "application/json", ...(rol ? { "x-rol": rol } : {}) },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});
const MELAMINA = { nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246, merma: 0.1, planchaLargoMm: 2440, planchaAnchoMm: 2150 };

async function conMaterial() {
  const app = crearApp(await depsDePrueba());
  const res = await app.request("/api/materiales", json("almacen", MELAMINA));
  return { app, id: ((await res.json()) as { id: string }).id, res };
}

test("almacén crea un material y cualquier usuario con sesión lo lista", async () => {
  const { app, res } = await conMaterial();
  expect(res.status).toBe(201);
  const lista = await app.request("/api/materiales", { headers: { "x-rol": "ventas" } });
  expect(lista.status).toBe(200);
  expect(await lista.json()).toMatchObject([{ nombre: "Melamina 18 mm", espesorMm: 18, stock: [] }]);
});

test("almacén registra 5 planchas Negro y 10 Griss; cada color guarda su fecha", async () => {
  const { app, id } = await conMaterial();
  expect((await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: "Negro", cantidad: 5 }, "PUT"))).status).toBe(200);
  expect((await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: "Griss", cantidad: 10 }, "PUT"))).status).toBe(200);
  const [m] = (await (await app.request("/api/materiales", { headers: { "x-rol": "almacen" } })).json()) as { stock: { color: string; cantidad: number; actualizadoEn: string }[] }[];
  expect(m!.stock.map((s) => [s.color, s.cantidad]).sort()).toEqual([["Griss", 10], ["Negro", 5]]);
  for (const s of m!.stock) expect(Date.now() - new Date(s.actualizadoEn).getTime()).toBeLessThan(5000);
});

test("registrar de nuevo el mismo color actualiza y no duplica, también sin color", async () => {
  const { app, id } = await conMaterial();
  for (const cantidad of [5, 7]) {
    await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: "Negro", cantidad }, "PUT"));
    await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: null, cantidad }, "PUT"));
  }
  const [m] = (await (await app.request("/api/materiales", { headers: { "x-rol": "almacen" } })).json()) as { stock: { color: string | null; cantidad: number }[] }[];
  expect(m!.stock.length).toBe(2);
  expect(m!.stock.every((s) => s.cantidad === 7)).toBe(true);
});

test("un stock negativo se rechaza con 400", async () => {
  const { app, id } = await conMaterial();
  expect((await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: "Negro", cantidad: -1 }, "PUT"))).status).toBe(400);
});

test("factorConversion 0 → 400 y merma 1.5 → 400", async () => {
  const app = crearApp(await depsDePrueba());
  expect((await app.request("/api/materiales", json("almacen", { ...MELAMINA, factorConversion: 0 }))).status).toBe(400);
  expect((await app.request("/api/materiales", json("almacen", { ...MELAMINA, merma: 1.5 }))).status).toBe(400);
});

test("planta no puede crear materiales (403) y sin sesión es 401", async () => {
  const app = crearApp(await depsDePrueba());
  expect((await app.request("/api/materiales", json("planta", MELAMINA))).status).toBe(403);
  expect((await app.request("/api/materiales", json(null, MELAMINA))).status).toBe(401);
  expect((await app.request("/api/materiales")).status).toBe(401);
});

test("PATCH cambia el espesor y un id inexistente da 404", async () => {
  const { app, id } = await conMaterial();
  expect((await app.request(`/api/materiales/${id}`, json("almacen", { espesorMm: 25 }, "PATCH"))).status).toBe(200);
  const [m] = (await (await app.request("/api/materiales", { headers: { "x-rol": "almacen" } })).json()) as { espesorMm: number }[];
  expect(m!.espesorMm).toBe(25);
  expect((await app.request("/api/materiales/no-existe", json("almacen", { espesorMm: 25 }, "PATCH"))).status).toBe(404);
});

test("importar CSV: guarda las filas válidas y reporta las inválidas", async () => {
  const app = crearApp(await depsDePrueba());
  const csv = "nombre,tipo,unidadCompra,unidadConsumo,factorConversion,merma\nMelamina Haya,tablero,plancha,m2,4,0.1\nMalo,tubo,barra,m,0,0\n";
  const res = await app.request("/api/materiales/importar", { method: "POST", headers: { "content-type": "text/csv", "x-rol": "almacen" }, body: csv });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ importados: 1, errores: [{ fila: 3 }] });
  expect(((await (await app.request("/api/materiales", { headers: { "x-rol": "almacen" } })).json()) as unknown[]).length).toBe(1);
});

test("registrar el stock con otra mayúscula actualiza la misma fila", async () => {
  const { app, id } = await conMaterial();
  await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: "negro", cantidad: 5 }, "PUT"));
  await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: "Negro", cantidad: 8 }, "PUT"));
  const [m] = (await (await app.request("/api/materiales", { headers: { "x-rol": "almacen" } })).json()) as { stock: { color: string; cantidad: number }[] }[];
  expect(m!.stock).toMatchObject([{ color: "Negro", cantidad: 8 }]);
});

test("el stock de un material que se compra por plancha, barra o unidad solo admite enteros", async () => {
  const { app, id } = await conMaterial(); // unidadCompra: plancha
  const res = await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: "Negro", cantidad: 2.5 }, "PUT"));
  expect(res.status).toBe(400);
  expect(((await res.json()) as { error: string }).error).toContain("entero");
  expect((await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: "Negro", cantidad: 3 }, "PUT"))).status).toBe(200);
});

test("el stock de un material que se compra por kilo o metro admite decimales", async () => {
  const app = crearApp(await depsDePrueba());
  const m = (await (await app.request("/api/materiales", json("almacen", { ...MELAMINA, nombre: "Soldadura", tipo: "otro", unidadCompra: "kg", unidadConsumo: "kg", factorConversion: 1 }))).json()) as { id: string };
  expect((await app.request(`/api/materiales/${m.id}/stock`, json("almacen", { color: null, cantidad: 2.5 }, "PUT"))).status).toBe(200);
});

test("un insumo con ubicación se crea, se lista y se edita; la ubicación admite nulo y máximo 120", async () => {
  const app = crearApp(await depsDePrueba());
  const BOLSA = { nombre: "Bolsa de polietileno", tipo: "insumo", unidadCompra: "bolsa", unidadConsumo: "bolsa", factorConversion: 1, ubicacion: "estante 3" };
  const res = await app.request("/api/materiales", json("almacen", BOLSA));
  expect(res.status).toBe(201);
  const { id } = (await res.json()) as { id: string };
  const lista = (await (await app.request("/api/materiales", { headers: { "x-rol": "ventas" } })).json()) as { tipo: string; ubicacion: string | null }[];
  expect(lista[0]).toMatchObject({ tipo: "insumo", ubicacion: "estante 3" });
  const cambio = await app.request(`/api/materiales/${id}`, json("almacen", { ubicacion: "estante 5" }, "PATCH"));
  expect(await cambio.json()).toMatchObject({ ubicacion: "estante 5" });
  const sin = await app.request(`/api/materiales/${id}`, json("almacen", { ubicacion: null }, "PATCH"));
  expect(await sin.json()).toMatchObject({ ubicacion: null });
  expect((await app.request(`/api/materiales/${id}`, json("almacen", { ubicacion: "x".repeat(121) }, "PATCH"))).status).toBe(400);
  for (const tipo of ["herramienta", "embalaje", "electrico"]) {
    expect((await app.request("/api/materiales", json("almacen", { ...BOLSA, nombre: tipo, tipo }))).status).toBe(201);
  }
});
