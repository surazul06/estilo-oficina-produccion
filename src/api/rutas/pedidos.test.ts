import { test, expect } from "bun:test";
import { eq } from "drizzle-orm";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { material, proveedor, pedido, lineaPedido, compra, recepcion, stock } from "../../db/schema";
import { proyectoConItems } from "../../web/fixturas";
import { normalizarTexto } from "../../domain/texto";

test("las tablas de compras existen y aceptan una fila de cada una", async () => {
  const { db } = await depsDePrueba();
  const [mat] = await db.insert(material).values({ nombre: "Cinta de embalaje", tipo: "embalaje", ubicacion: "Estante 3", unidadCompra: "rollo", unidadConsumo: "rollo", factorConversion: 1 }).returning();
  const [prov] = await db.insert(proveedor).values({ nombre: "Ferretería Ñandú", nombreNormalizado: normalizarTexto("Ferretería Ñandú"), telefono: "999" }).returning();
  const [ped] = await db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
  const [lin] = await db.insert(lineaPedido).values({ pedidoId: ped!.id, materialId: mat!.id, cantidad: 10 }).returning();
  const [com] = await db.insert(compra).values({ lineaId: lin!.id, proveedorId: prov!.id, cantidad: 10, precioUnitario: 5.5, incluyeIgv: true, registradoPor: "usuario-compras" }).returning();
  const [rec] = await db.insert(recepcion).values({ compraId: com!.id, cantidad: 4, registradoPor: "usuario-almacen" }).returning();
  expect(rec!.anuladaEn).toBeNull();
  expect((await db.select().from(material).where(eq(material.id, mat!.id)))[0]!.tipo).toBe("embalaje");
  // el nombre del proveedor es único sin distinguir mayúsculas ni tildes
  await expect((async () => await db.insert(proveedor).values({ nombre: "FERRETERIA ÑANDU", nombreNormalizado: normalizarTexto("FERRETERIA ÑANDU") }))()).rejects.toThrow();
  // las cantidades deben ser positivas
  await expect((async () => await db.insert(lineaPedido).values({ pedidoId: ped!.id, materialId: mat!.id, cantidad: 0 }))()).rejects.toThrow();
  await expect((async () => await db.insert(recepcion).values({ compraId: com!.id, cantidad: 0, registradoPor: "usuario-almacen" }))()).rejects.toThrow();
});

type App = ReturnType<typeof crearApp>;
const llamar = (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));
const leer = async <T>(app: App, ruta: string, rol = "almacen") => (await app.request(ruta, { headers: { "x-rol": rol } })).json() as Promise<T>;

async function entorno() {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const f = await proyectoConItems(deps);
  return { deps, app, f };
}

test("almacén crea un pedido de reposición y planta uno para un ítem; ventas y compras no pueden", async () => {
  const { app, f } = await entorno();
  const rep = await llamar(app, "/api/pedidos", "almacen", { nota: "Reponer", lineas: [{ materialId: f.reg, cantidad: 20 }] });
  expect(rep.status).toBe(201);
  const idRep = ((await rep.json()) as { id: string }).id;
  const det = await leer<{ motivo: string; proyecto: unknown; lineas: { material: string; unidad: string; estado: string; cantidad: number; comprado: number; recibido: number }[] }>(app, `/api/pedidos/${idRep}`);
  expect(det.motivo).toBe("stock");
  expect(det.proyecto).toBeNull();
  expect(det.lineas).toHaveLength(1);
  expect(det.lineas[0]).toMatchObject({ material: "Regatón de PVC", unidad: "unidad", estado: "pedida", cantidad: 20, comprado: 0, recibido: 0 });

  const itm = await llamar(app, "/api/pedidos", "planta", { proyectoId: f.proyectoId, itemId: f.aprobado, lineas: [{ materialId: f.mel, color: "Haya", cantidad: 3 }, { materialId: f.tubo, cantidad: 2, nota: "barras" }] });
  expect(itm.status).toBe(201);
  const det2 = await leer<{ motivo: string; proyecto: string }>(app, `/api/pedidos/${((await itm.json()) as { id: string }).id}`);
  expect(det2.motivo).toBe("proyecto");
  expect(det2.proyecto).toBe("Equipamiento CETPRO");

  for (const rol of ["ventas", "compras"]) {
    expect((await llamar(app, "/api/pedidos", rol, { lineas: [{ materialId: f.reg, cantidad: 1 }] })).status).toBe(403);
  }
  expect((await llamar(app, "/api/pedidos", null, { lineas: [{ materialId: f.reg, cantidad: 1 }] })).status).toBe(401);
});

test("rechaza cantidad 0, material inexistente, sin líneas e ítem de otro proyecto, sin dejar pedidos a medias", async () => {
  const { deps, app, f } = await entorno();
  const otro = ((await (await llamar(app, "/api/proyectos", "ventas", { nombre: "Otro", cliente: "C", normaAplicable: "expediente" })).json()) as { id: string }).id;
  const casos = [
    { lineas: [{ materialId: f.reg, cantidad: 0 }] },
    { lineas: [{ materialId: f.reg, cantidad: 5 }, { materialId: "no-existe", cantidad: 1 }] },
    { lineas: [] },
    { proyectoId: otro, itemId: f.aprobado, lineas: [{ materialId: f.reg, cantidad: 1 }] },
    { itemId: f.aprobado, lineas: [{ materialId: f.reg, cantidad: 1 }] },
  ];
  for (const c of casos) expect((await llamar(app, "/api/pedidos", "almacen", c)).status).toBe(400);
  expect(await deps.db.select().from(pedido)).toHaveLength(0);
  expect(await deps.db.select().from(lineaPedido)).toHaveLength(0);
});

test("el listado filtra por estado y por proyecto", async () => {
  const { deps, app, f } = await entorno();
  const crear = async (cuerpo: unknown) => ((await (await llamar(app, "/api/pedidos", "almacen", cuerpo)).json()) as { id: string }).id;
  const a = await crear({ lineas: [{ materialId: f.reg, cantidad: 10 }] });
  const b = await crear({ proyectoId: f.proyectoId, lineas: [{ materialId: f.mel, cantidad: 4 }] });
  const [lineaB] = await deps.db.select().from(lineaPedido).where(eq(lineaPedido.pedidoId, b));
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur" }).returning();
  await deps.db.insert(compra).values({ lineaId: lineaB!.id, proveedorId: prov!.id, cantidad: 4, precioUnitario: 100, incluyeIgv: false, registradoPor: "usuario-compras" });

  type Fila = { id: string; solicitante: string; proyecto: string | null; motivo: string; estado: string };
  const todos = await leer<Fila[]>(app, "/api/pedidos");
  expect(todos.map((p) => p.id).sort()).toEqual([a, b].sort());
  expect(todos.find((p) => p.id === a)).toMatchObject({ motivo: "stock", proyecto: null, estado: "pedido", solicitante: "almacen" });
  expect(todos.find((p) => p.id === b)).toMatchObject({ motivo: "proyecto", proyecto: "Equipamiento CETPRO", estado: "en_compra" });
  expect((await leer<Fila[]>(app, "/api/pedidos?estado=en_compra")).map((p) => p.id)).toEqual([b]);
  expect((await leer<Fila[]>(app, "/api/pedidos?estado=pedido")).map((p) => p.id)).toEqual([a]);
  expect((await leer<Fila[]>(app, `/api/pedidos?proyectoId=${f.proyectoId}`)).map((p) => p.id)).toEqual([b]);
  expect((await leer<Fila[]>(app, "/api/pedidos?estado=recibido"))).toEqual([]);
  expect((await app.request("/api/pedidos?estado=raro", { headers: { "x-rol": "almacen" } })).status).toBe(400);
  expect((await app.request("/api/pedidos")).status).toBe(401);
});

