import { test, expect } from "bun:test";
import { compra, lineaPedido, pedido, proveedor } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conProveedor(rol: Parameters<typeof entornoWeb>[0]) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  const [p] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
  const [l] = await deps.db.insert(lineaPedido).values({ pedidoId: p!.id, materialId: f.reg, cantidad: 20 }).returning();
  const [a] = await deps.db.insert(proveedor).values({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur", telefono: "999111222" }).returning();
  await deps.db.insert(proveedor).values({ nombre: "Sin compras SAC", nombreNormalizado: "sin compras sac" });
  await deps.db.insert(compra).values({ lineaId: l!.id, proveedorId: a!.id, cantidad: 20, precioUnitario: 4, incluyeIgv: true, registradoPor: "usuario-compras" });
}

test("compras ve los proveedores con cuántas compras tienen", async () => {
  await conProveedor("compras");
  montar("/proveedores");
  await screen.findByRole("heading", { name: "Proveedores" });
  await screen.findByText("Maderera Sur");
  expect(screen.getByText("Sin compras SAC")).toBeTruthy();
  expect(screen.getByText(/999111222/)).toBeTruthy();
});

test("ventas no ve proveedores", async () => {
  await conProveedor("ventas");
  montar("/proveedores");
  await screen.findByText("Tu rol no puede ver los proveedores");
  expect(document.body.textContent).not.toMatch(/Maderera/);
});

test("Pedidos ofrece el enlace «Proveedores» solo a quien ve precios", async () => {
  await conProveedor("compras");
  montar("/pedidos");
  const enlace = await screen.findByRole("link", { name: "Proveedores" });
  expect(enlace.getAttribute("href")).toBe("/proveedores");
});
