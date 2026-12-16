import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { lineaPedido, material, pedido } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

test("arma un pedido de reposición buscando el material y lo envía con el cuerpo correcto", async () => {
  const { deps } = await entornoWeb("almacen");
  const f = await proyectoConItems(deps);
  montar("/pedidos/nuevo");
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "regat" } });
  fireEvent.click(await screen.findByRole("button", { name: /Agregar Regatón de PVC/ }));
  fireEvent.input(screen.getByLabelText("Cantidad de Regatón de PVC"), { target: { value: "20" } });
  fireEvent.input(screen.getByLabelText("Color de Regatón de PVC"), { target: { value: "Negro" } });
  fireEvent.input(screen.getByLabelText("Nota del pedido"), { target: { value: "Reponer" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
  await waitFor(async () => expect(await deps.db.select().from(pedido)).toHaveLength(1));
  const [p] = await deps.db.select().from(pedido);
  expect(p).toMatchObject({ proyectoId: null, itemId: null, nota: "Reponer", rolSolicitante: "almacen" });
  const [l] = await deps.db.select().from(lineaPedido);
  expect(l).toMatchObject({ materialId: f.reg, cantidad: 20, color: "Negro" });
  await screen.findByRole("heading", { name: "Pedido" });
});

test("un pedido para un proyecto lleva el proyecto y el ítem elegidos", async () => {
  const { deps } = await entornoWeb("planta");
  const f = await proyectoConItems(deps);
  montar("/pedidos/nuevo");
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  fireEvent.change(screen.getByLabelText("¿Para qué es el pedido?"), { target: { value: "proyecto" } });
  fireEvent.change(await screen.findByLabelText("Proyecto"), { target: { value: f.proyectoId } });
  fireEvent.change(await screen.findByLabelText("Ítem (opcional)"), { target: { value: f.aprobado } });
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "tubo" } });
  fireEvent.click(await screen.findByRole("button", { name: /Agregar Tubo 1 pulgada/ }));
  fireEvent.input(screen.getByLabelText("Cantidad de Tubo 1 pulgada"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
  await waitFor(async () => expect(await deps.db.select().from(pedido)).toHaveLength(1));
  const [p] = await deps.db.select().from(pedido);
  expect(p).toMatchObject({ proyectoId: f.proyectoId, itemId: f.aprobado });
});

test("sin líneas no se envía, y si el material no existe hay enlace a Materiales", async () => {
  const { deps } = await entornoWeb("almacen");
  await proyectoConItems(deps);
  montar("/pedidos/nuevo");
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
  await screen.findByText("Agrega al menos un material");
  expect(await deps.db.select().from(pedido)).toHaveLength(0);
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "zzzz" } });
  await screen.findByText(/No hay ningún material con ese nombre/);
  // Además del enlace del menú, el aviso trae el suyo, dentro del párrafo.
  const dentro = screen.getAllByRole("link", { name: "Materiales" }).filter((a: HTMLElement) => a.closest("p"));
  expect(dentro).toHaveLength(1);
  expect(dentro[0]!.getAttribute("href")).toBe("/materiales");
});

test("al quitar una línea del medio, las demás conservan su cantidad y color, a la vista y en lo que se envía", async () => {
  const { deps } = await entornoWeb("almacen");
  const f = await proyectoConItems(deps);
  montar("/pedidos/nuevo");
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  for (const [busca, nombre] of [["regat", "Regatón de PVC"], ["tubo", "Tubo 1 pulgada"], ["melam", "Melamina 18 mm"]]) {
    fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: busca } });
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`Agregar ${nombre}`) }));
  }
  fireEvent.input(screen.getByLabelText("Cantidad de Regatón de PVC"), { target: { value: "5" } });
  fireEvent.input(screen.getByLabelText("Color de Regatón de PVC"), { target: { value: "Negro" } });
  fireEvent.input(screen.getByLabelText("Cantidad de Tubo 1 pulgada"), { target: { value: "7" } });
  fireEvent.input(screen.getByLabelText("Cantidad de Melamina 18 mm"), { target: { value: "9" } });
  fireEvent.input(screen.getByLabelText("Color de Melamina 18 mm"), { target: { value: "Haya" } });
  fireEvent.click(screen.getByRole("button", { name: "Quitar Regatón de PVC" }));
  expect((screen.getByLabelText("Cantidad de Tubo 1 pulgada") as HTMLInputElement).value).toBe("7");
  expect((screen.getByLabelText("Color de Tubo 1 pulgada") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("Cantidad de Melamina 18 mm") as HTMLInputElement).value).toBe("9");
  expect((screen.getByLabelText("Color de Melamina 18 mm") as HTMLInputElement).value).toBe("Haya");
  fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
  await waitFor(async () => expect(await deps.db.select().from(lineaPedido)).toHaveLength(2));
  const ls = await deps.db.select().from(lineaPedido);
  expect(ls.map((l) => [l.materialId, l.cantidad, l.color])).toEqual([[f.tubo, 7, null], [f.mel, 9, "Haya"]]);
});

test("las cantidades de unidades enteras piden enteros; las de otras unidades aceptan decimales", async () => {
  const { deps } = await entornoWeb("almacen");
  await proyectoConItems(deps);
  await deps.db.insert(material).values({ nombre: "Cinta de borde", tipo: "accesorio", unidadCompra: "metro", unidadConsumo: "metro", factorConversion: 1 });
  montar("/pedidos/nuevo");
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  for (const [busca, nombre] of [["regat", "Regatón de PVC"], ["cinta", "Cinta de borde"]]) {
    fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: busca } });
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`Agregar ${nombre}`) }));
  }
  expect((screen.getByLabelText("Cantidad de Regatón de PVC") as HTMLInputElement).step).toBe("1");
  expect((screen.getByLabelText("Cantidad de Cinta de borde") as HTMLInputElement).step).toBe("any");
});