test("el detalle calcula comprado y recibido sin contar recepciones anuladas, y trae las compras solo a quien ve precios", async () => {
  const { deps, app, f } = await entorno();
  const id = ((await (await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: f.reg, cantidad: 10 }] })).json()) as { id: string }).id;
  const [lin] = await deps.db.select().from(lineaPedido).where(eq(lineaPedido.pedidoId, id));
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Ferretería Ñandú", nombreNormalizado: "ferreteria nandu" }).returning();
  const [c1] = await deps.db.insert(compra).values({ lineaId: lin!.id, proveedorId: prov!.id, cantidad: 6, precioUnitario: 7.5, incluyeIgv: true, registradoPor: "usuario-compras" }).returning();
  const [r1] = await deps.db.insert(recepcion).values({ compraId: c1!.id, cantidad: 4, registradoPor: "usuario-almacen" }).returning();
  const [r2] = await deps.db.insert(recepcion).values({ compraId: c1!.id, cantidad: 2, registradoPor: "usuario-almacen", anuladaEn: new Date(), anuladaPor: "usuario-almacen" }).returning();

  type Det = { estado: string; lineas: { estado: string; comprado: number; recibido: number; compras?: { proveedor: string; precioUnitario: number; incluyeIgv: boolean; cantidad: number; recibido: number }[] }[] };
  for (const rol of ["compras", "contabilidad", "gerencia", "almacen", "planta", "admin"]) {
    const d = await leer<Det>(app, `/api/pedidos/${id}`, rol);
    expect(d.estado).toBe("recibido_parcial");
    expect(d.lineas[0]).toMatchObject({ estado: "recibida_parcial", comprado: 6, recibido: 4 });
    expect(d.lineas[0]!.compras).toHaveLength(1);
    expect(d.lineas[0]!.compras![0]).toMatchObject({ proveedor: "Ferretería Ñandú", precioUnitario: 7.5, incluyeIgv: true, cantidad: 6, recibido: 4 });
    const recs = (d.lineas[0]!.compras![0] as unknown as { recepciones: { id: string; cantidad: number; fecha: string; anulada: boolean }[] }).recepciones;
    expect(recs.map((x) => ({ id: x.id, cantidad: x.cantidad, anulada: x.anulada }))).toEqual([{ id: r1!.id, cantidad: 4, anulada: false }, { id: r2!.id, cantidad: 2, anulada: true }]);
    expect(typeof recs[0]!.fecha).toBe("string");
  }
});

test("ventas, diseño, coordinación y el visor no reciben precios ni proveedores en ningún campo", async () => {
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, accesoAbierto: true } });
  const app = crearApp(deps);
  const f = await proyectoConItems(deps);
  const id = ((await (await llamar(app, "/api/pedidos", "planta", { proyectoId: f.proyectoId, lineas: [{ materialId: f.reg, cantidad: 10 }] })).json()) as { id: string }).id;
  const [lin] = await deps.db.select().from(lineaPedido).where(eq(lineaPedido.pedidoId, id));
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Proveedor Secreto SAC", nombreNormalizado: "proveedor secreto sac" }).returning();
  const [c1] = await deps.db.insert(compra).values({ lineaId: lin!.id, proveedorId: prov!.id, cantidad: 10, precioUnitario: 123.45, incluyeIgv: true, registradoPor: "usuario-compras" }).returning();
  await deps.db.insert(recepcion).values({ compraId: c1!.id, cantidad: 3, registradoPor: "usuario-almacen" });

  for (const rol of ["ventas", "diseno", "coordinacion", null]) {
    const rutas = [`/api/pedidos/${id}`, "/api/pedidos"];
    for (const ruta of rutas) {
      const res = await app.request(ruta, rol ? { headers: { "x-rol": rol } } : undefined);
      expect(res.status).toBe(200);
      const texto = await res.text();
      for (const prohibido of ["precioUnitario", "Proveedor Secreto", "proveedor", "123.45", "incluyeIgv", "\"compras\"", "recepciones"]) expect(texto).not.toContain(prohibido);
    }
    const det = (await (await app.request(`/api/pedidos/${id}`, rol ? { headers: { "x-rol": rol } } : undefined)).json()) as { lineas: Record<string, unknown>[] };
    expect("compras" in det.lineas[0]!).toBe(false);
    expect(det.lineas[0]).toMatchObject({ comprado: 10, recibido: 3 });
  }
  expect((await app.request(`/api/pedidos/no-existe`)).status).toBe(404);
});

async function pedidoDe20(app: App, f: { reg: string }) {
  const id = ((await (await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: f.reg, cantidad: 20 }] })).json()) as { id: string }).id;
  const det = await leer<{ lineas: { id: string }[] }>(app, `/api/pedidos/${id}`);
  return { id, lineaId: det.lineas[0]!.id };
}
const estadoDeLinea = async (app: App, id: string) => (await leer<{ lineas: { estado: string }[] }>(app, `/api/pedidos/${id}`)).lineas[0]!.estado;

test("20 planchas se reparten entre dos proveedores: pedida, comprada_parcial, comprada; una tercera compra se rechaza", async () => {
  const { deps, app, f } = await entorno();
  const { id, lineaId } = await pedidoDe20(app, f);
  expect(await estadoDeLinea(app, id)).toBe("pedida");
  const c1 = await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Maderera Sur", telefono: "999" }, cantidad: 12, precioUnitario: 150, incluyeIgv: false });
  expect(c1.status).toBe(201);
  expect(typeof ((await c1.json()) as { id: string }).id).toBe("string");
  expect(await estadoDeLinea(app, id)).toBe("comprada_parcial");
  expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Tableros Lima" }, cantidad: 8, precioUnitario: 160, incluyeIgv: true })).status).toBe(201);
  expect(await estadoDeLinea(app, id)).toBe("comprada");
  const tercera = await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Otro Nuevo SAC" }, cantidad: 1, precioUnitario: 1, incluyeIgv: true });
  expect(tercera.status).toBe(409);
  expect(await deps.db.select().from(compra)).toHaveLength(2);
  // la compra rechazada no deja un proveedor nuevo
  expect((await deps.db.select().from(proveedor)).map((p) => p.nombre).sort()).toEqual(["Maderera Sur", "Tableros Lima"]);
  const det = await leer<{ lineas: { compras: { proveedor: string; cantidad: number }[] }[] }>(app, `/api/pedidos/${id}`, "compras");
  expect(det.lineas[0]!.compras.map((k) => [k.proveedor, k.cantidad])).toEqual([["Maderera Sur", 12], ["Tableros Lima", 8]]);
});

test("«MADERERA SUR» reutiliza el proveedor existente y un proveedor se puede indicar por id", async () => {
  const { deps, app, f } = await entorno();
  const { lineaId } = await pedidoDe20(app, f);
  await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Maderera Sur" }, cantidad: 5, precioUnitario: 10, incluyeIgv: true });
  await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "  MADERERA SUR " }, cantidad: 5, precioUnitario: 10, incluyeIgv: true });
  const provs = await deps.db.select().from(proveedor);
  expect(provs).toHaveLength(1);
  expect(await deps.db.select().from(compra)).toHaveLength(2);
  expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { id: provs[0]!.id }, cantidad: 5, precioUnitario: 10, incluyeIgv: true })).status).toBe(201);
  expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { id: "no-existe" }, cantidad: 1, precioUnitario: 10, incluyeIgv: true })).status).toBe(404);
});

test("almacén no puede comprar; cantidad, precio y línea se validan", async () => {
  const { deps, app, f } = await entorno();
  const { lineaId } = await pedidoDe20(app, f);
  const ok = { proveedor: { nombre: "Maderera Sur" }, cantidad: 5, precioUnitario: 10, incluyeIgv: true };
  expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "almacen", ok)).status).toBe(403);
  expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, null, ok)).status).toBe(401);
  expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "admin", ok)).status).toBe(201);
  for (const malo of [{ ...ok, cantidad: 0 }, { ...ok, precioUnitario: -1 }, { ...ok, proveedor: { nombre: " " } }, { ...ok, incluyeIgv: undefined }]) {
    expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", malo)).status).toBe(400);
  }
  expect((await llamar(app, "/api/pedidos/lineas/no-existe/compras", "compras", ok)).status).toBe(404);
  expect(await deps.db.select().from(compra)).toHaveLength(1);
});

