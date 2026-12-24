import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { material } from "../../db/schema";

type App = ReturnType<typeof crearApp>;
const post = (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));

async function entorno() {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const m = ((await (await post(app, "/api/modelos", "diseno", { codigo: "CAJ", nombre: "Cajonera", categoria: "cajonera" })).json()) as { id: string }).id;
  const v = ((await (await post(app, `/api/modelos/${m}/versiones`, "diseno", {})).json()) as { id: string }).id;
  await post(app, `/api/versiones/${v}/despiece`, "diseno", {
    piezas: [
      { nombre: "Techo", area: "melamina", materialId: mel!.id, largoMm: 400, anchoMm: 450, claveColor: "melamina", cantoL1: "grueso", cantoL2: "grueso", cantoA1: "grueso", cantoA2: "grueso" },
      { nombre: "Patas", area: "melamina", materialId: mel!.id, largoMm: 554, anchoMm: 430, cantidadPorUnidad: 2, claveColor: "melamina", cantoL1: "delgado", cantoL2: "delgado" },
      { nombre: "Sin medidas", area: "metal", materialId: mel!.id, consumoPorUnidad: 1 },
    ],
    accesorios: [],
  }, "PUT");
  await post(app, `/api/versiones/${v}/validar`, "diseno");
  const proyectoId = ((await (await post(app, "/api/proyectos", "ventas", { nombre: "JRM", cliente: "JRM", normaAplicable: "expediente" })).json()) as { id: string }).id;
  const id = ((await (await post(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Cajonera", cantidad: 21, versionModeloId: v, colores: { melamina: "panela" } })).json()) as { id: string }).id;
  await post(app, `/api/items/${id}/transicion`, "diseno", { hacia: "aprobado_tecnico" });
  return { app, proyectoId, mel: mel!.id };
}
const get = (app: App, ruta: string, rol: string | null = "planta") => app.request(ruta, { headers: rol ? { "x-rol": rol } : {} });

test("el listado en JSON trae las filas agrupadas y los metros de canto", async () => {
  const { app, proyectoId, mel } = await entorno();
  const r = (await (await get(app, `/api/proyectos/${proyectoId}/listado-corte?materialId=${mel}&color=panela`)).json()) as { filas: { cantidad: number; largoMm: number }[]; metrosCanto: { delgado: number; grueso: number } };
  expect(r.filas.map((f) => [f.largoMm, f.cantidad])).toEqual([[400, 21], [554, 42]]);
  expect(r.metrosCanto.grueso).toBeCloseTo(35.7);
  expect(r.metrosCanto.delgado).toBeCloseTo(46.536);
});

test("con formato=csv responde text/csv con la cabecera", async () => {
  const { app, proyectoId, mel } = await entorno();
  const res = await get(app, `/api/proyectos/${proyectoId}/listado-corte?materialId=${mel}&color=panela&formato=csv`);
  expect(res.headers.get("content-type")).toContain("text/csv");
  expect((await res.text()).split("\n")[0]).toBe("cantidad,largo,ancho,respetarVeta,L1,L2,A1,A2,descripcion");
});

test("con formato=optimizador baja un CSV con el nombre del material y el color", async () => {
  const { app, proyectoId, mel } = await entorno();
  const res = await get(app, `/api/proyectos/${proyectoId}/listado-corte?materialId=${mel}&color=panela&formato=optimizador`);
  expect(res.headers.get("content-disposition")).toContain("listado-para-optimizador.csv");
  const lineas = (await res.text()).split("\n");
  expect(lineas[0]).toBe("name,length,width,qty,material,grain,notes");
  expect(lineas[1]).toMatch(/^Techo,400,450,21,.*panela,free,L1:grueso/);
});

test("otro color da un listado vacío; sin materialId → 400; proyecto inexistente → 404; sin sesión → 401", async () => {
  const { app, proyectoId, mel } = await entorno();
  expect(((await (await get(app, `/api/proyectos/${proyectoId}/listado-corte?materialId=${mel}&color=negro`)).json()) as { filas: unknown[] }).filas).toEqual([]);
  expect((await get(app, `/api/proyectos/${proyectoId}/listado-corte`)).status).toBe(400);
  expect((await get(app, `/api/proyectos/no-existe/listado-corte?materialId=${mel}`)).status).toBe(404);
  expect((await get(app, `/api/proyectos/${proyectoId}/listado-corte?materialId=${mel}`, null)).status).toBe(401);
});
