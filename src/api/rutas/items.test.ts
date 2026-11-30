import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { material } from "../../db/schema";

type App = ReturnType<typeof crearApp>;
const PROYECTO = { nombre: "CETPRO Guadalupe", cliente: "Consorcio A8", codigoOp: "Z0100-164", normaAplicable: "expediente" };

async function entorno() {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18", tipo: "tablero", unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const proyectoId = ((await (await app.request("/api/proyectos", json("ventas", PROYECTO))).json()) as { id: string }).id;
  return { deps, app, proyectoId, mel: mel!.id };
}
const post = async (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));

async function versionDeModelo(app: App, mel: string, validar: boolean) {
  const m = ((await (await post(app, "/api/modelos", "diseno", { codigo: `M-${Math.random()}`, nombre: "Mesa", categoria: "mesa" })).json()) as { id: string }).id;
  const v = ((await (await post(app, `/api/modelos/${m}/versiones`, "diseno", {})).json()) as { id: string }).id;
  await post(app, `/api/versiones/${v}/despiece`, "diseno", { piezas: [{ nombre: "Tablero", area: "melamina", materialId: mel, largoMm: 2000, anchoMm: 1000 }], accesorios: [] }, "PUT");
  if (validar) await post(app, `/api/versiones/${v}/validar`, "diseno");
  return v;
}
async function itemCon(app: App, proyectoId: string, versionModeloId?: string, cantidad = 20) {
  const res = await post(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mesa 2.00x1.00", cantidad, versionModeloId, colores: { melamina: "Haya" } });
  return ((await res.json()) as { id: string }).id;
}
const item = async (app: App, id: string) => (await (await app.request(`/api/items/${id}`, { headers: { "x-rol": "ventas" } })).json()) as { estado: string; revision: number; versionCongeladaId: string | null; cantidad: number };
const transicion = (app: App, id: string, rol: string, cuerpo: object) => post(app, `/api/items/${id}/transicion`, rol, cuerpo);

test("crear un proyecto exige la norma aplicable", async () => {
  const { app } = await entorno();
  expect((await post(app, "/api/proyectos", "ventas", { ...PROYECTO, normaAplicable: undefined })).status).toBe(400);
  expect((await post(app, "/api/proyectos", "ventas", { ...PROYECTO, normaAplicable: "otra" })).status).toBe(400);
});

test("planta no crea proyectos (403) y sin sesión es 401", async () => {
  const { app } = await entorno();
  expect((await post(app, "/api/proyectos", "planta", PROYECTO)).status).toBe(403);
  expect((await post(app, "/api/proyectos", null, PROYECTO)).status).toBe(401);
});

test("un ítem con cantidad 0, -1 o 2.5 se rechaza con 400", async () => {
  const { app, proyectoId } = await entorno();
  for (const cantidad of [0, -1, 2.5]) {
    expect((await post(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mesa", cantidad })).status).toBe(400);
  }
});

test("un proyecto inexistente → 404 al cargar ítems", async () => {
  const { app } = await entorno();
  expect((await post(app, "/api/proyectos/no-existe/items", "ventas", { descripcion: "Mesa", cantidad: 1 })).status).toBe(404);
});

test("el detalle del proyecto lista sus ítems con su estado", async () => {
  const { app, proyectoId } = await entorno();
  await itemCon(app, proyectoId);
  const p = (await (await app.request(`/api/proyectos/${proyectoId}`, { headers: { "x-rol": "planta" } })).json()) as { items: { estado: string }[] };
  expect(p.items.map((i) => i.estado)).toEqual(["por_revisar"]);
});

test("aprobar congela la versión del modelo", async () => {
  const { app, proyectoId, mel } = await entorno();
  const v = await versionDeModelo(app, mel, true);
  const id = await itemCon(app, proyectoId, v);
  expect((await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" })).status).toBe(200);
  expect(await item(app, id)).toMatchObject({ estado: "aprobado_tecnico", versionCongeladaId: v });
});

test("no se aprueba un ítem cuya versión está en borrador, ni uno sin modelo → 409", async () => {
  const { app, proyectoId, mel } = await entorno();
  const borrador = await versionDeModelo(app, mel, false);
  expect((await transicion(app, await itemCon(app, proyectoId, borrador), "diseno", { hacia: "aprobado_tecnico" })).status).toBe(409);
  expect((await transicion(app, await itemCon(app, proyectoId), "diseno", { hacia: "aprobado_tecnico" })).status).toBe(409);
});

test("volver obsoleta la versión después no cambia el ítem aprobado", async () => {
  const { app, proyectoId, mel } = await entorno();
  const v = await versionDeModelo(app, mel, true);
  const id = await itemCon(app, proyectoId, v);
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  await post(app, `/api/versiones/${v}/obsoleta`, "diseno");
  expect(await item(app, id)).toMatchObject({ estado: "aprobado_tecnico", versionCongeladaId: v });
});

test("cada transición guarda desde, hacia, usuario y fecha", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  await transicion(app, id, "coordinacion", { hacia: "liberado" });
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "ventas" } })).json()) as { cambios: { desde: string; hacia: string; usuarioId: string; creadoEn: string }[] };
  expect(h.cambios.map((c) => [c.desde, c.hacia, c.usuarioId])).toEqual([["por_revisar", "aprobado_tecnico", "usuario-diseno"], ["aprobado_tecnico", "liberado", "usuario-coordinacion"]]);
  expect(Date.now() - new Date(h.cambios[0]!.creadoEn).getTime()).toBeLessThan(5000);
});

