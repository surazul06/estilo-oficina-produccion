import { test, expect, beforeEach } from "bun:test";
import { crearDbMemoria, type Db } from "./cliente";
import * as s from "./schema";

// Las consultas de Drizzle son "thenables", no Promesas: se envuelven para usar .rejects.
const falla = (consulta: PromiseLike<unknown>) => expect(Promise.resolve(consulta)).rejects.toThrow();

let db: Db;
beforeEach(async () => { db = await crearDbMemoria(); });

async function modeloConVersion() {
  const [m] = await db.insert(s.modelo).values({ codigo: "M-A1", nombre: "Mesa 2.00x1.00", categoria: "mesa" }).returning();
  const [v] = await db.insert(s.versionModelo).values({ modeloId: m!.id, numero: 1 }).returning();
  return { m: m!, v: v! };
}
async function usuarioYProyecto() {
  const [u] = await db.insert(s.usuario).values({ nombre: "Adolfo", correo: "a@x.pe", rol: "planta" }).returning();
  const [p] = await db.insert(s.proyecto).values({ nombre: "CETPRO Guadalupe", cliente: "Consorcio A8", normaAplicable: "expediente" }).returning();
  const [mat] = await db.insert(s.material).values({ nombre: "Melamina 18 mm", tipo: "tablero", unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  return { u: u!, p: p!, mat: mat! };
}

test("inserta y lee un modelo con versión y pieza", async () => {
  const { m, v } = await modeloConVersion();
  await db.insert(s.pieza).values({ versionModeloId: v.id, nombre: "Tablero", area: "melamina", consumoPorUnidad: 2, largoMm: 2000, anchoMm: 1000 });
  const filas = await db.select().from(s.pieza);
  expect(m.nombre).toBe("Mesa 2.00x1.00");
  expect(filas.length).toBe(1);
  expect(filas[0]!.respetarVeta).toBe(false);
});

test("rechaza una pieza con versionModeloId inexistente", async () => {
  await falla(db.insert(s.pieza).values({ versionModeloId: "no-existe", nombre: "X", area: "metal", consumoPorUnidad: 1 }));
});

test("rechaza dos versiones con el mismo número del mismo modelo", async () => {
  const { m } = await modeloConVersion();
  await falla(db.insert(s.versionModelo).values({ modeloId: m.id, numero: 1 }));
});

test("rechaza dos optimizados del mismo proyecto, material y color", async () => {
  const { u, p, mat } = await usuarioYProyecto();
  const fila = { proyectoId: p.id, materialId: mat.id, color: "Haya", cantidad: 9, registradoPor: u.id };
  await db.insert(s.optimizado).values(fila);
  await falla(db.insert(s.optimizado).values(fila));
});

test("rechaza dos stocks del mismo material sin color (null)", async () => {
  const { mat } = await usuarioYProyecto();
  await db.insert(s.stock).values({ materialId: mat.id, color: null, cantidad: 5 });
  await falla(db.insert(s.stock).values({ materialId: mat.id, color: null, cantidad: 7 }));
});

test("permite stock del mismo material en colores distintos", async () => {
  const { mat } = await usuarioYProyecto();
  await db.insert(s.stock).values({ materialId: mat.id, color: "Negro", cantidad: 5 });
  await db.insert(s.stock).values({ materialId: mat.id, color: "Griss", cantidad: 10 });
  expect((await db.select().from(s.stock)).length).toBe(2);
});

test("un ítem nuevo nace por_revisar en la revisión 1", async () => {
  const { p } = await usuarioYProyecto();
  const [it] = await db.insert(s.itemProyecto).values({ proyectoId: p.id, descripcion: "Mesa", cantidad: 5 }).returning();
  expect(it!.estado).toBe("por_revisar");
  expect(it!.revision).toBe(1);
});

test("rechaza un ítem con cantidad 0", async () => {
  const { p } = await usuarioYProyecto();
  await falla(db.insert(s.itemProyecto).values({ proyectoId: p.id, descripcion: "Mesa", cantidad: 0 }));
});

test("rechaza un material con factor de conversión 0", async () => {
  await falla(db.insert(s.material).values({ nombre: "Malo", tipo: "tubo", unidadCompra: "barra", unidadConsumo: "m", factorConversion: 0 }));
});

test("las búsquedas por obra, ítem, modelo, pedido y compra usan un índice (no recorren la tabla entera)", async () => {
  const cliente = (db as unknown as { $client: { execute: (q: string) => Promise<{ rows: Record<string, unknown>[] }> } }).$client;
  for (const [tabla, columna] of [
    ["item_proyecto", "proyecto_id"], ["pieza", "version_modelo_id"], ["accesorio_modelo", "version_modelo_id"], ["cambio_estado_item", "item_id"], ["revision", "item_id"], ["despacho", "item_id"],
    ["pedido", "proyecto_id"], ["linea_pedido", "pedido_id"], ["linea_pedido", "material_id"], ["compra", "linea_id"], ["compra", "proveedor_id"], ["cotizacion", "linea_id"],
    ["recepcion", "compra_id"], ["pago", "compra_id"], ["comprobante_compra", "compra_id"],
  ]) {
    const plan = (await cliente.execute(`explain query plan select * from ${tabla} where ${columna} = 'x'`)).rows.map((f) => String(f.detail)).join(" ");
    expect(`${tabla}.${columna}: ${plan}`).toContain("USING INDEX");
  }
});
