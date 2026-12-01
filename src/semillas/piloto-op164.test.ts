import { test, expect } from "bun:test";
import { crearApp } from "../api/app";
import { depsDePrueba } from "../api/prueba";
import { cargarPilotoOp164, MODELOS } from "./piloto-op164";

async function cargado() {
  const app = crearApp(await depsDePrueba());
  const r = await cargarPilotoOp164(app);
  return { app, ...r };
}
const get = async <T>(app: ReturnType<typeof crearApp>, ruta: string) => (await app.request(ruta, { headers: { "x-rol": "diseno" } })).json() as Promise<T>;

test("carga los 6 modelos como borrador de fuente propuesta_ia, con sus pendientes anotados", async () => {
  const { app } = await cargado();
  const modelos = await get<{ id: string; codigo: string; versiones: { id: string; estado: string }[] }[]>(app, "/api/modelos");
  expect(modelos.map((m) => m.codigo).sort()).toEqual(MODELOS.map((m) => m.codigo).sort());
  for (const m of modelos) {
    expect(m.versiones).toMatchObject([{ estado: "borrador" }]);
    const v = await get<{ notas: string; fuente: string }>(app, `/api/versiones/${m.versiones[0]!.id}`);
    expect(v.fuente).toBe("propuesta_ia");
    expect(v.notas).toContain("Pendiente de completar");
  }
});

test("la mesa de 65×65 lleva su tablero y la base del porta CPU con las medidas del plano", async () => {
  const { app, modelos } = await cargado();
  const v = await get<{ piezas: { nombre: string; largoMm: number; anchoMm: number; consumoPorUnidad: number }[] }>(app, `/api/versiones/${modelos["MES-CPU-650"]}`);
  expect(v.piezas.map((p) => [p.nombre, p.largoMm, p.anchoMm])).toEqual([["Tablero superior", 650, 650], ["Base porta CPU", 400, 275]]);
  expect(v.piezas[0]!.consumoPorUnidad).toBeCloseTo(0.4225);
});

test("las sillas tienen asiento y respaldar como piezas de terceros", async () => {
  const { app, modelos } = await cargado();
  const v = await get<{ piezas: { area: string }[] }>(app, `/api/versiones/${modelos["SIL-DOC-PRISMA"]}`);
  expect(v.piezas.map((p) => p.area)).toEqual(["tercero", "tercero"]);
});

test("el proyecto trae los 6 ítems de la OP con sus cantidades y la norma MINEDU", async () => {
  const { app, proyectoId } = await cargado();
  const p = await get<{ normaAplicable: string; codigoOp: string; items: { cantidad: number; estado: string; colores: Record<string, string> }[] }>(app, `/api/proyectos/${proyectoId}`);
  expect(p).toMatchObject({ normaAplicable: "minedu_ebr", codigoOp: "Z0100-164" });
  expect(p.items.map((i) => i.cantidad).sort((a, b) => a - b)).toEqual([1, 10, 11, 20, 20, 62]);
  expect(p.items.every((i) => i.estado === "por_revisar")).toBe(true);
  expect(p.items.find((i) => i.cantidad === 11)!.colores).toMatchObject({ melamina: "Haya", canto: "Negro" });
});

test("el candado: ningún ítem se puede aprobar mientras las versiones sigan en borrador", async () => {
  const { app, proyectoId } = await cargado();
  const { items } = await get<{ items: { id: string }[] }>(app, `/api/proyectos/${proyectoId}`);
  for (const i of items) {
    const res = await app.request(`/api/items/${i.id}/transicion`, { method: "POST", headers: { "content-type": "application/json", "x-rol": "diseno" }, body: JSON.stringify({ hacia: "aprobado_tecnico" }) });
    expect(res.status).toBe(409);
  }
  expect((await get<{ lineas: unknown[] }>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas).toEqual([]);
});

test("cargar dos veces falla con un mensaje claro y no duplica", async () => {
  const { app } = await cargado();
  await expect(cargarPilotoOp164(app)).rejects.toThrow("ya están cargados");
  expect((await get<unknown[]>(app, "/api/modelos")).length).toBe(6);
});

test("con sinProyecto carga solo la biblioteca (materiales y modelos) y la OP se puede importar después", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const r = await cargarPilotoOp164(app, { sinProyecto: true });
  expect(r.proyectoId).toBe("");
  expect(Object.keys(r.modelos).length).toBe(6);
  const proyectos = (await (await app.request("/api/proyectos", { headers: { "x-rol": "ventas" } })).json()) as unknown[];
  expect(proyectos.length).toBe(0);
});
