import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { itemProyecto, lineaPedido, pedido } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();

async function pantalla(rol: Rol) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps); // 1 ítem aprobado (10 u.) y 1 por revisar (5 u.)
  montar("/pendientes");
  return { deps, ...f };
}

test("Diseño ve los ítems por revisar y el enlace lleva al proyecto", async () => {
  const { proyectoId } = await pantalla("diseno");
  await screen.findByRole("heading", { name: "Pendientes" });
  const enlace = (await screen.findByRole("link", { name: /1 ítem por revisar/ })) as HTMLAnchorElement;
  expect(enlace.getAttribute("href")).toBe(`/proyectos/${proyectoId}`);
  expect(screen.getByText("Equipamiento CETPRO")).toBeTruthy();
});

test("Planta ve lo aprobado sin empezar y el enlace lleva al trabajo por área", async () => {
  const { proyectoId } = await pantalla("planta");
  const enlace = (await screen.findByRole("link", { name: /1 ítem aprobado sin empezar/ })) as HTMLAnchorElement;
  expect(enlace.getAttribute("href")).toBe(`/proyectos/${proyectoId}/trabajo`);
  expect(screen.queryByText(/por revisar/)).toBeNull();
});

test("Almacén ve los materiales con stock por confirmar y va al requerimiento", async () => {
  const { proyectoId } = await pantalla("almacen");
  const enlace = (await screen.findAllByRole("link", { name: /Confirmar el stock de/ }))[0] as HTMLAnchorElement;
  expect(enlace.getAttribute("href")).toBe(`/proyectos/${proyectoId}/requerimiento`);
});

test("sin nada pendiente lo dice", async () => {
  await pantalla("ventas");
  await screen.findByText(/No tienes nada pendiente/);
});

test("el menú muestra cuántos pendientes hay y se actualiza al cambiar el ítem", async () => {
  const { deps, porRevisar } = await pantalla("diseno");
  const menu = await screen.findByRole("link", { name: /Pendientes/ });
  await waitFor(() => expect(menu.textContent).toContain("1"));
  await deps.db.update(itemProyecto).set({ estado: "aprobado_tecnico" }).where(eq(itemProyecto.id, porRevisar));
  fireEvent.click(screen.getByRole("link", { name: /Proyectos/ }));
  fireEvent.click(await screen.findByRole("link", { name: /Pendientes/ }));
  await screen.findByText(/No tienes nada pendiente/);
});

/** Un pedido de reposición (sin proyecto) y uno de un ítem del proyecto, ambos recién hechos por Almacén y Planta. */
async function conPedidos(rol: Rol) {
  const { deps, ...f } = await pantalla(rol);
  const [repo] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
  const [deItem] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-planta", rolSolicitante: "planta", proyectoId: f.proyectoId, itemId: f.aprobado }).returning();
  await deps.db.insert(lineaPedido).values([{ pedidoId: repo!.id, materialId: f.reg, cantidad: 20 }, { pedidoId: deItem!.id, materialId: f.tubo, cantidad: 3 }]);
  return { repo: repo!.id, deItem: deItem!.id, ...f };
}

test("Compras ve el pedido de reposición bajo «Stock» y el de proyecto bajo su proyecto", async () => {
  const { repo, deItem, proyectoId } = await conPedidos("compras");
  const enlaces = (await screen.findAllByRole("link", { name: /1 línea por comprar/ })) as HTMLAnchorElement[];
  // Los dos pedidos pueden crearse en el mismo segundo (creadoEn no distingue menos): el orden entre ellos no está definido.
  expect(enlaces.map((a) => a.getAttribute("href")).sort()).toEqual([`/pedidos/${repo}`, `/pedidos/${deItem}`].sort());
  const todos = [enlaces.find((a) => a.getAttribute("href") === `/pedidos/${repo}`)!, enlaces.find((a) => a.getAttribute("href") === `/pedidos/${deItem}`)!];
  const stock = screen.getByRole("heading", { name: "Stock" });
  expect(stock.querySelector("a")).toBeNull(); // «Stock» no es un proyecto: no hay a dónde ir
  expect(stock.closest("div")!.contains(todos[0]!)).toBe(true);
  expect(stock.closest("div")!.contains(todos[1]!)).toBe(false);
  const proyecto = screen.getByRole("heading", { name: "Equipamiento CETPRO" });
  expect(proyecto.closest("div")!.contains(todos[1]!)).toBe(true);
  expect((proyecto.querySelector("a") as HTMLAnchorElement).getAttribute("href")).toBe(`/proyectos/${proyectoId}`);
});

test("Ventas no ve nada de Compras", async () => {
  await conPedidos("ventas");
  await screen.findByText(/No tienes nada pendiente/);
  expect(screen.queryByRole("heading", { name: "Stock" })).toBeNull();
  expect(screen.queryByText(/por comprar/)).toBeNull();
});

test("Planta ve su pedido sin atender, bajo su proyecto", async () => {
  const { deItem } = await conPedidos("planta");
  const enlace = (await screen.findByRole("link", { name: /Tu pedido espera ser atendido/ })) as HTMLAnchorElement;
  expect(enlace.getAttribute("href")).toBe(`/pedidos/${deItem}`);
  expect(screen.queryByRole("heading", { name: "Stock" })).toBeNull();
});
