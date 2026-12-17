import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";

const XLSX = readFileSync(new URL("./fixtura-almacen.xlsx", import.meta.url));
const subir = (rol: string | null, aplicar = false, cuerpo: BodyInit = XLSX) => ({
  url: `/api/stock/excel${aplicar ? "?aplicar=1" : ""}`,
  init: { method: "POST", headers: { "content-type": "application/octet-stream", ...(rol ? { "x-rol": rol } : {}) }, body: cuerpo },
});
const lista = async (app: ReturnType<typeof crearApp>) =>
  (await (await app.request("/api/materiales", { headers: { "x-rol": "almacen" } })).json()) as { nombre: string; tipo: string; unidadCompra: string; stock: { color: string | null; cantidad: number }[] }[];

test("la vista previa dice qué se crearía y no escribe nada", async () => {
  const app = crearApp(await depsDePrueba());
  const { url, init } = subir("almacen");
  const res = await app.request(url, init);
  expect(res.status).toBe(200);
  const r = (await res.json()) as { aplicado: boolean; resumen: { materialesNuevos: number; cambios: number }; hojasOmitidas: string[]; filas: { material: string; color: string | null; cantidad: number; accion: string }[] };
  expect(r.aplicado).toBe(false);
  expect(r.resumen).toMatchObject({ materialesNuevos: 3, cambios: 4 });
  expect(r.hojasOmitidas).toEqual(["HERRAMIENTAS"]);
  expect(r.filas.find((f) => f.material === "BISAGRAS LATERALES")).toMatchObject({ cantidad: 150, accion: "crea" });
  expect(await lista(app)).toEqual([]);
});

test("aplicar crea los materiales con su stock; vidrio con dos tipos es un solo material con dos colores", async () => {
  const app = crearApp(await depsDePrueba());
  const { url, init } = subir("almacen", true);
  expect((await app.request(url, init)).status).toBe(200);
  const materiales = await lista(app);
  expect(materiales.length).toBe(3);
  const vidrio = materiales.find((m) => m.nombre === "VIDRIO 6mm 116 X 30")!;
  expect(vidrio.stock.map((s) => [s.color, s.cantidad]).sort()).toEqual([["Pavonado", 8], ["Transparente", 2]]);
  expect(materiales.find((m) => m.nombre === "BISAGRAS CENTRAL")).toMatchObject({ tipo: "accesorio", unidadCompra: "unidad", stock: [{ color: null, cantidad: 9 }] });
});

test("subirlo otra vez no duplica nada: todo queda «sin cambio»; si el stock cambió, se reemplaza", async () => {
  const app = crearApp(await depsDePrueba());
  const pedir = async (aplicar: boolean) => { const { url, init } = subir("almacen", aplicar); return (await app.request(url, init)).json() as Promise<{ resumen: { cambios: number; sinCambio: number; actualiza: number }; filas: { material: string; antes: number | null; cantidad: number }[] }>; };
  await pedir(true);
  expect((await pedir(false)).resumen).toMatchObject({ cambios: 0, sinCambio: 4 });
  expect((await lista(app)).length).toBe(3);

  const todos = (await (await app.request("/api/materiales", { headers: { "x-rol": "almacen" } })).json()) as { id: string; nombre: string }[];
  const id = todos.find((x) => x.nombre === "BISAGRAS CENTRAL")!.id;
  await app.request(`/api/materiales/${id}/stock`, json("almacen", { color: null, cantidad: 1 }, "PUT"));
  const luego = await pedir(true);
  expect(luego.resumen.actualiza).toBe(1);
  expect(luego.filas.find((f) => f.material === "BISAGRAS CENTRAL")).toMatchObject({ antes: 1, cantidad: 9 });
  expect((await lista(app)).find((m) => m.nombre === "BISAGRAS CENTRAL")!.stock).toMatchObject([{ cantidad: 9 }]);
});

test("un archivo que no es Excel da un mensaje claro y planta no puede subirlo", async () => {
  const app = crearApp(await depsDePrueba());
  const mal = subir("almacen", false, "esto no es un excel");
  const res = await app.request(mal.url, mal.init);
  expect(res.status).toBe(400);
  expect(((await res.json()) as { error: string }).error).toContain("No pude leer el archivo");
  const planta = subir("planta");
  expect((await app.request(planta.url, planta.init)).status).toBe(403);
  const sin = subir(null);
  expect((await app.request(sin.url, sin.init)).status).toBe(401);
});
