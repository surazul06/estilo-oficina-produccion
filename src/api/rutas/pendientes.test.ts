import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { material } from "../../db/schema";

type App = ReturnType<typeof crearApp>;
const llamar = (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));
const pendientes = async (app: App, rol: string) => (await (await app.request("/api/pendientes", { headers: { "x-rol": rol } })).json()) as { texto: string; proyectoId: string; tipo: string }[];

async function entorno(config = {}) {
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, ...config } });
  const app = crearApp(deps);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const m = ((await (await llamar(app, "/api/modelos", "diseno", { codigo: "MESA", nombre: "Mesa", categoria: "mesa" })).json()) as { id: string }).id;
  const v = ((await (await llamar(app, `/api/modelos/${m}/versiones`, "diseno", {})).json()) as { id: string }).id;
  await llamar(app, `/api/versiones/${v}/despiece`, "diseno", { piezas: [{ nombre: "Tablero", area: "melamina", materialId: mel!.id, largoMm: 600, anchoMm: 600, cantidadPorUnidad: 1, claveColor: "melamina" }], accesorios: [] }, "PUT");
  await llamar(app, `/api/versiones/${v}/validar`, "diseno");
  const proyecto = async (nombre: string, fecha?: Date) => ((await (await llamar(app, "/api/proyectos", "ventas", { nombre, cliente: "C", normaAplicable: "expediente", fechaDespacho: fecha?.toISOString() })).json()) as { id: string }).id;
  const item = async (proyectoId: string, cantidad: number, aprobar: boolean) => {
    const id = ((await (await llamar(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mesa", cantidad, versionModeloId: v, colores: { melamina: "Haya" } })).json()) as { id: string }).id;
    if (aprobar) await llamar(app, `/api/items/${id}/transicion`, "diseno", { hacia: "aprobado_tecnico" });
    return id;
  };
  return { app, proyecto, item };
}

test("cada rol ve solo lo que le toca", async () => {
  const e = await entorno();
  const p = await e.proyecto("Colegio");
  await e.item(p, 10, false); // por revisar
  await e.item(p, 5, true); // aprobado, sin empezar
  expect((await pendientes(e.app, "diseno")).map((x) => x.texto)).toEqual(["1 ítem por revisar"]);
  expect((await pendientes(e.app, "planta")).map((x) => x.texto)).toEqual(["1 ítem aprobado sin empezar"]);
  expect((await pendientes(e.app, "ventas")).map((x) => x.texto)).toEqual([]);
  expect((await pendientes(e.app, "gerencia")).length).toBeGreaterThanOrEqual(2);
});

test("un ítem observado le aparece a Ventas", async () => {
  const e = await entorno();
  const p = await e.proyecto("Colegio");
  const id = await e.item(p, 3, false);
  await llamar(e.app, `/api/items/${id}/transicion`, "diseno", { hacia: "observado", observaciones: "Falta la medida del cajón" });
  expect((await pendientes(e.app, "ventas")).map((x) => x.texto)).toEqual(["1 ítem observado: corregir y volver a enviar"]);
  expect(await pendientes(e.app, "diseno")).toEqual([]);
});

test("Coordinación ve la entrega vencida; Almacén lo terminado por despachar", async () => {
  const e = await entorno();
  const p = await e.proyecto("Colegio", new Date(Date.parse(new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10)) - 4 * 86_400_000) /* fecha de Lima: no depende de la hora */);
  const id = await e.item(p, 2, true);
  for (const est of ["corte", "canteado", "taladrado", "armado"]) await llamar(e.app, `/api/items/${id}/avance/melamina/${est}`, "planta", { terminadas: 2 }, "PUT");
  expect((await pendientes(e.app, "coordinacion")).map((x) => x.texto)).toEqual(["Entrega vencida hace 4 días"]);
  expect((await pendientes(e.app, "almacen")).map((x) => x.texto)).toContain("1 ítem terminado por despachar");
  await llamar(e.app, `/api/items/${id}/despachos`, "almacen", { cantidad: 2 });
  expect(await pendientes(e.app, "coordinacion")).toEqual([]); // salió todo: ya no hay entrega que vigilar
  expect((await pendientes(e.app, "almacen")).map((x) => x.texto)).not.toContain("1 ítem terminado por despachar");
});

test("los proyectos archivados no generan pendientes", async () => {
  const e = await entorno();
  const p = await e.proyecto("Colegio");
  await e.item(p, 10, false);
  expect((await pendientes(e.app, "diseno")).length).toBe(1);
  await llamar(e.app, `/api/proyectos/${p}/archivar`, "gerencia");
  expect(await pendientes(e.app, "diseno")).toEqual([]);
});

test("sin sesión no hay pendientes (401)", async () => {
  const e = await entorno();
  expect((await e.app.request("/api/pendientes")).status).toBe(401);
});
