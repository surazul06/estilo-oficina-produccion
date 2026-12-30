import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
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
  // La opción tiene que haber cargado antes de elegirla, como le pasa a una persona.
  const conOpcion = (id: string) => waitFor(() => expect(document.querySelector(`option[value="${id}"]`)).not.toBeNull());
  await conOpcion(f.proyectoId);
  fireEvent.change(screen.getByLabelText("Proyecto"), { target: { value: f.proyectoId } });
  await conOpcion(f.aprobado);
  fireEvent.change(screen.getByLabelText("Ítem (opcional)"), { target: { value: f.aprobado } });
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "tubo" } });
  fireEvent.click(await screen.findByRole("button", { name: /Agregar Tubo 1 pulgada/ }));
  fireEvent.input(screen.getByLabelText("Cantidad de Tubo 1 pulgada"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
  await waitFor(async () => expect(await deps.db.select().from(pedido)).toHaveLength(1));
  const [p] = await deps.db.select().from(pedido);
  expect(p).toMatchObject({ proyectoId: f.proyectoId, itemId: f.aprobado });
});

test("sin líneas no se envía, y si el material no existe se ofrece crearlo desde el pedido", async () => {
  const { deps } = await entornoWeb("almacen");
  await proyectoConItems(deps);
  montar("/pedidos/nuevo");
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
  await screen.findByText("Agrega al menos un material");
  expect(await deps.db.select().from(pedido)).toHaveLength(0);
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "zzzz" } });
  await screen.findByText(/No hay ningún material con ese nombre/);
  expect(screen.getByRole("button", { name: /Crear material nuevo/ })).toBeTruthy();
});

test("crear un material nuevo desde el pedido: muestra los parecidos con su stock, exige revisarlos y lo agrega a la línea", async () => {
  const { deps } = await entornoWeb("planta");
  await proyectoConItems(deps);
  montar("/pedidos/nuevo");
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "tubo" } });
  fireEvent.click(screen.getByRole("button", { name: /Crear material nuevo/ }));
  // «tubo» se parece a un material que ya existe: se ve antes de crear otro
  await screen.findByText(/Ya hay materiales parecidos/);
  expect(screen.getAllByText(/Tubo 1 pulgada/).length).toBeGreaterThan(0);
  fireEvent.input(screen.getByLabelText("Nombre del material"), { target: { value: "Tubo cuadrado 2 pulgadas" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear material y agregarlo" }));
  await screen.findByText(/Marca que revisaste/);
  expect(await deps.db.select().from(material).where(eq(material.nombre, "Tubo cuadrado 2 pulgadas"))).toHaveLength(0);
  fireEvent.click(screen.getByLabelText(/Revisé la lista/));
  fireEvent.click(screen.getByRole("button", { name: "Crear material y agregarlo" }));
  await screen.findByLabelText("Cantidad de Tubo cuadrado 2 pulgadas");
  expect(await deps.db.select().from(material).where(eq(material.nombre, "Tubo cuadrado 2 pulgadas"))).toHaveLength(1);
});

test("al agregar un material que ya se pidió y no se recibió, avisa sin bloquear y muestra el stock", async () => {
  const { deps } = await entornoWeb("almacen");
  const f = await proyectoConItems(deps);
  const [p] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-planta", rolSolicitante: "planta" }).returning();
  await deps.db.insert(lineaPedido).values({ pedidoId: p!.id, materialId: f.reg, cantidad: 30 });
  montar("/pedidos/nuevo");
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "regat" } });
  fireEvent.click(await screen.findByRole("button", { name: /Agregar Regatón de PVC/ }));
  await screen.findByText(/Ya hay pedido sin recibir de esto/);
  expect(screen.getByText(/faltan por recibir 30 unidad/)).toBeTruthy();
  // no bloquea: el pedido se puede crear igual
  fireEvent.input(screen.getByLabelText("Cantidad de Regatón de PVC"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
  await waitFor(async () => expect(await deps.db.select().from(pedido)).toHaveLength(2));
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