test("dos compras simultáneas que juntas pasan de lo pedido: solo una entra", async () => {
  const { deps, app, f } = await entorno();
  const { lineaId } = await pedidoDe20(app, f);
  const cuerpo = (nombre: string) => ({ proveedor: { nombre }, cantidad: 15, precioUnitario: 10, incluyeIgv: true });
  const res = await Promise.all([
    llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", cuerpo("Proveedor A")),
    llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", cuerpo("Proveedor B")),
  ]);
  expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(await deps.db.select().from(compra)).toHaveLength(1);
  expect(await deps.db.select().from(proveedor)).toHaveLength(1);
});

test("GET /proveedores lo ven quienes ven precios, ordenado por nombre; ventas recibe 403", async () => {
  const { deps, app } = await entorno();
  await deps.db.insert(proveedor).values([
    { nombre: "Zeta", nombreNormalizado: "zeta" }, { nombre: "Alfa", nombreNormalizado: "alfa", telefono: "1" },
  ]);
  for (const rol of ["compras", "almacen", "gerencia"]) {
    const lista = await leer<{ nombre: string }[]>(app, "/api/proveedores", rol);
    expect(lista.map((p) => p.nombre)).toEqual(["Alfa", "Zeta"]);
  }
  for (const rol of ["ventas", "diseno", "coordinacion"]) expect((await app.request("/api/proveedores", { headers: { "x-rol": rol } })).status).toBe(403);
  expect((await app.request("/api/proveedores")).status).toBe(401);
});

// ---- Recepciones: suben el stock y se anulan ----
async function compraDe(app: App, f: { reg: string }, cantidad = 12, color?: string) {
  const id = ((await (await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: f.reg, cantidad: 20, color }] })).json()) as { id: string }).id;
  const lineaId = (await leer<{ lineas: { id: string }[] }>(app, `/api/pedidos/${id}`)).lineas[0]!.id;
  const k = await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Maderera Sur" }, cantidad, precioUnitario: 10, incluyeIgv: true });
  return { pedidoId: id, compraId: ((await k.json()) as { id: string }).id };
}
const stockDe = async (deps: Awaited<ReturnType<typeof depsDePrueba>>, materialId: string) => deps.db.select().from(stock).where(eq(stock.materialId, materialId));

test("recibir 12 de una compra de 12 sube el stock a 12; recibir 13 se rechaza sin tocar nada", async () => {
  const { deps, app, f } = await entorno();
  const { pedidoId, compraId } = await compraDe(app, f);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 13 })).status).toBe(409);
  expect(await stockDe(deps, f.reg)).toHaveLength(0);
  expect(await deps.db.select().from(recepcion)).toHaveLength(0);
  const res = await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 12 });
  expect(res.status).toBe(201);
  const { id } = (await res.json()) as { id: string };
  expect(await stockDe(deps, f.reg)).toMatchObject([{ materialId: f.reg, color: null, cantidad: 12 }]);
  expect((await deps.db.select().from(recepcion).where(eq(recepcion.id, id)))[0]).toMatchObject({ compraId, cantidad: 12, registradoPor: "usuario-almacen", anuladaEn: null });
  expect(await estadoDeLinea(app, pedidoId)).toBe("recibida_parcial");
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 1 })).status).toBe(409);
  expect((await stockDe(deps, f.reg))[0]!.cantidad).toBe(12);
});

test("solo almacén y admin reciben; cantidad inválida, compra inexistente y cantidad no entera se rechazan", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f);
  for (const rol of ["compras", "planta", "ventas"]) expect((await llamar(app, `/api/compras/${compraId}/recepciones`, rol, { cantidad: 1 })).status).toBe(403);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, null, { cantidad: 1 })).status).toBe(401);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 0 })).status).toBe(400);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", {})).status).toBe(400);
  expect((await llamar(app, "/api/compras/no-existe/recepciones", "almacen", { cantidad: 1 })).status).toBe(404);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 1.5 })).status).toBe(400);
  expect(await stockDe(deps, f.reg)).toHaveLength(0);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "admin", { cantidad: 2 })).status).toBe(201);
});

test("«Negro» y luego «negro» suman en la misma fila de stock", async () => {
  const { deps, app, f } = await entorno();
  const a = await compraDe(app, f, 12, "Negro");
  const b = await compraDe(app, f, 12, "negro");
  expect((await llamar(app, `/api/compras/${a.compraId}/recepciones`, "almacen", { cantidad: 5 })).status).toBe(201);
  expect((await llamar(app, `/api/compras/${b.compraId}/recepciones`, "almacen", { cantidad: 4 })).status).toBe(201);
  expect(await stockDe(deps, f.reg)).toMatchObject([{ color: "Negro", cantidad: 9 }]);
});

test("anular una recepción resta el stock, la deja en el historial y la línea vuelve a comprada_parcial (12 de 20); no se anula dos veces", async () => {
  const { deps, app, f } = await entorno();
  const { pedidoId, compraId } = await compraDe(app, f);
  const { id } = (await (await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 12 })).json()) as { id: string };
  expect((await llamar(app, `/api/recepciones/${id}`, "compras", undefined, "DELETE")).status).toBe(403);
  expect((await llamar(app, `/api/recepciones/${id}`, "almacen", undefined, "DELETE")).status).toBe(200);
  expect((await stockDe(deps, f.reg))[0]!.cantidad).toBe(0);
  expect((await deps.db.select().from(recepcion).where(eq(recepcion.id, id)))[0]).toMatchObject({ anuladaPor: "usuario-almacen" });
  expect((await deps.db.select().from(recepcion).where(eq(recepcion.id, id)))[0]!.anuladaEn).not.toBeNull();
  expect(await estadoDeLinea(app, pedidoId)).toBe("comprada_parcial");
  expect((await llamar(app, `/api/recepciones/${id}`, "almacen", undefined, "DELETE")).status).toBe(409);
  expect((await stockDe(deps, f.reg))[0]!.cantidad).toBe(0);
  expect((await llamar(app, "/api/recepciones/no-existe", "almacen", undefined, "DELETE")).status).toBe(404);
  // lo anulado libera cupo para volver a recibir
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 12 })).status).toBe(201);
  expect((await stockDe(deps, f.reg))[0]!.cantidad).toBe(12);
});

test("anular con el stock ya consumido da conflicto y no cambia nada", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f);
  const { id } = (await (await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 12 })).json()) as { id: string };
  expect((await llamar(app, `/api/materiales/${f.reg}/stock`, "almacen", { color: null, cantidad: 5 }, "PUT")).status).toBe(200);
  expect((await llamar(app, `/api/recepciones/${id}`, "almacen", undefined, "DELETE")).status).toBe(409);
  expect((await stockDe(deps, f.reg))[0]!.cantidad).toBe(5);
  expect((await deps.db.select().from(recepcion).where(eq(recepcion.id, id)))[0]!.anuladaEn).toBeNull();
});

test("dos recepciones simultáneas de 12 sobre una compra de 12: solo una entra y el stock no se duplica", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f);
  const res = await Promise.all([1, 2].map(() => llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 12 })));
  expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(await deps.db.select().from(recepcion)).toHaveLength(1);
  expect(await stockDe(deps, f.reg)).toMatchObject([{ cantidad: 12 }]);
});

test("dos anulaciones simultáneas de la misma recepción: el stock se resta una sola vez", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f);
  const { id } = (await (await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 12 })).json()) as { id: string };
  await llamar(app, `/api/materiales/${f.reg}/stock`, "almacen", { color: null, cantidad: 30 }, "PUT");
  const res = await Promise.all([1, 2].map(() => llamar(app, `/api/recepciones/${id}`, "almacen", undefined, "DELETE")));
  expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await stockDe(deps, f.reg))[0]!.cantidad).toBe(18);
});

