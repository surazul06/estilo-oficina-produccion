import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { lineaPedido, pedido } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conPedidos(rol: Parameters<typeof entornoWeb>[0]) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  const [rep] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
  await deps.db.insert(lineaPedido).values({ pedidoId: rep!.id, materialId: f.reg, cantidad: 20 });
  const [pro] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-planta", rolSolicitante: "planta", proyectoId: f.proyectoId }).returning();
  await deps.db.insert(lineaPedido).values({ pedidoId: pro!.id, materialId: f.mel, cantidad: 4 });
  return { deps, rep: rep!.id, pro: pro!.id };
}

test("el pedido de reposición sale bajo «Stock» y el de proyecto bajo el nombre del proyecto, con enlace al detalle", async () => {
  const { rep } = await conPedidos("almacen");
  montar("/pedidos");
  await screen.findByRole("heading", { name: "Stock" });
  expect(screen.getByRole("heading", { name: "Equipamiento CETPRO" })).toBeTruthy();
  expect(screen.getAllByText("Pedido").length).toBeGreaterThanOrEqual(2);
  const enlaces = screen.getAllByRole("link", { name: /Ver pedido/ });
  expect(enlaces.map((e: HTMLElement) => e.getAttribute("href"))).toContain(`/pedidos/${rep}`);
});

test("quien no puede crear pedidos (ventas) no ve «Nuevo pedido»; almacén sí", async () => {
  await conPedidos("ventas");
  montar("/pedidos");
  await screen.findByRole("heading", { name: "Stock" });
  expect(screen.queryByRole("link", { name: "Nuevo pedido" })).toBeNull();
});

test("almacén ve «Nuevo pedido» con su enlace", async () => {
  await conPedidos("almacen");
  montar("/pedidos");
  const enlace = await screen.findByRole("link", { name: "Nuevo pedido" });
  expect(enlace.getAttribute("href")).toBe("/pedidos/nuevo");
});

test("el filtro por estado pide solo los pedidos de ese estado", async () => {
  await conPedidos("almacen");
  montar("/pedidos");
  await screen.findByRole("heading", { name: "Stock" });
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "recibido" } });
  await screen.findByText("No hay pedidos con ese estado");
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Stock" })).toBeNull());
});
