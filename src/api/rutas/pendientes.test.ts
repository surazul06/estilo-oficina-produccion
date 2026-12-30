import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { contarConsultas, depsDePrueba, json } from "../prueba";
import { eq } from "drizzle-orm";
import { compra, material, stock } from "../../db/schema";

type App = ReturnType<typeof crearApp>;
const llamar = (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));
const pendientes = async (app: App, rol: string) => (await (await app.request("/api/pendientes", { headers: { "x-rol": rol } })).json()) as { texto: string; proyectoId: string | null; proyecto: string; tipo: string; pedidoId?: string }[];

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
  return { app, deps, proyecto, item, mel: mel!.id };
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

test("pedidos de Compras: reposición bajo Stock, de proyecto bajo su proyecto; según el rol y el avance de la compra", async () => {
  const e = await entorno();
  const deps = e.deps;
  const p = await e.proyecto("Colegio");
  const crear = async (rol: string, cuerpo: object) => ((await (await llamar(e.app, "/api/pedidos", rol, { lineas: [{ materialId: e.mel, cantidad: 10 }], ...cuerpo })).json()) as { id: string }).id;
  const repo = await crear("almacen", {});
  const deProyecto = await crear("planta", { proyectoId: p });
  const lineaDe = async (id: string) => ((await (await e.app.request(`/api/pedidos/${id}`, { headers: { "x-rol": "compras" } })).json()) as { lineas: { id: string }[] }).lineas[0]!.id;

  // el orden entre pedidos creados en el mismo segundo no está definido: se compara sin orden
  const porPedido = (a: { pedidoId?: string }, b: { pedidoId?: string }) => (a.pedidoId! < b.pedidoId! ? -1 : 1);
  expect((await pendientes(e.app, "compras")).sort(porPedido).map((x) => [x.proyectoId, x.proyecto, x.texto, x.pedidoId])).toEqual([
    [null, "Stock", "1 línea por comprar", repo],
    [p, "Colegio", "1 línea por comprar", deProyecto],
  ].sort((a, b) => (a[3]! < b[3]! ? -1 : 1)));
  expect((await pendientes(e.app, "almacen")).map((x) => [x.tipo, x.pedidoId])).toContainEqual(["pedido", repo]);
  expect((await pendientes(e.app, "planta")).map((x) => [x.tipo, x.pedidoId])).toContainEqual(["pedido", deProyecto]);
  for (const rol of ["ventas", "diseno", "coordinacion"]) expect((await pendientes(e.app, rol)).filter((x) => x.pedidoId)).toEqual([]);

  // Compras compra todo lo de la reposición: ya no es suyo, ahora Almacén debe recibirlo
  const comprada = await llamar(e.app, `/api/pedidos/lineas/${await lineaDe(repo)}/compras`, "compras", { proveedor: { nombre: "Maderera" }, cantidad: 10, precioUnitario: 50, incluyeIgv: true });
  expect(comprada.status).toBe(201);
  expect((await pendientes(e.app, "compras")).map((x) => x.pedidoId)).toEqual([deProyecto]);
  const almacen = (await pendientes(e.app, "almacen")).filter((x) => x.pedidoId);
  expect(almacen.map((x) => [x.tipo, x.proyecto, x.texto])).toEqual([["recibir", "Stock", "1 línea por recibir"]]);
  // nada de lo que sale por la API de Pendientes lleva precios ni proveedores
  expect(JSON.stringify(await pendientes(e.app, "gerencia"))).not.toMatch(/precio|proveedor|Maderera/);

  // compra a medias y recibe lo comprado: Compras aún debe comprar el resto y Almacén no tiene nada que recibir
  const linea2 = await lineaDe(deProyecto);
  await llamar(e.app, `/api/pedidos/lineas/${linea2}/compras`, "compras", { proveedor: { nombre: "Maderera" }, cantidad: 6, precioUnitario: 50, incluyeIgv: true });
  const idCompra = (await deps.db.select().from(compra).where(eq(compra.lineaId, linea2)))[0]!.id;
  expect((await llamar(e.app, `/api/compras/${idCompra}/recepciones`, "almacen", { cantidad: 6 })).status).toBe(201);
  expect((await pendientes(e.app, "compras")).filter((x) => x.pedidoId === deProyecto).map((x) => x.texto)).toEqual(["1 línea por comprar"]);
  expect((await pendientes(e.app, "almacen")).filter((x) => x.pedidoId === deProyecto)).toEqual([]);

  // compra 2 más sin recibir y archiva el proyecto: ya no hay que comprar, pero Almacén aún debe recibir lo comprado
  await llamar(e.app, `/api/pedidos/lineas/${linea2}/compras`, "compras", { proveedor: { nombre: "Maderera" }, cantidad: 2, precioUnitario: 50, incluyeIgv: true });
  await llamar(e.app, `/api/proyectos/${p}/archivar`, "gerencia");
  expect((await pendientes(e.app, "compras")).filter((x) => x.pedidoId === deProyecto)).toEqual([]);
  expect((await pendientes(e.app, "planta")).filter((x) => x.pedidoId === deProyecto)).toEqual([]);
  expect((await pendientes(e.app, "almacen")).filter((x) => x.pedidoId === deProyecto).map((x) => [x.tipo, x.proyecto, x.texto])).toEqual([["recibir", "Colegio", "1 línea por recibir"]]);
});