test("colores con tilde y mayúscula («Ébano», «MARRÓN») sin fila previa: el stock queda con lo recibido y la anulación lo devuelve", async () => {
  const { deps, app, f } = await entorno();
  for (const color of ["Ébano", "MARRÓN"]) {
    const { pedidoId, compraId } = await compraDe(app, f, 12, color);
    const res = await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 7 });
    expect(res.status).toBe(201);
    const fila = (await stockDe(deps, f.reg)).find((s) => s.color === color);
    expect(fila).toMatchObject({ color, cantidad: 7 });
    expect(await estadoDeLinea(app, pedidoId)).toBe("recibida_parcial");
    // una segunda recepción suma sobre la misma fila
    const { id } = (await (await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 2 })).json()) as { id: string };
    expect((await stockDe(deps, f.reg)).filter((s) => s.color === color)).toMatchObject([{ cantidad: 9 }]);
    expect((await llamar(app, `/api/recepciones/${id}`, "almacen", undefined, "DELETE")).status).toBe(200);
    expect((await stockDe(deps, f.reg)).find((s) => s.color === color)!.cantidad).toBe(7);
  }
  expect(await stockDe(deps, f.reg)).toHaveLength(2);
});

test("dos primeras recepciones simultáneas del mismo color sin fila de stock: una sola fila con la suma", async () => {
  const { deps, app, f } = await entorno();
  const a = await compraDe(app, f, 12, "Ébano");
  const b = await compraDe(app, f, 12, "Ébano");
  const res = await Promise.all([a, b].map((k) => llamar(app, `/api/compras/${k.compraId}/recepciones`, "almacen", { cantidad: 5 })));
  expect(res.map((r) => r.status)).toEqual([201, 201]);
  expect(await stockDe(deps, f.reg)).toMatchObject([{ color: "Ébano", cantidad: 10 }]);
});

// ---- Arreglos de la revisión final ----
test("una unidad entera no admite cantidades con decimales al pedir ni al comprar; una unidad con medidas sí", async () => {
  const { deps, app, f } = await entorno();
  const [metros] = await deps.db.insert(material).values({ nombre: "Cinta de borde", tipo: "accesorio", unidadCompra: "metro", unidadConsumo: "metro", factorConversion: 1 }).returning();
  // pedir 2.5 regatones (unidad) o 1.5 planchas se rechaza; 2.5 metros vale
  expect((await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: f.reg, cantidad: 2.5 }] })).status).toBe(400);
  expect((await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: f.reg, cantidad: 2 }, { materialId: f.mel, cantidad: 1.5 }] })).status).toBe(400);
  expect(await deps.db.select().from(pedido)).toHaveLength(0);
  expect((await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: metros!.id, cantidad: 2.5 }] })).status).toBe(201);
  // la compra de una línea de unidad entera también debe ser entera
  const { lineaId } = await pedidoDe20(app, f);
  expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Maderera Sur" }, cantidad: 2.5, precioUnitario: 1, incluyeIgv: true })).status).toBe(400);
  expect(await deps.db.select().from(compra)).toHaveLength(0);
  expect(await deps.db.select().from(proveedor)).toHaveLength(0);
  expect((await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Maderera Sur" }, cantidad: 3, precioUnitario: 1, incluyeIgv: true })).status).toBe(201);
});

test("recibir y anular no tocan actualizadoEn de una fila de stock existente (es la confirmación de Almacén); una fila nueva sí lleva la fecha de la recepción", async () => {
  const { deps, app, f } = await entorno();
  const vieja = new Date("2025-01-01T00:00:00Z");
  await deps.db.insert(stock).values({ materialId: f.reg, color: null, cantidad: 3, actualizadoEn: vieja });
  const { compraId } = await compraDe(app, f);
  const { id } = (await (await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 5 })).json()) as { id: string };
  expect((await stockDe(deps, f.reg)).map((s) => [s.cantidad, s.actualizadoEn.getTime()])).toEqual([[8, vieja.getTime()]]);
  expect((await llamar(app, `/api/recepciones/${id}`, "almacen", undefined, "DELETE")).status).toBe(200);
  expect((await stockDe(deps, f.reg)).map((s) => [s.cantidad, s.actualizadoEn.getTime()])).toEqual([[3, vieja.getTime()]]);

  // sin fila previa: la fila que crea la recepción lleva la fecha de ahora
  const antes = Date.now();
  const otra = await compraDe(app, { reg: f.reg }, 12, "Rojo");
  expect((await llamar(app, `/api/compras/${otra.compraId}/recepciones`, "almacen", { cantidad: 4 })).status).toBe(201);
  const nueva = (await stockDe(deps, f.reg)).find((s) => s.color === "Rojo")!;
  expect(nueva.actualizadoEn.getTime()).toBeGreaterThanOrEqual(antes - 1000);
});

test("el proveedor nuevo y la compra guardan cada dato en su columna", async () => {
  const { deps, app, f } = await entorno();
  const { lineaId } = await pedidoDe20(app, f);
  const res = await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", {
    proveedor: { nombre: "Maderera Sur", contacto: "Rosa Pérez", telefono: "999111222", enlace: "https://maderera.example", nota: "Entrega en 2 días" },
    cantidad: 7, precioUnitario: 12.5, incluyeIgv: true,
  });
  expect(res.status).toBe(201);
  const [p] = await deps.db.select().from(proveedor);
  expect(p).toMatchObject({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur", contacto: "Rosa Pérez", telefono: "999111222", enlace: "https://maderera.example", nota: "Entrega en 2 días" });
  const [k] = await deps.db.select().from(compra);
  expect(k).toMatchObject({ lineaId, proveedorId: p!.id, cantidad: 7, precioUnitario: 12.5, incluyeIgv: true, registradoPor: "usuario-compras" });
});

// ───── Corregir y cancelar, duplicados y material nuevo desde el pedido ─────

async function pedidoConCompra() {
  const { deps, app, f } = await entorno();
  const idPedido = ((await (await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: f.reg, cantidad: 10 }, { materialId: f.mel, color: "Haya", cantidad: 3 }] })).json()) as { id: string }).id;
  const det = await leer<{ lineas: { id: string }[] }>(app, `/api/pedidos/${idPedido}`);
  return { deps, app, f, idPedido, linea1: det.lineas[0]!.id, linea2: det.lineas[1]!.id };
}
const comprar = (app: App, lineaId: string, cantidad: number) => llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Ferretería X" }, cantidad, precioUnitario: 2, incluyeIgv: true });

test("cancelar un pedido sin compras lo marca, no lo borra, y deja de contar en el listado y en pendientes", async () => {
  const { deps, app, idPedido } = await pedidoConCompra();
  expect((await llamar(app, `/api/pedidos/${idPedido}`, "ventas", undefined, "DELETE")).status).toBe(403);
  expect((await llamar(app, `/api/pedidos/${idPedido}`, "almacen", undefined, "DELETE")).status).toBe(200);
  expect((await llamar(app, `/api/pedidos/${idPedido}`, "almacen", undefined, "DELETE")).status).toBe(409);
  expect(await deps.db.select().from(pedido)).toHaveLength(1);
  expect((await leer<{ id: string; estado: string }[]>(app, "/api/pedidos"))[0]!.estado).toBe("anulado");
  expect((await leer<{ estado: string }>(app, `/api/pedidos/${idPedido}`)).estado).toBe("anulado");
  expect((await leer<{ pedidoId?: string }[]>(app, "/api/pendientes", "compras")).filter((p) => p.pedidoId === idPedido)).toHaveLength(0);
  // un pedido cancelado ya no admite compras
  const det = await deps.db.select().from(lineaPedido);
  expect((await comprar(app, det[0]!.id, 1)).status).toBe(404);
});

