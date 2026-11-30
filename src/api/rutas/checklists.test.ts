import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { registrarRevision } from "./checklists";
import { itemProyecto, proyecto, revision } from "../../db/schema";

type Punto = { clave: string; texto: string; orden: number };
type Lista = { norma: string; version: number | null; puntos: Punto[] };
const leer = async (app: ReturnType<typeof crearApp>, norma = "minedu_ebr") =>
  (await (await app.request(`/api/checklists/${norma}`, { headers: { "x-rol": "ventas" } })).json()) as Lista;
const guardar = (app: ReturnType<typeof crearApp>, puntos: unknown[], norma = "minedu_ebr", rol = "diseno") =>
  app.request(`/api/checklists/${norma}`, json(rol, { puntos }, "PUT"));

test("una norma sin checklist devuelve la versión vacía, no un error", async () => {
  const app = crearApp(await depsDePrueba());
  expect(await leer(app)).toMatchObject({ norma: "minedu_ebr", version: null, puntos: [] });
});

test("editar el checklist crea la versión 2 y deja una sola vigente", async () => {
  const app = crearApp(await depsDePrueba());
  await guardar(app, [{ texto: "Altura según nivel" }]);
  const v1 = await leer(app);
  await guardar(app, [{ clave: v1.puntos[0]!.clave, texto: "Altura según nivel" }, { texto: "Espesor del tablero" }]);
  const v2 = await leer(app);
  expect(v1.version).toBe(1);
  expect(v2.version).toBe(2);
  expect(v2.puntos.map((p) => p.texto)).toEqual(["Altura según nivel", "Espesor del tablero"]);
});

test("un punto que se mantiene conserva su clave y uno nuevo recibe una distinta", async () => {
  const app = crearApp(await depsDePrueba());
  await guardar(app, [{ texto: "Altura" }]);
  const v1 = await leer(app);
  await guardar(app, [{ clave: v1.puntos[0]!.clave, texto: "Altura (editado)" }, { texto: "Bordes redondeados" }]);
  const v2 = await leer(app);
  expect(v2.puntos[0]!.clave).toBe(v1.puntos[0]!.clave);
  expect(v2.puntos[1]!.clave).not.toBe(v1.puntos[0]!.clave);
});

test("claves repetidas, textos vacíos y listas vacías → 400", async () => {
  const app = crearApp(await depsDePrueba());
  expect((await guardar(app, [{ clave: "a", texto: "X" }, { clave: "a", texto: "Y" }])).status).toBe(400);
  expect((await guardar(app, [{ texto: "  " }])).status).toBe(400);
  expect((await guardar(app, [])).status).toBe(400);
});

test("una norma desconocida → 404", async () => {
  const app = crearApp(await depsDePrueba());
  expect((await app.request("/api/checklists/otra", { headers: { "x-rol": "diseno" } })).status).toBe(404);
  expect((await guardar(app, [{ texto: "X" }], "otra")).status).toBe(404);
});

test("solo diseño edita el checklist; cualquier usuario con sesión lo lee", async () => {
  const app = crearApp(await depsDePrueba());
  expect((await guardar(app, [{ texto: "X" }], "minedu_ebr", "ventas")).status).toBe(403);
  expect((await app.request("/api/checklists/minedu_ebr")).status).toBe(401);
});

async function itemDeUnProyecto(norma: "minedu_ebr" | "expediente") {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [p] = await deps.db.insert(proyecto).values({ nombre: "CETPRO", cliente: "A8", normaAplicable: norma }).returning();
  const [it] = await deps.db.insert(itemProyecto).values({ proyectoId: p!.id, descripcion: "Mesa", cantidad: 5 }).returning();
  return { deps, app, itemId: it!.id };
}

test("la revisión guarda las claves marcadas y el número de revisión del ítem", async () => {
  const { deps, app, itemId } = await itemDeUnProyecto("minedu_ebr");
  await guardar(app, [{ clave: "altura", texto: "Altura" }, { clave: "espesor", texto: "Espesor" }]);
  await registrarRevision(deps.db, { itemId, usuarioId: "usuario-diseno", resultado: "conforme", observaciones: "", puntosMarcados: ["altura", "espesor"] });
  const [rev] = await deps.db.select().from(revision);
  expect(rev).toMatchObject({ itemId, numeroRevision: 1, resultado: "conforme", puntosMarcados: ["altura", "espesor"] });
});

test("marcar un punto que no existe en el checklist de la norma del proyecto → error", async () => {
  const { deps, app, itemId } = await itemDeUnProyecto("minedu_ebr");
  await guardar(app, [{ clave: "altura", texto: "Altura" }]);
  await expect(registrarRevision(deps.db, { itemId, usuarioId: "usuario-diseno", resultado: "conforme", observaciones: "", puntosMarcados: ["inventado"] })).rejects.toThrow(/inventado/);
});

test("el checklist que se usa es el de la norma del proyecto, no el de otra", async () => {
  const { deps, app, itemId } = await itemDeUnProyecto("expediente");
  await guardar(app, [{ clave: "altura", texto: "Altura" }], "minedu_ebr");
  await expect(registrarRevision(deps.db, { itemId, usuarioId: "usuario-diseno", resultado: "conforme", observaciones: "", puntosMarcados: ["altura"] })).rejects.toThrow();
});

test("un ítem inexistente → error", async () => {
  const { deps } = await itemDeUnProyecto("expediente");
  await expect(registrarRevision(deps.db, { itemId: "no-existe", usuarioId: "usuario-diseno", resultado: "observado", observaciones: "x", puntosMarcados: [] })).rejects.toThrow();
});
