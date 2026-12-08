import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { material } from "../../db/schema";

type App = ReturnType<typeof crearApp>;
const llamar = (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));
const leer = async <T>(app: App, ruta: string, rol = "almacen") => (await app.request(ruta, { headers: { "x-rol": rol } })).json() as Promise<T>;

async function entorno() {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const m = ((await (await llamar(app, "/api/modelos", "diseno", { codigo: "MESA", nombre: "Mesa", categoria: "mesa" })).json()) as { id: string }).id;
  const v = ((await (await llamar(app, `/api/modelos/${m}/versiones`, "diseno", {})).json()) as { id: string }).id;
  await llamar(app, `/api/versiones/${v}/despiece`, "diseno", { piezas: [{ nombre: "Tablero", area: "melamina", materialId: mel!.id, largoMm: 600, anchoMm: 600, cantidadPorUnidad: 1, claveColor: "melamina" }], accesorios: [] }, "PUT");
  await llamar(app, `/api/versiones/${v}/validar`, "diseno");
  const proyectoId = ((await (await llamar(app, "/api/proyectos", "ventas", { nombre: "Colegio", cliente: "C", normaAplicable: "expediente" })).json()) as { id: string }).id;
  // Por defecto el ítem sale ya terminado en Planta: solo se despacha lo terminado.
  const item = async (cantidad: number, aprobar = true, terminado = true) => {
    const id = ((await (await llamar(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mesa", cantidad, versionModeloId: v, colores: { melamina: "Haya" } })).json()) as { id: string }).id;
    if (aprobar) await llamar(app, `/api/items/${id}/transicion`, "diseno", { hacia: "aprobado_tecnico" });
    if (aprobar && terminado) await llamar(app, `/api/items/${id}/avance/melamina`, "planta", { terminadas: cantidad }, "PUT");
    return id;
  };
  return { app, proyectoId, item };
}
type Lista = { despachos: { id: string; cantidad: number; documento: string | null; nota: string | null; anulado: boolean }[]; resumen: { despachadas: number; pendientes: number; estado: string; listas: number | null } };

test("Almacén registra un despacho parcial con su guía y el ítem queda parcial", async () => {
  const { app, item } = await entorno();
  const id = await item(20);
  const r = await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 8, documento: "T001-000123", nota: "Primer camión" });
  expect(r.status).toBe(201);
  const l = await leer<Lista>(app, `/api/items/${id}/despachos`);
  expect(l.despachos).toMatchObject([{ cantidad: 8, documento: "T001-000123", nota: "Primer camión", anulado: false }]);
  expect(l.resumen).toEqual({ despachadas: 8, pendientes: 12, estado: "parcial", listas: 20 });
});

test("varios despachos se suman hasta completar el ítem y no se puede pasar de la cantidad", async () => {
  const { app, item } = await entorno();
  const id = await item(20);
  await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 12 });
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 9 })).status).toBe(409); // solo quedan 8
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 8 })).status).toBe(201);
  expect((await leer<Lista>(app, `/api/items/${id}/despachos`)).resumen.estado).toBe("completo");
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 1 })).status).toBe(409);
});

test("cantidades inválidas se rechazan (400)", async () => {
  const { app, item } = await entorno();
  const id = await item(20);
  for (const cantidad of [0, -1, 1.5, "casi"]) expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad })).status).toBe(400);
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", {})).status).toBe(400);
});

test("solo Almacén, Coordinación y Gerencia despachan; Planta y Ventas no (403), el visor tampoco (401)", async () => {
  const { app, item } = await entorno();
  const id = await item(20);
  for (const rol of ["planta", "ventas", "diseno"]) expect((await llamar(app, `/api/items/${id}/despachos`, rol, { cantidad: 1 })).status).toBe(403);
  expect((await llamar(app, `/api/items/${id}/despachos`, null, { cantidad: 1 })).status).toBe(401);
  for (const rol of ["coordinacion", "gerencia", "admin"]) expect((await llamar(app, `/api/items/${id}/despachos`, rol, { cantidad: 1 })).status).toBe(201);
});

test("no se despacha un ítem que no está aprobado (409)", async () => {
  const { app, item } = await entorno();
  const id = await item(5, false);
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 1 })).status).toBe(409);
});

test("una salida equivocada se anula: deja de contar pero queda en el historial", async () => {
  const { app, item } = await entorno();
  const id = await item(20);
  await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 10 });
  const despachoId = (await leer<Lista>(app, `/api/items/${id}/despachos`)).despachos[0]!.id;
  expect((await llamar(app, `/api/despachos/${despachoId}`, "planta", undefined, "DELETE")).status).toBe(403);
  expect((await llamar(app, `/api/despachos/${despachoId}`, "almacen", undefined, "DELETE")).status).toBe(200);
  const l = await leer<Lista>(app, `/api/items/${id}/despachos`);
  expect(l.resumen).toEqual({ despachadas: 0, pendientes: 20, estado: "sin_despachar", listas: 20 });
  expect(l.despachos).toMatchObject([{ cantidad: 10, anulado: true }]);
  expect((await llamar(app, `/api/despachos/${despachoId}`, "almacen", undefined, "DELETE")).status).toBe(409); // ya estaba anulado
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 20 })).status).toBe(201); // lo anulado libera las unidades
});

test("el avance del proyecto trae lo despachado por ítem y en total", async () => {
  const { app, item, proyectoId } = await entorno();
  const a = await item(20);
  await item(10);
  await llamar(app, `/api/items/${a}/despachos`, "almacen", { cantidad: 5 });
  const av = await leer<{ despacho: { unidades: number; despachadas: number; completo: boolean }; items: { itemId: string; despachadas: number }[] }>(app, `/api/proyectos/${proyectoId}/avance`);
  expect(av.items.find((i) => i.itemId === a)!.despachadas).toBe(5);
  expect(av.despacho).toEqual({ unidades: 30, despachadas: 5, completo: false });
});

test("solo se despacha lo que Planta ya terminó, y hacerlo sin avance se rechaza (409)", async () => {
  const { app, item } = await entorno();
  const id = await item(20, true, false);
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 1 })).status).toBe(409); // nada terminado
  await llamar(app, `/api/items/${id}/avance/melamina`, "planta", { terminadas: 6 }, "PUT");
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 7 })).status).toBe(409); // solo 6 listas
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 6 })).status).toBe(201);
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 1 })).status).toBe(409); // las 6 ya salieron
  await llamar(app, `/api/items/${id}/avance/melamina`, "planta", { terminadas: 10 }, "PUT");
  expect((await llamar(app, `/api/items/${id}/despachos`, "almacen", { cantidad: 4 })).status).toBe(201);
  expect((await leer<Lista & { resumen: { listas: number | null } }>(app, `/api/items/${id}/despachos`)).resumen.listas).toBe(10);
});