test("un pedido con compras vigentes no se cancela hasta que Compras las anule; la compra anulada libera lo pedido", async () => {
  const { app, idPedido, linea1 } = await pedidoConCompra();
  const k = ((await (await comprar(app, linea1, 6)).json()) as { id: string }).id;
  expect((await llamar(app, `/api/pedidos/${idPedido}`, "almacen", undefined, "DELETE")).status).toBe(409);
  expect((await llamar(app, `/api/pedidos/lineas/${linea1}`, "almacen", undefined, "DELETE")).status).toBe(409);
  expect((await llamar(app, `/api/compras/${k}`, "almacen", undefined, "DELETE")).status).toBe(403);
  expect((await llamar(app, `/api/compras/${k}`, "compras", undefined, "DELETE")).status).toBe(200);
  expect((await llamar(app, `/api/compras/${k}`, "compras", undefined, "DELETE")).status).toBe(409);
  const det = await leer<{ lineas: { comprado: number; estado: string; compras: { anulada: boolean }[] }[] }>(app, `/api/pedidos/${idPedido}`, "compras");
  expect(det.lineas[0]).toMatchObject({ comprado: 0, estado: "pedida" });
  expect(det.lineas[0]!.compras[0]!.anulada).toBe(true);
  // ahora se puede comprar la cantidad completa y cancelar otra vez es posible solo sin compras vigentes
  expect((await comprar(app, linea1, 10)).status).toBe(201);
  expect((await llamar(app, `/api/pedidos/${idPedido}`, "almacen", undefined, "DELETE")).status).toBe(409);
});

test("no se anula una compra con mercadería recibida hasta anular la recepción", async () => {
  const { app, idPedido, linea1 } = await pedidoConCompra();
  const k = ((await (await comprar(app, linea1, 10)).json()) as { id: string }).id;
  const rec = ((await (await llamar(app, `/api/compras/${k}/recepciones`, "almacen", { cantidad: 4 })).json()) as { id: string }).id;
  expect((await llamar(app, `/api/compras/${k}`, "compras", undefined, "DELETE")).status).toBe(409);
  expect((await llamar(app, `/api/recepciones/${rec}`, "almacen", undefined, "DELETE")).status).toBe(200);
  expect((await llamar(app, `/api/compras/${k}`, "compras", undefined, "DELETE")).status).toBe(200);
  expect((await llamar(app, `/api/compras/${k}/recepciones`, "almacen", { cantidad: 1 })).status).toBe(404);
  expect((await leer<{ estado: string }>(app, `/api/pedidos/${idPedido}`)).estado).toBe("pedido");
});

test("quitar una línea: la última no se quita (se cancela el pedido) y las demás sí, sin contar en el estado", async () => {
  const { app, idPedido, linea1, linea2 } = await pedidoConCompra();
  expect((await llamar(app, `/api/pedidos/lineas/${linea2}`, "planta", undefined, "DELETE")).status).toBe(200);
  const det = await leer<{ lineas: { id: string }[] }>(app, `/api/pedidos/${idPedido}`);
  expect(det.lineas.map((l) => l.id)).toEqual([linea1]);
  expect((await llamar(app, `/api/pedidos/lineas/${linea1}`, "planta", undefined, "DELETE")).status).toBe(409);
  expect((await llamar(app, `/api/pedidos/lineas/${linea2}`, "planta", undefined, "DELETE")).status).toBe(409);
});

test("corregir la cantidad de una línea no puede bajar de lo ya comprado y respeta las unidades enteras", async () => {
  const { app, idPedido, linea1 } = await pedidoConCompra();
  await comprar(app, linea1, 6);
  expect((await llamar(app, `/api/pedidos/lineas/${linea1}`, "almacen", { cantidad: 5 }, "PATCH")).status).toBe(409);
  expect((await llamar(app, `/api/pedidos/lineas/${linea1}`, "almacen", { cantidad: 6.5 }, "PATCH")).status).toBe(400);
  expect((await llamar(app, `/api/pedidos/lineas/${linea1}`, "almacen", { cantidad: 0 }, "PATCH")).status).toBe(400);
  expect((await llamar(app, `/api/pedidos/lineas/${linea1}`, "ventas", { cantidad: 8 }, "PATCH")).status).toBe(403);
  expect((await llamar(app, `/api/pedidos/lineas/${linea1}`, "almacen", { cantidad: 8 }, "PATCH")).status).toBe(200);
  const det = await leer<{ lineas: { cantidad: number; estado: string }[] }>(app, `/api/pedidos/${idPedido}`);
  expect(det.lineas[0]).toMatchObject({ cantidad: 8, estado: "comprada_parcial" });
});

test("el aviso de duplicado lista lo pedido sin recibir de ese material y color, con el stock, y no lleva precios", async () => {
  const { deps, app, f, linea1 } = await pedidoConCompra();
  await comprar(app, linea1, 10);
  const antes = await leer<{ pendientes: { pedido: number; comprado: number; recibido: number; porRecibir: number }[]; enStock: number | null }>(app, `/api/pedidos-pendientes-de-material?materialId=${f.reg}`, "planta");
  expect(antes.pendientes).toHaveLength(1);
  expect(antes.pendientes[0]).toMatchObject({ pedido: 10, comprado: 10, recibido: 0, porRecibir: 10 });
  expect(JSON.stringify(antes)).not.toMatch(/precio|proveedor/i);
  // otro color del mismo material no cuenta
  const otro = await leer<{ pendientes: unknown[] }>(app, `/api/pedidos-pendientes-de-material?materialId=${f.mel}&color=Gris`);
  expect(otro.pendientes).toHaveLength(0);
  const haya = await leer<{ pendientes: unknown[] }>(app, `/api/pedidos-pendientes-de-material?materialId=${f.mel}&color=${encodeURIComponent("haya")}`);
  expect(haya.pendientes).toHaveLength(1);
  // al recibirse todo deja de avisarse
  const k = (await deps.db.select().from(compra))[0]!;
  await llamar(app, `/api/compras/${k.id}/recepciones`, "almacen", { cantidad: 10 });
  expect((await leer<{ pendientes: unknown[] }>(app, `/api/pedidos-pendientes-de-material?materialId=${f.reg}`)).pendientes).toHaveLength(0);
});

test("crear un material desde el pedido: sin duplicar nombres, con parecidos y su stock a la vista", async () => {
  const { app, f } = await entorno();
  expect((await llamar(app, "/api/materiales/desde-pedido", "ventas", { nombre: "Foco LED", tipo: "electrico", unidad: "unidad" })).status).toBe(403);
  const r = await llamar(app, "/api/materiales/desde-pedido", "planta", { nombre: "Foco LED 9W", tipo: "electrico", unidad: "unidad" });
  expect(r.status).toBe(201);
  const nuevo = (await r.json()) as { id: string };
  expect((await llamar(app, "/api/materiales/desde-pedido", "almacen", { nombre: "  foco led 9w ", tipo: "electrico", unidad: "unidad" })).status).toBe(409);
  expect((await llamar(app, "/api/materiales/desde-pedido", "almacen", { nombre: "", tipo: "electrico", unidad: "unidad" })).status).toBe(400);
  // ya se puede pedir, y el stock no se inventó
  expect((await llamar(app, "/api/pedidos", "planta", { lineas: [{ materialId: nuevo.id, cantidad: 5 }] })).status).toBe(201);
  const par = await leer<{ id: string; nombre: string; stock: unknown[] }[]>(app, `/api/materiales/parecidos?nombre=${encodeURIComponent("foco led")}`, "planta");
  expect(par.map((m) => m.nombre)).toContain("Foco LED 9W");
  expect(par.find((m) => m.id === nuevo.id)!.stock).toHaveLength(0);
  const reg = await leer<{ nombre: string; stock: { cantidad: number }[] }[]>(app, `/api/materiales/parecidos?nombre=regat`, "planta");
  expect(reg.some((m) => m.nombre.includes("Regat"))).toBe(true);
  void f;
});

// ───── Etapa 2: cotizaciones, historial de precios y proveedores ─────

const cotizar = (app: App, lineaId: string, cuerpo: Record<string, unknown>, rol = "compras") => llamar(app, `/api/pedidos/lineas/${lineaId}/cotizaciones`, rol, cuerpo);

