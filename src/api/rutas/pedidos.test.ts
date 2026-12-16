import { test, expect } from "bun:test";
import { eq } from "drizzle-orm";
import { depsDePrueba } from "../prueba";
import { material, proveedor, pedido, lineaPedido, compra, recepcion } from "../../db/schema";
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