test("reabrir sube la revisión a 2, conserva el historial y libera la versión congelada", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect((await transicion(app, id, "ventas", { hacia: "por_revisar", motivo: "plano corregido por la constructora" })).status).toBe(200);
  expect(await item(app, id)).toMatchObject({ estado: "por_revisar", revision: 2, versionCongeladaId: null });
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "ventas" } })).json()) as { cambios: unknown[] };
  expect(h.cambios.length).toBe(2);
});

test("devolver a observado o reabrir sin motivo → 400; quitar la liberación sin motivo → 400", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect((await transicion(app, id, "diseno", { hacia: "observado" })).status).toBe(400);
  expect((await transicion(app, id, "ventas", { hacia: "por_revisar" })).status).toBe(400);
  await transicion(app, id, "coordinacion", { hacia: "liberado" });
  expect((await transicion(app, id, "coordinacion", { hacia: "aprobado_tecnico" })).status).toBe(400);
});

test("ventas no puede aprobar (403) y diseño no puede liberar (403)", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  expect((await transicion(app, id, "ventas", { hacia: "aprobado_tecnico" })).status).toBe(403);
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect((await transicion(app, id, "diseno", { hacia: "liberado" })).status).toBe(403);
});

test("un estado destino desconocido → 400 y un ítem inexistente → 404", async () => {
  const { app, proyectoId } = await entorno();
  expect((await transicion(app, await itemCon(app, proyectoId), "diseno", { hacia: "volando" })).status).toBe(400);
  expect((await transicion(app, "no-existe", "diseno", { hacia: "observado", observaciones: "x" })).status).toBe(404);
});

test("observar exige las observaciones y las guarda en la revisión", async () => {
  const { app, proyectoId } = await entorno();
  const id = await itemCon(app, proyectoId);
  expect((await transicion(app, id, "diseno", { hacia: "observado" })).status).toBe(400);
  expect((await transicion(app, id, "diseno", { hacia: "observado", observaciones: "Altura fuera de norma" })).status).toBe(200);
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "diseno" } })).json()) as { revisiones: { resultado: string; observaciones: string; numeroRevision: number }[] };
  expect(h.revisiones).toMatchObject([{ resultado: "observado", observaciones: "Altura fuera de norma", numeroRevision: 1 }]);
});

test("aprobar con puntos marcados guarda la revisión conforme; un punto inventado → 400 y el estado no cambia", async () => {
  const { app, proyectoId, mel } = await entorno();
  await post(app, "/api/checklists/expediente", "diseno", { puntos: [{ clave: "altura", texto: "Altura" }] }, "PUT");
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  expect((await transicion(app, id, "diseno", { hacia: "aprobado_tecnico", puntosMarcados: ["inventado"] })).status).toBe(400);
  expect((await item(app, id)).estado).toBe("por_revisar");
  expect((await transicion(app, id, "diseno", { hacia: "aprobado_tecnico", puntosMarcados: ["altura"] })).status).toBe(200);
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "diseno" } })).json()) as { revisiones: { resultado: string; puntosMarcados: string[] }[] };
  expect(h.revisiones).toMatchObject([{ resultado: "conforme", puntosMarcados: ["altura"] }]);
});

test("editar un ítem por revisar funciona; uno aprobado → 409; cantidad inválida → 400", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  expect((await post(app, `/api/items/${id}`, "ventas", { cantidad: 25 }, "PATCH")).status).toBe(200);
  expect((await item(app, id)).cantidad).toBe(25);
  expect((await post(app, `/api/items/${id}`, "ventas", { cantidad: 0 }, "PATCH")).status).toBe(400);
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect((await post(app, `/api/items/${id}`, "ventas", { cantidad: 30 }, "PATCH")).status).toBe(409);
});

test("planta no puede cargar ni editar ítems (403)", async () => {
  const { app, proyectoId } = await entorno();
  expect((await post(app, `/api/proyectos/${proyectoId}/items`, "planta", { descripcion: "Mesa", cantidad: 1 })).status).toBe(403);
});

test("dos aprobaciones simultáneas: una se aplica y la otra recibe 409, con un solo registro en el historial", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  const [a, b] = await Promise.all([
    transicion(app, id, "diseno", { hacia: "aprobado_tecnico" }),
    transicion(app, id, "diseno", { hacia: "aprobado_tecnico" }),
  ]);
  expect([a.status, b.status].sort()).toEqual([200, 409]);
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "diseno" } })).json()) as { cambios: unknown[]; revisiones: unknown[] };
  expect(h.cambios.length).toBe(1);
  expect(h.revisiones.length).toBe(1);
});

test("dos validaciones simultáneas de la misma versión: una se aplica y la otra recibe 409", async () => {
  const { app, mel } = await entorno();
  const v = await versionDeModelo(app, mel, false);
  const [a, b] = await Promise.all([post(app, `/api/versiones/${v}/validar`, "diseno"), post(app, `/api/versiones/${v}/validar`, "diseno")]);
  expect([a.status, b.status].sort()).toEqual([200, 409]);
});