test("compras cotiza una línea con varios proveedores; el detalle marca la más barata con IGV y solo lo ven los roles con precios", async () => {
  const { app, idPedido, linea1 } = await pedidoConCompra();
  expect((await cotizar(app, linea1, { proveedor: { nombre: "Ferretería A" }, precioUnitario: 100, incluyeIgv: false, cantidadDisponible: 4, plazoDias: 2, referencia: "wa.me/51999" })).status).toBe(201);
  expect((await cotizar(app, linea1, { proveedor: { nombre: "ferreteria a" }, precioUnitario: 120, incluyeIgv: true })).status).toBe(201); // mismo proveedor, otra mayúscula
  expect((await cotizar(app, linea1, { proveedor: { nombre: "Tienda B" }, precioUnitario: 110, incluyeIgv: true })).status).toBe(201);
  const det = await leer<{ lineas: { cotizaciones: { proveedor: string; precioConIgv: number; masBarata: boolean; plazoDias: number | null; referencia: string | null }[]; compras: unknown[]; estado: string }[] }>(app, `/api/pedidos/${idPedido}`, "compras");
  const q = det.lineas[0]!.cotizaciones;
  expect(q).toHaveLength(3);
  expect(q.find((x) => x.masBarata)).toMatchObject({ proveedor: "Tienda B", precioConIgv: 110 }); // 100 sin IGV = 118 con IGV
  expect(q[0]).toMatchObject({ plazoDias: 2, referencia: "wa.me/51999" });
  expect(det.lineas[0]!.estado).toBe("pedida"); // cotizar no es comprar
  expect((await leer<{ nombre: string }[]>(app, "/api/proveedores")).filter((p) => p.nombre.toLowerCase().includes("ferreter"))).toHaveLength(1);
  // quien no ve precios no recibe ni la clave
  const ventas = await leer<{ lineas: Record<string, unknown>[] }>(app, `/api/pedidos/${idPedido}`, "ventas");
  expect("cotizaciones" in ventas.lineas[0]!).toBe(false);
  expect(JSON.stringify(ventas)).not.toMatch(/Ferretería|Tienda B|precio/i);
});

test("solo compras cotiza; se valida precio, cantidad entera y línea cancelada", async () => {
  const { app, idPedido, linea1 } = await pedidoConCompra();
  for (const rol of ["almacen", "planta", "ventas", "contabilidad"]) expect((await cotizar(app, linea1, { proveedor: { nombre: "X" }, precioUnitario: 1, incluyeIgv: true }, rol)).status).toBe(403);
  expect((await cotizar(app, linea1, { proveedor: { nombre: "X" }, precioUnitario: -1, incluyeIgv: true })).status).toBe(400);
  expect((await cotizar(app, linea1, { proveedor: { nombre: "" }, precioUnitario: 1, incluyeIgv: true })).status).toBe(400);
  expect((await cotizar(app, linea1, { proveedor: { nombre: "X" }, precioUnitario: 1, incluyeIgv: true, cantidadDisponible: 2.5 })).status).toBe(400); // regatón se cuenta en unidades
  expect((await cotizar(app, "no-existe", { proveedor: { nombre: "X" }, precioUnitario: 1, incluyeIgv: true })).status).toBe(404);
  await llamar(app, `/api/pedidos/${idPedido}`, "almacen", undefined, "DELETE");
  expect((await cotizar(app, linea1, { proveedor: { nombre: "X" }, precioUnitario: 1, incluyeIgv: true })).status).toBe(404);
});

test("anular una cotización la saca del detalle y del historial", async () => {
  const { app, idPedido, linea1, f } = await pedidoConCompra();
  const id = ((await (await cotizar(app, linea1, { proveedor: { nombre: "Ferretería A" }, precioUnitario: 3, incluyeIgv: true })).json()) as { id: string }).id;
  expect((await llamar(app, `/api/cotizaciones/${id}`, "almacen", undefined, "DELETE")).status).toBe(403);
  expect((await llamar(app, `/api/cotizaciones/${id}`, "compras", undefined, "DELETE")).status).toBe(200);
  expect((await llamar(app, `/api/cotizaciones/${id}`, "compras", undefined, "DELETE")).status).toBe(409);
  expect((await leer<{ lineas: { cotizaciones: unknown[] }[] }>(app, `/api/pedidos/${idPedido}`, "compras")).lineas[0]!.cotizaciones).toHaveLength(0);
  expect((await leer<{ filas: unknown[] }>(app, `/api/materiales/${f.reg}/historial-precios`, "compras")).filas).toHaveLength(0);
});

test("el historial de precios junta lo cotizado y lo comprado de un material, con IGV, más reciente primero; sin permiso no se ve", async () => {
  const { app, linea1, f } = await pedidoConCompra();
  await cotizar(app, linea1, { proveedor: { nombre: "Tienda B", enlace: "https://tiendab.pe" }, precioUnitario: 2, incluyeIgv: false, referencia: "Pedir con Rosa", fecha: "2026-12-01" });
  await comprar(app, linea1, 6);
  const h = await leer<{ material: { nombre: string; unidad: string }; filas: { tipo: string; proveedor: string; precioConIgv: number; enlace: string | null; referencia: string | null }[] }>(app, `/api/materiales/${f.reg}/historial-precios`, "gerencia");
  expect(h.material).toMatchObject({ nombre: "Regatón de PVC", unidad: "unidad" });
  expect(h.filas.map((x) => x.tipo)).toEqual(["compra", "cotizacion"]); // la compra es de hoy, la cotización de diciembre 1
  expect(h.filas[0]).toMatchObject({ proveedor: "Ferretería X", precioConIgv: 2 });
  expect(h.filas[1]).toMatchObject({ proveedor: "Tienda B", precioConIgv: 2.36, enlace: "https://tiendab.pe", referencia: "Pedir con Rosa" });
  for (const rol of ["ventas", "diseno", "coordinacion"]) expect((await app.request(`/api/materiales/${f.reg}/historial-precios`, { headers: { "x-rol": rol } })).status).toBe(403);
  expect((await app.request(`/api/materiales/no-existe/historial-precios`, { headers: { "x-rol": "compras" } })).status).toBe(404);
});

test("la compra anulada deja de contar en el historial y el resumen de proveedores", async () => {
  const { app, linea1, f } = await pedidoConCompra();
  const k = ((await (await comprar(app, linea1, 6)).json()) as { id: string }).id;
  const antes = await leer<{ nombre: string; compras: number; ultimaCompra: string | null }[]>(app, "/api/proveedores/resumen", "compras");
  expect(antes.find((p) => p.nombre === "Ferretería X")).toMatchObject({ compras: 1 });
  expect(antes.find((p) => p.nombre === "Ferretería X")!.ultimaCompra).not.toBeNull();
  await llamar(app, `/api/compras/${k}`, "compras", undefined, "DELETE");
  const despues = await leer<{ nombre: string; compras: number; ultimaCompra: string | null }[]>(app, "/api/proveedores/resumen", "compras");
  expect(despues.find((p) => p.nombre === "Ferretería X")).toMatchObject({ compras: 0, ultimaCompra: null });
  expect((await leer<{ filas: unknown[] }>(app, `/api/materiales/${f.reg}/historial-precios`, "compras")).filas).toHaveLength(0);
  expect((await app.request("/api/proveedores/resumen", { headers: { "x-rol": "ventas" } })).status).toBe(403);
});

// ───── Etapa 3: comprobantes, control de Contabilidad y pagos ─────

type CompraDet = { id: string; proveedorId: string; total: number; pagado: number; estadoPago: string; pagos: { id: string }[]; comprobantes: { id: string; estado: string; tipo: string }[] };
const comprasDe = async (app: App, idPedido: string, rol = "compras") => (await leer<{ lineas: { compras: CompraDet[] }[] }>(app, `/api/pedidos/${idPedido}`, rol)).lineas.flatMap((l) => l.compras);
/** Una compra de 10 unidades a S/ 5 con IGV incluido: total S/ 50. */
async function conCompraDe50() {
  const e = await pedidoConCompra();
  const r = await llamar(e.app, `/api/pedidos/lineas/${e.linea1}/compras`, "compras", { proveedor: { nombre: "Ferretería X" }, cantidad: 10, precioUnitario: 5, incluyeIgv: true });
  expect(r.status).toBe(201);
  const [k] = await comprasDe(e.app, e.idPedido);
  return { ...e, compra: k! };
}
const subirComprobante = (app: App, c: { id: string; proveedorId: string }, extra: Record<string, unknown> = {}, rol = "almacen") =>
  llamar(app, "/api/comprobantes", rol, { tipo: "factura", numero: "F001-123", proveedorId: c.proveedorId, monto: 50, compraIds: [c.id], ...extra });

