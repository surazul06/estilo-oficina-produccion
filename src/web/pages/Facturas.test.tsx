import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { compra, comprobante, comprobanteCompra, lineaPedido, pedido, proveedor } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conComprobante(rol: Parameters<typeof entornoWeb>[0], monto = 50) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  const [p] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
  const [l] = await deps.db.insert(lineaPedido).values({ pedidoId: p!.id, materialId: f.reg, cantidad: 10 }).returning();
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur" }).returning();
  const [k] = await deps.db.insert(compra).values({ lineaId: l!.id, proveedorId: prov!.id, cantidad: 10, precioUnitario: 5, incluyeIgv: true, registradoPor: "usuario-compras" }).returning();
  const [c] = await deps.db.insert(comprobante).values({ tipo: "factura", numero: "F001-9", numeroNormalizado: "f001-9", proveedorId: prov!.id, monto, estado: monto === 50 ? "pendiente" : "en_revision", subidoPor: "usuario-almacen" }).returning();
  await deps.db.insert(comprobanteCompra).values({ comprobanteId: c!.id, compraId: k!.id });
  return { deps, id: c!.id, pedidoId: p!.id };
}

test("contabilidad ve las facturas por controlar y las marca como controladas", async () => {
  const { deps, id } = await conComprobante("contabilidad");
  montar("/facturas");
  await screen.findByText(/Factura F001-9/);
  expect(screen.getByText("Maderera Sur")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Marcar F001-9 como controlado" }));
  await waitFor(async () => expect((await deps.db.select().from(comprobante).where(eq(comprobante.id, id)))[0]!.estado).toBe("controlado"));
  await screen.findByText("No hay comprobantes en este estado");
  fireEvent.click(screen.getByRole("tab", { name: "Controladas" }));
  await screen.findByText(/Factura F001-9/);
  expect(screen.queryByRole("button", { name: /Marcar/ })).toBeNull();
});

test("una factura que no cuadra sale en «En revisión» con lo que suma lo comprado", async () => {
  await conComprobante("contabilidad", 80);
  montar("/facturas");
  await screen.findByText("No hay comprobantes en este estado");
  fireEvent.click(screen.getByRole("tab", { name: "En revisión" }));
  await screen.findByText(/Factura F001-9/);
  expect(screen.getByText(/Lo comprado suma S\/ 50\.00/)).toBeTruthy();
});

test("compras ve las facturas pero no puede controlarlas; ventas no entra", async () => {
  await conComprobante("compras");
  montar("/facturas");
  await screen.findByText(/Factura F001-9/);
  expect(screen.queryByRole("button", { name: /Marcar/ })).toBeNull();
});

test("ventas no ve Facturas", async () => {
  await conComprobante("ventas");
  montar("/facturas");
  await screen.findByText("Tu rol no puede ver los comprobantes");
  expect(document.body.textContent).not.toMatch(/F001/);
});
