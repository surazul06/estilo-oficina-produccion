import { test, expect } from "bun:test";
import { eq } from "drizzle-orm";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { material, proveedor, pedido, lineaPedido, compra, recepcion } from "../../db/schema";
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
  await deps.db.insert(recepcion).values({ compraId: c1!.id, cantidad: 4, registradoPor: "usuario-almacen" });
  await deps.db.insert(recepcion).values({ compraId: c1!.id, cantidad: 2, registradoPor: "usuario-almacen", anuladaEn: new Date(), anuladaPor: "usuario-almacen" });

  type Det = { estado: string; lineas: { estado: string; comprado: number; recibido: number; compras?: { proveedor: string; precioUnitario: number; incluyeIgv: boolean; cantidad: number; recibido: number }[] }[] };
  for (const rol of ["compras", "contabilidad", "gerencia", "almacen", "planta", "admin"]) {
    const d = await leer<Det>(app, `/api/pedidos/${id}`, rol);
    expect(d.estado).toBe("recibido_parcial");
    expect(d.lineas[0]).toMatchObject({ estado: "recibida_parcial", comprado: 6, recibido: 4 });
    expect(d.lineas[0]!.compras).toHaveLength(1);
    expect(d.lineas[0]!.compras![0]).toMatchObject({ proveedor: "Ferretería Ñandú", precioUnitario: 7.5, incluyeIgv: true, cantidad: 6, recibido: 4 });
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
      for (const prohibido of ["precioUnitario", "Proveedor Secreto", "proveedor", "123.45", "incluyeIgv", "\"compras\""]) expect(texto).not.toContain(prohibido);
    }
    const det = (await (await app.request(`/api/pedidos/${id}`, rol ? { headers: { "x-rol": rol } } : undefined)).json()) as { lineas: Record<string, unknown>[] };
    expect("compras" in det.lineas[0]!).toBe(false);
    expect(det.lineas[0]).toMatchObject({ comprado: 10, recibido: 3 });
  }
  expect((await app.request(`/api/pedidos/no-existe`)).status).toBe(404);
});
