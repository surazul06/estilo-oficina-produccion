import { test, expect } from "bun:test";
import { compra, lineaPedido, pago, pedido, proveedor } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conDatos(rol: Parameters<typeof entornoWeb>[0]) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  const [p] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-planta", rolSolicitante: "planta", proyectoId: f.proyectoId }).returning();
  const [l] = await deps.db.insert(lineaPedido).values({ pedidoId: p!.id, materialId: f.reg, cantidad: 10 }).returning();
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur" }).returning();
  const [k] = await deps.db.insert(compra).values({ lineaId: l!.id, proveedorId: prov!.id, cantidad: 10, precioUnitario: 5, incluyeIgv: true, registradoPor: "usuario-compras" }).returning();
  await deps.db.insert(pago).values({ compraId: k!.id, monto: 20, medio: "efectivo", registradoPor: "usuario-compras" });
}

test("el administrador ve totales, pedidos por estado, compras por proyecto y pagos pendientes", async () => {
  await conDatos("admin");
  montar("/resumen");
  await screen.findByRole("heading", { name: "Vista general de Compras" });
  await screen.findByText("En compra: 1");
  expect(screen.getAllByText("S/ 50.00").length).toBeGreaterThanOrEqual(2); // comprado total y fila del proyecto
  expect(screen.getByText("S/ 30.00", { selector: "p" })).toBeTruthy(); // por pagar
  expect(screen.getByRole("link", { name: "Equipamiento CETPRO" })).toBeTruthy();
  expect(screen.getByText("Sin comprobante")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Ver pedido" })).toBeTruthy();
});

test("compras no ve la vista general ni su enlace en el menú", async () => {
  await conDatos("compras");
  montar("/resumen");
  await screen.findByText("Esta vista es para el administrador");
  expect(screen.queryByRole("link", { name: /Resumen/ })).toBeNull();
});

test("el administrador ve «Resumen» en el menú", async () => {
  await conDatos("admin");
  montar("/pedidos");
  expect(await screen.findByRole("link", { name: /Resumen/ })).toBeTruthy();
});
