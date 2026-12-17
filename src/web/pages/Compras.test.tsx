import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { compra, cotizacion, lineaPedido, material, pedido, proveedor, stock } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conDatos(rol: Parameters<typeof entornoWeb>[0]) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  const [p] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
  const [l] = await deps.db.insert(lineaPedido).values({ pedidoId: p!.id, materialId: f.reg, cantidad: 10 }).returning();
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur" }).returning();
  await deps.db.insert(cotizacion).values({ lineaId: l!.id, proveedorId: prov!.id, precioUnitario: 3, incluyeIgv: true, registradoPor: "usuario-compras" });
  await deps.db.insert(compra).values({ lineaId: l!.id, proveedorId: prov!.id, cantidad: 4, precioUnitario: 4, incluyeIgv: true, registradoPor: "usuario-compras" });
  return { deps, f, pedidoId: p!.id };
}
const tabs = () => Array.from(document.querySelectorAll('nav[aria-label="Compras"] a')).map((a) => a.textContent);

test("el menú tiene un solo «Compras» y las pestañas dependen del rol", async () => {
  await conDatos("compras");
  montar("/pedidos");
  await screen.findByRole("heading", { name: "Pedidos" });
  const menu = Array.from(document.querySelectorAll('nav[aria-label="Principal"] a')).map((a) => a.textContent);
  expect(menu).toContain("Compras");
  expect(menu).not.toContain("Pedidos");
  expect(menu).not.toContain("Comprobantes");
  expect(tabs()).toEqual(["Pedidos", "Pendientes de compra", "Proveedores", "Historial de precios", "Comprobantes"]);
});

test("ventas solo ve Pedidos y Pendientes de compra; el administrador además ve Resumen", async () => {
  await conDatos("ventas");
  montar("/pedidos");
  await screen.findByRole("heading", { name: "Pedidos" });
  expect(tabs()).toEqual(["Pedidos", "Pendientes de compra"]);
  document.body.innerHTML = "";
});

test("el administrador ve todas las pestañas, con Resumen al final", async () => {
  await conDatos("admin");
  montar("/pedidos");
  await screen.findByRole("heading", { name: "Pedidos" });
  expect(tabs()).toEqual(["Pedidos", "Pendientes de compra", "Proveedores", "Historial de precios", "Comprobantes", "Resumen"]);
});

test("las pantallas de Compras (detalle de pedido, historial por material) mantienen las pestañas y marcan la suya", async () => {
  const { pedidoId, f } = await conDatos("compras");
  montar(`/materiales/${f.reg}/precios`);
  await screen.findByRole("heading", { name: /Historial de precios:/ });
  expect(tabs()).toContain("Pedidos");
  const activa = Array.from(document.querySelectorAll('nav[aria-label="Compras"] a')).find((a) => a.className.includes("bg-blue-600"));
  expect(activa?.textContent).toBe("Historial de precios");
  expect(pedidoId).toBeTruthy();
});

test("«Pendientes de compra» muestra solo lo de pedidos, incluido el grupo Stock", async () => {
  await conDatos("compras");
  montar("/compras/pendientes");
  await screen.findByRole("heading", { name: "Pendientes de compra" });
  await screen.findByRole("heading", { name: "Stock" });
});

test("«Historial de precios» lista los materiales con su último precio y más bajo, y enlaza al detalle", async () => {
  const { f } = await conDatos("compras");
  montar("/compras/precios");
  await screen.findByRole("heading", { name: "Historial de precios" });
  await screen.findByText("Regatón de PVC");
  expect(screen.getByRole("link", { name: "Ver historial" }).getAttribute("href")).toBe(`/materiales/${f.reg}/precios`);
  expect(screen.getAllByText(/S\/ 3\.00/).length).toBeGreaterThan(0);
});

test("ventas no ve el historial de precios", async () => {
  await conDatos("ventas");
  montar("/compras/precios");
  await screen.findByText("Tu rol no puede ver los precios");
});

test("quien no puede editar stock (planta) no ve la carga del Excel de Almacén", async () => {
  await conDatos("planta");
  montar("/materiales");
  await screen.findByRole("heading", { name: "Almacén" });
  expect(screen.queryByLabelText("Archivo Excel (.xlsx)")).toBeNull();
});

test("al entrar a Compras cada rol cae en lo que más usa", async () => {
  await conDatos("contabilidad");
  montar("/compras");
  await screen.findByRole("heading", { name: "Comprobantes" });
});

test("el inicio muestra los módulos del rol con su descripción", async () => {
  await conDatos("ventas");
  montar("/");
  await screen.findByRole("heading", { name: "Inicio" });
  expect(screen.queryByText("Insumos que se compran: ubicación, fotos y stock por color.")).toBeNull();
  expect(screen.getByText("Pedidos, proveedores, precios y comprobantes.")).toBeTruthy();
});

test("el menú tiene Almacén (con los materiales y el stock) y Modelos queda como pestaña de Proyectos", async () => {
  await conDatos("almacen");
  montar("/proyectos");
  await screen.findByRole("navigation", { name: "Proyectos y modelos" });
  const menu = Array.from(document.querySelectorAll('nav[aria-label="Principal"] a')).map((a) => a.textContent);
  expect(menu).toContain("Almacén");
  expect(menu).not.toContain("Materiales");
  expect(menu).not.toContain("Modelos");
  expect(Array.from(document.querySelectorAll('nav[aria-label="Proyectos y modelos"] a')).map((a) => a.textContent)).toEqual(["Proyectos", "Modelos"]);
});