test("con más proyectos no se hacen más consultas a la base (ni en pendientes ni en el requerimiento)", async () => {
  const e = await entorno();
  const crear = async (n: number) => { const p = await e.proyecto(`Colegio ${n}`, new Date(Date.UTC(2027, 0, n))); await e.item(p, 5, true); return p; };
  await crear(1);
  let ultimo = await crear(2);
  const contar = async () => [await contarConsultas(e.deps.db, () => pendientes(e.app, "gerencia")), await contarConsultas(e.deps.db, async () => e.app.request(`/api/proyectos/${ultimo}/requerimiento`, { headers: { "x-rol": "gerencia" } }))];
  const conDos = await contar();
  for (let n = 3; n <= 6; n++) ultimo = await crear(n);
  expect(await contar()).toEqual(conDos);
  expect(conDos[0]).toBeGreaterThan(0);
});

test("el resumen de la lista de proyectos dice lo mismo que el avance y el resumen de cada uno", async () => {
  const e = await entorno();
  const a = await e.proyecto("Primero", new Date(Date.UTC(2027, 0, 1)));
  const b = await e.proyecto("Segundo", new Date(Date.UTC(2027, 1, 1)));
  await e.item(a, 5, true); await e.item(b, 7, true); await e.item(b, 2, false);
  await e.proyecto("Vacío");
  await e.deps.db.insert(stock).values({ materialId: e.mel, color: "Haya", cantidad: 0.4 }); // alcanza solo para el que va delante
  const ver = async <T>(ruta: string) => (await (await e.app.request(ruta, { headers: { "x-rol": "ventas" } })).json()) as T;
  const lista = await ver<{ id: string }[]>("/api/proyectos/resumenes");
  expect(lista).toHaveLength(3);
  for (const r of lista) {
    const avance = await ver<{ general: object; tiempo: { diasRestantes: number | null } }>(`/api/proyectos/${r.id}/avance`);
    const resumen = await ver<{ materialesConFaltante: number; materialesSinDatoDeStock: number }>(`/api/proyectos/${r.id}/resumen`);
    expect(r).toEqual({ id: r.id, general: avance.general, diasRestantes: avance.tiempo.diasRestantes, materialesConFaltante: resumen.materialesConFaltante, materialesSinDatoStock: resumen.materialesSinDatoDeStock } as never);
  }
  await llamar(e.app, `/api/proyectos/${a}/archivar`, "gerencia");
  expect((await ver<{ id: string }[]>("/api/proyectos/resumenes?estado=archivado")).map((r) => r.id)).toEqual([a]);
  expect((await e.app.request("/api/proyectos/resumenes")).status).toBe(401);
});
