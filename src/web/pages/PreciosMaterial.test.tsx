import { test, expect } from "bun:test";
import { compra, cotizacion, lineaPedido, pedido, proveedor } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conHistorial(rol: Parameters<typeof entornoWeb>[0]) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  const [p] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
  const [l] = await deps.db.insert(lineaPedido).values({ pedidoId: p!.id, materialId: f.reg, cantidad: 20 }).returning();
  const [a] = await deps.db.insert(proveedor).values({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur" }).returning();
  const [b] = await deps.db.insert(proveedor).values({ nombre: "Ferretería Lima", nombreNormalizado: "ferreteria lima" }).returning();
  await deps.db.insert(compra).values({ lineaId: l!.id, proveedorId: a!.id, cantidad: 20, precioUnitario: 4, incluyeIgv: true, registradoPor: "usuario-compras" });
  await deps.db.insert(cotizacion).values({ lineaId: l!.id, proveedorId: b!.id, precioUnitario: 3, incluyeIgv: true, registradoPor: "usuario-compras" });
  return { f };
}

test("compras ve el historial de precios del material con compras, cotizaciones y el precio más bajo", async () => {
  const { f } = await conHistorial("compras");
  montar(`/materiales/${f.reg}/precios`);
  await screen.findByRole("heading", { name: /Historial de precios/ });
  await screen.findByText(/Maderera Sur/);
  expect(screen.getByText(/Ferretería Lima/)).toBeTruthy();
  expect(screen.getByText("Compra")).toBeTruthy();
  expect(screen.getByText("Cotización")).toBeTruthy();
  expect(screen.getAllByText("Más bajo")).toHaveLength(1);
});

test("ventas no puede ver el historial de precios y no se piden los datos", async () => {
  const { f } = await conHistorial("ventas");
  montar(`/materiales/${f.reg}/precios`);
  await screen.findByText("Tu rol no puede ver los precios");
  expect(document.body.textContent).not.toMatch(/Maderera/);
});