test("almacén sube una factura que cuadra: queda pendiente; Contabilidad la controla y no se puede controlar dos veces", async () => {
  const { app, idPedido, compra: k } = await conCompraDe50();
  const r = await subirComprobante(app, k);
  expect(r.status).toBe(201);
  const { id, estado } = (await r.json()) as { id: string; estado: string };
  expect(estado).toBe("pendiente");
  expect((await comprasDe(app, idPedido))[0]!.comprobantes).toMatchObject([{ id, tipo: "factura", estado: "pendiente" }]);
  expect((await llamar(app, `/api/comprobantes/${id}/controlar`, "almacen")).status).toBe(403);
  expect((await llamar(app, `/api/comprobantes/${id}/controlar`, "compras")).status).toBe(403);
  expect((await llamar(app, `/api/comprobantes/${id}/controlar`, "contabilidad")).status).toBe(200);
  expect((await llamar(app, `/api/comprobantes/${id}/controlar`, "contabilidad")).status).toBe(409);
  const lista = await leer<{ id: string; estado: string; esperado: number; proveedor: string; pedidos: string[] }[]>(app, "/api/comprobantes", "contabilidad");
  expect(lista).toMatchObject([{ id, estado: "controlado", esperado: 50, proveedor: "Ferretería X", pedidos: [idPedido] }]);
  expect((await llamar(app, `/api/comprobantes/${id}`, "almacen", undefined, "DELETE")).status).toBe(409); // ya controlado
});

test("un comprobante cuyo monto no cuadra queda «en revisión» sin bloquear; no se repite el número y se valida el proveedor", async () => {
  const { app, compra: k } = await conCompraDe50();
  const r = await subirComprobante(app, k, { monto: 80 }, "compras");
  expect(r.status).toBe(201);
  expect(((await r.json()) as { estado: string }).estado).toBe("en_revision");
  expect((await subirComprobante(app, k, { numero: "f001-123" })).status).toBe(409); // mismo número sin distinguir mayúsculas
  expect((await subirComprobante(app, k, { numero: "B-1", tipo: "boleta" })).status).toBe(201); // otra serie
  expect((await subirComprobante(app, k, { numero: "F9", compraIds: ["no-existe"] })).status).toBe(404);
  expect((await subirComprobante(app, k, { numero: "F9", monto: 0 })).status).toBe(400);
  expect((await subirComprobante(app, { id: k.id, proveedorId: "otro" }, { numero: "F9" })).status).toBe(400);
  expect((await leer<unknown[]>(app, "/api/comprobantes?estado=en_revision", "contabilidad"))).toHaveLength(1);
  // Contabilidad puede dar por controlado uno en revisión (después de revisarlo)
  const id = ((await leer<{ id: string }[]>(app, "/api/comprobantes?estado=en_revision", "contabilidad"))[0]!).id;
  expect((await llamar(app, `/api/comprobantes/${id}/controlar`, "contabilidad")).status).toBe(200);
});

test("un comprobante puede cubrir varias compras del mismo proveedor y no las de otro", async () => {
  const { app, idPedido, linea2, compra: k } = await conCompraDe50();
  await llamar(app, `/api/pedidos/lineas/${linea2}/compras`, "compras", { proveedor: { id: k.proveedorId }, cantidad: 3, precioUnitario: 10, incluyeIgv: false });
  await llamar(app, `/api/pedidos/lineas/${linea2}/compras`, "compras", { proveedor: { nombre: "Otro" }, cantidad: 0.5, precioUnitario: 1, incluyeIgv: true }); // falla o no, no importa
  const todas = await comprasDe(app, idPedido);
  const mia = todas.find((x) => x.id !== k.id && x.proveedorId === k.proveedorId)!;
  const ajena = todas.find((x) => x.proveedorId !== k.proveedorId);
  const r = await llamar(app, "/api/comprobantes", "compras", { tipo: "factura", numero: "F2", proveedorId: k.proveedorId, monto: 50 + 35.4, compraIds: [k.id, mia.id] });
  expect(r.status).toBe(201);
  expect(((await r.json()) as { estado: string }).estado).toBe("pendiente");
  if (ajena) expect((await llamar(app, "/api/comprobantes", "compras", { tipo: "factura", numero: "F3", proveedorId: k.proveedorId, monto: 1, compraIds: [ajena.id] })).status).toBe(400);
});

test("ventas, diseño, coordinación y el visor no ven comprobantes ni pagos, ni en el detalle ni en la lista", async () => {
  const { app, idPedido, compra: k } = await conCompraDe50();
  await subirComprobante(app, k);
  await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 10, medio: "efectivo" });
  for (const rol of ["ventas", "diseno", "coordinacion", "visor"]) {
    expect((await app.request("/api/comprobantes", { headers: { "x-rol": rol } })).status).toBe(403);
    expect(JSON.stringify(await leer(app, `/api/pedidos/${idPedido}`, rol))).not.toMatch(/F001|pago|comprobante|total/i);
  }
});

test("Compras registra pagos: parcial, pagado, sin pasarse del total, y los anula sin borrarlos", async () => {
  const { app, idPedido, compra: k } = await conCompraDe50();
  expect(k).toMatchObject({ total: 50, pagado: 0, estadoPago: "sin_pagar" });
  for (const rol of ["almacen", "contabilidad", "planta", "ventas"]) expect((await llamar(app, `/api/compras/${k.id}/pagos`, rol, { monto: 10, medio: "efectivo" })).status).toBe(403);
  const p1 = await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 20, medio: "transferencia", nota: "Adelanto" });
  expect(p1.status).toBe(201);
  expect(await comprasDe(app, idPedido)).toMatchObject([{ pagado: 20, estadoPago: "parcial" }]);
  expect((await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 40, medio: "efectivo" })).status).toBe(409); // 20 + 40 > 50
  expect((await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 0, medio: "efectivo" })).status).toBe(400);
  expect((await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 5, medio: "cheque" })).status).toBe(400);
  expect((await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 30, medio: "efectivo" })).status).toBe(201);
  expect(await comprasDe(app, idPedido)).toMatchObject([{ pagado: 50, estadoPago: "pagado" }]);
  // no se puede anular la compra mientras tenga pagos
  expect((await llamar(app, `/api/compras/${k.id}`, "compras", undefined, "DELETE")).status).toBe(409);
  const idPago = ((await p1.json()) as { id: string }).id;
  expect((await llamar(app, `/api/pagos/${idPago}`, "almacen", undefined, "DELETE")).status).toBe(403);
  expect((await llamar(app, `/api/pagos/${idPago}`, "compras", undefined, "DELETE")).status).toBe(200);
  expect((await llamar(app, `/api/pagos/${idPago}`, "compras", undefined, "DELETE")).status).toBe(409);
  expect(await comprasDe(app, idPedido)).toMatchObject([{ pagado: 30, estadoPago: "parcial" }]);
});

test("dos pagos a la vez no pasan del total de la compra", async () => {
  const { app, idPedido, compra: k } = await conCompraDe50();
  const rs = await Promise.all([30, 30].map((monto) => llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto, medio: "efectivo" })));
  expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
  expect((await comprasDe(app, idPedido))[0]!.pagado).toBe(30);
});

test("anular un comprobante lo saca de la lista; una compra anulada no recibe pagos", async () => {
  const { app, idPedido, compra: k } = await conCompraDe50();
  const id = ((await (await subirComprobante(app, k)).json()) as { id: string }).id;
  expect((await llamar(app, `/api/comprobantes/${id}`, "ventas", undefined, "DELETE")).status).toBe(403);
  expect((await llamar(app, `/api/comprobantes/${id}`, "almacen", undefined, "DELETE")).status).toBe(200);
  expect(await leer<unknown[]>(app, "/api/comprobantes", "contabilidad")).toHaveLength(0);
  expect((await comprasDe(app, idPedido))[0]!.comprobantes).toHaveLength(0);
  expect((await subirComprobante(app, k)).status).toBe(201); // el número queda libre
  await llamar(app, `/api/compras/${k.id}`, "compras", undefined, "DELETE");
  expect((await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 5, medio: "efectivo" })).status).toBe(400);
});

