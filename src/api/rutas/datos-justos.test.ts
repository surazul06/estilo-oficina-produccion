import { expect, test } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { itemProyecto, material, proyecto } from "../../db/schema";

const COMO = { "x-rol": "planta" };

test("si nada cambió, la API responde 304 sin repetir los datos; si cambió, los manda enteros", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  await deps.db.insert(material).values({ nombre: "Cola", tipo: "insumo", unidadCompra: "galón", unidadConsumo: "litro", factorConversion: 3.8 });
  const primera = await app.request("/api/materiales", { headers: COMO });
  // «no-cache»: el navegador puede guardar la respuesta, pero siempre pregunta antes de usarla.
  expect(primera.headers.get("cache-control")).toBe("private, no-cache");
  const etag = primera.headers.get("etag")!;
  const igual = await app.request("/api/materiales", { headers: { ...COMO, "if-none-match": etag } });
  expect(igual.status).toBe(304);
  expect(await igual.text()).toBe("");
  // Sin sesión no hay 304: primero se comprueba quién pregunta.
  expect((await app.request("/api/materiales", { headers: { "if-none-match": etag } })).status).toBe(401);
  await deps.db.insert(material).values({ nombre: "Lija", tipo: "insumo", unidadCompra: "pliego", unidadConsumo: "pliego", factorConversion: 1 });
  const otra = await app.request("/api/materiales", { headers: { ...COMO, "if-none-match": etag } });
  expect(otra.status).toBe(200);
  expect((await otra.json()) as unknown[]).toHaveLength(2);
  // Lo que se guarda no lleva etiqueta de caché.
  expect((await app.request("/api/materiales", json("almacen", { nombre: "Clavo", tipo: "accesorio", unidadCompra: "kg", unidadConsumo: "kg", factorConversion: 1 }))).headers.get("etag")).toBeNull();
});

test("la lista breve de materiales trae solo lo que usan los desplegables", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [m] = await deps.db.insert(material).values({ nombre: "Cola", tipo: "insumo", unidadCompra: "galón", unidadConsumo: "litro", factorConversion: 3.8 }).returning();
  expect(await (await app.request("/api/materiales?vista=breve", { headers: COMO })).json()).toEqual([{ id: m!.id, nombre: "Cola", unidadCompra: "galón" }]);
});

test("el avance puede pedirse sin materiales y de un solo ítem, con los mismos datos de ese ítem", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [p] = await deps.db.insert(proyecto).values({ nombre: "Colegio", cliente: "Ugel", normaAplicable: "minedu_ebr" }).returning();
  const [a] = await deps.db.insert(itemProyecto).values([{ proyectoId: p!.id, descripcion: "Mesa", cantidad: 3 }, { proyectoId: p!.id, descripcion: "Silla", cantidad: 4 }]).returning();
  type Avance = { general: unknown; items: { itemId: string; necesidades?: unknown }[] };
  const ver = async (q: string) => (await (await app.request(`/api/proyectos/${p!.id}/avance${q}`, { headers: COMO })).json()) as Avance;
  const completo = await ver("");
  const sinMateriales = completo.items.map(({ necesidades: _n, ...i }) => i);
  expect(await ver("?materiales=no")).toEqual({ ...completo, items: sinMateriales });
  expect(await ver(`?materiales=no&item=${a!.id}`)).toEqual({ ...completo, items: sinMateriales.filter((i) => i.itemId === a!.id) });
});
