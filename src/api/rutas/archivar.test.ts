import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";

async function conProyecto() {
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, accesoAbierto: true } });
  const app = crearApp(deps);
  const r = await app.request("/api/proyectos", json("ventas", { nombre: "CETPRO", cliente: "Consorcio", normaAplicable: "minedu_ebr" }));
  const { id } = (await r.json()) as { id: string };
  return { app, id };
}
const lista = async (app: ReturnType<typeof crearApp>, consulta = "") =>
  ((await (await app.request(`/api/proyectos${consulta}`, { headers: { "x-rol": "ventas" } })).json()) as { id: string; estado: string }[]);

test("archivar saca el proyecto de la lista normal y restaurar lo devuelve", async () => {
  const { app, id } = await conProyecto();
  expect((await app.request(`/api/proyectos/${id}/archivar`, json("coordinacion"))).status).toBe(200);
  expect(await lista(app)).toEqual([]);
  expect((await lista(app, "?estado=archivado")).map((p) => p.id)).toEqual([id]);
  expect((await app.request(`/api/proyectos/${id}/restaurar`, json("coordinacion"))).status).toBe(200);
  expect((await lista(app)).map((p) => p.id)).toEqual([id]);
});

test("un proyecto archivado sigue abriéndose por su enlace (no se pierde nada)", async () => {
  const { app, id } = await conProyecto();
  await app.request(`/api/proyectos/${id}/archivar`, json("gerencia"));
  const r = await app.request(`/api/proyectos/${id}`, { headers: { "x-rol": "ventas" } });
  expect(r.status).toBe(200);
  expect(((await r.json()) as { estado: string }).estado).toBe("archivado");
});

test("solo ventas, coordinación, gerencia y admin archivan; planta, almacén, diseño y el visor no", async () => {
  const { app, id } = await conProyecto();
  for (const rol of ["planta", "almacen", "diseno"]) expect((await app.request(`/api/proyectos/${id}/archivar`, json(rol))).status).toBe(403);
  expect((await app.request(`/api/proyectos/${id}/archivar`, json(null))).status).toBe(401);
  for (const rol of ["ventas", "gerencia", "admin"]) expect((await app.request(`/api/proyectos/${id}/archivar`, json(rol))).status).toBe(200);
});

test("archivar un proyecto que no existe da 404", async () => {
  const { app } = await conProyecto();
  expect((await app.request("/api/proyectos/no-existe/archivar", json("gerencia"))).status).toBe(404);
});