// ───── Etapa 4: vista general del administrador ─────

type Resumen = {
  pedidosPorEstado: Record<string, number>;
  pagos: { pendienteTotal: number; comprasPorPagar: number; lista: { pendiente: number; sinComprobante: boolean; destino: string }[] };
  comprobantes: { porControlar: number; enRevision: number; controlados: number; comprasSinComprobante: number };
  porProyecto: { nombre: string; compras: number; comprado: number; pagado: number }[];
  totales: { comprado: number; pagado: number };
};

test("el resumen cuenta pedidos por estado, pagos pendientes, comprobantes y compras por destino", async () => {
  const { app, f, compra: k } = await conCompraDe50(); // pedido de stock con una compra de S/ 50
  await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: f.reg, cantidad: 1 }] }); // otro pedido, sin comprar
  const cancelado = ((await (await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId: f.reg, cantidad: 1 }] })).json()) as { id: string }).id;
  await llamar(app, `/api/pedidos/${cancelado}`, "almacen", undefined, "DELETE");
  await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 20, medio: "efectivo" });
  await subirComprobante(app, k, { monto: 80 }); // no cuadra → en revisión
  const r = await leer<Resumen>(app, "/api/resumen-compras", "gerencia");
  expect(r.pedidosPorEstado).toMatchObject({ pedido: 1, en_compra: 1, anulado: 1, recibido: 0 });
  expect(r.pagos).toMatchObject({ pendienteTotal: 30, comprasPorPagar: 1 });
  expect(r.pagos.lista[0]).toMatchObject({ pendiente: 30, sinComprobante: false, destino: "Stock" });
  expect(r.comprobantes).toEqual({ porControlar: 0, enRevision: 1, controlados: 0, comprasSinComprobante: 0 });
  expect(r.porProyecto).toMatchObject([{ nombre: "Stock", compras: 1, comprado: 50, pagado: 20 }]);
  expect(r.totales).toEqual({ comprado: 50, pagado: 20 });
  // pagar todo saca la compra de «por pagar»
  await llamar(app, `/api/compras/${k.id}/pagos`, "compras", { monto: 30, medio: "efectivo" });
  expect((await leer<Resumen>(app, "/api/resumen-compras", "admin")).pagos).toMatchObject({ pendienteTotal: 0, comprasPorPagar: 0 });
});

test("solo el administrador y gerencia ven el resumen", async () => {
  const { app } = await conCompraDe50();
  for (const rol of ["compras", "contabilidad", "almacen", "planta", "ventas", "diseno", "coordinacion", "visor"]) expect((await app.request("/api/resumen-compras", { headers: { "x-rol": rol } })).status).toBe(403);
  expect((await app.request("/api/resumen-compras", { headers: { "x-rol": "admin" } })).status).toBe(200);
});

// ───── Compras maneja el stock: carga masiva con vista previa e historial de precios por material ─────

const cargar = (app: App, texto: string, rol: string, aplicar = false) =>
  app.request(`/api/stock/carga${aplicar ? "?aplicar=1" : ""}`, { method: "POST", headers: { "x-rol": rol, "content-type": "text/csv" }, body: texto });
type Carga = { aplicado: boolean; errorGeneral: string | null; resumen: Record<string, number>; filas: { accion: string; antes?: number | null }[] };
const stockDeMaterial = async (app: App, materialId: string) => (await leer<{ id: string; ubicacion: string | null; stock: { color: string | null; cantidad: number }[] }[]>(app, "/api/materiales", "compras")).find((m) => m.id === materialId)!;

test("la vista previa no escribe nada; al aplicar se reemplaza el stock de lo que viene y no se toca lo demás", async () => {
  const { app, f } = await entorno();
  await app.request(`/api/materiales/${f.mel}/stock`, json("almacen", { color: "Haya", cantidad: 10 }, "PUT"));
  await app.request(`/api/materiales/${f.reg}/stock`, json("almacen", { color: null, cantidad: 7 }, "PUT"));
  const csv = "material,color,cantidad,ubicacion\nNombre inventado,Haya,99,Estante 9\nRegatón de PVC,,12,\nNo existe,,1,";
  const previa = (await (await cargar(app, csv, "compras")).json()) as Carga;
  expect(previa.aplicado).toBe(false);
  expect(previa.resumen).toMatchObject({ no_encontrado: 2, actualiza: 1 });
  expect((await stockDeMaterial(app, f.reg)).stock).toEqual([expect.objectContaining({ cantidad: 7 })]); // nada cambió
  const { filas } = (await (await cargar(app, "material,color,cantidad\nRegatón de PVC,,12", "compras", true)).json()) as Carga;
  expect(filas[0]).toMatchObject({ accion: "actualiza", antes: 7 });
  expect((await stockDeMaterial(app, f.reg)).stock[0]).toMatchObject({ cantidad: 12 });
  expect((await stockDeMaterial(app, f.mel)).stock[0]).toMatchObject({ color: "Haya", cantidad: 10 }); // no venía en el archivo
});

test("al aplicar se crean colores nuevos, se actualiza la ubicación y se saltan las filas con error", async () => {
  const { app, f } = await entorno();
  const nombreMel = (await leer<{ id: string; nombre: string }[]>(app, "/api/materiales", "compras")).find((m) => m.id === f.mel)!.nombre;
  const r = (await (await cargar(app, `material,color,cantidad,ubicacion\n${nombreMel},Gris,5,Estante 9\n${nombreMel},Rojo,abc,`, "compras", true)).json()) as Carga;
  expect(r).toMatchObject({ aplicado: true, resumen: { crea: 1, error: 1 } });
  const m = await stockDeMaterial(app, f.mel);
  expect(m.stock).toEqual([expect.objectContaining({ color: "Gris", cantidad: 5 })]);
  expect(m.ubicacion).toBe("Estante 9");
});

test("solo almacén y compras cargan stock; archivo vacío o sin columnas se rechaza", async () => {
  const { app } = await entorno();
  for (const rol of ["ventas", "contabilidad", "planta", "diseno", "visor"]) expect((await cargar(app, "material,cantidad\nX,1", rol)).status).toBe(403);
  expect((await cargar(app, "material,cantidad\nX,1", "almacen")).status).toBe(200);
  expect((await cargar(app, "   ", "compras")).status).toBe(400);
  const sinColumnas = (await (await cargar(app, "nombre,precio\nX,1", "compras", true)).json()) as Carga;
  expect(sinColumnas).toMatchObject({ aplicado: false, errorGeneral: expect.stringContaining("material") });
});

test("el índice de historial de precios resume último y más bajo precio por material, solo para roles con precios", async () => {
  const { app, linea1, f } = await pedidoConCompra();
  await cotizar(app, linea1, { proveedor: { nombre: "Ferretería A" }, precioUnitario: 100, incluyeIgv: false }); // 118 con IGV
  await cotizar(app, linea1, { proveedor: { nombre: "Tienda B" }, precioUnitario: 110, incluyeIgv: true });
  const lista = await leer<{ materialId: string; unidad: string; ultimo: { precio: number; proveedor: string }; masBajo: { precio: number; proveedor: string }; proveedores: number; registros: number }[]>(app, "/api/materiales-precios", "compras");
  expect(lista).toHaveLength(1);
  expect(lista[0]).toMatchObject({ materialId: f.reg, proveedores: 2, registros: 2, masBajo: { precio: 110, proveedor: "Tienda B" }, ultimo: { precio: 110, proveedor: "Tienda B" } });
  expect((await app.request("/api/materiales-precios", { headers: { "x-rol": "ventas" } })).status).toBe(403);
});
