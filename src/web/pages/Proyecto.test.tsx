import { test, expect } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { avanceEstacion, avanceItem, itemProyecto, modelo, pieza, proyecto, versionModelo } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

test("muestra el proyecto, sus ítems con cantidad y estado", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  await screen.findByRole("heading", { name: "Equipamiento CETPRO" });
  expect(screen.getByText(/Constructora JRM/)).toBeTruthy();
  expect(screen.getByText("Mesa CPU aula 1")).toBeTruthy();
  expect(screen.getByText("Aprobado técnico")).toBeTruthy();
  expect(screen.getByText("Por revisar")).toBeTruthy();
});

test("la tarjeta de aprobados dice cuántos ítems están aprobados de cuántos", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText("1 de 2");
});

test("el avance general y el de cada ítem salen de lo que marcó Planta", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId, aprobado } = await proyectoConItems(deps);
  await deps.db.insert(avanceEstacion).values(["corte", "canteado", "taladrado", "armado"].map((estacion) => ({ itemId: aprobado, area: "melamina" as const, estacion, terminadas: 10 })));
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText("Avance de fabricación");
  await waitFor(() => expect(screen.getAllByText("50 %").length).toBeGreaterThanOrEqual(2)); // tarjeta general + fila del ítem
});

test("sin ítems aprobados no se inventa un porcentaje", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId, aprobado } = await proyectoConItems(deps);
  await deps.db.update((await import("../../db/schema")).itemProyecto).set({ estado: "por_revisar", versionCongeladaId: null }).where((await import("drizzle-orm")).eq((await import("../../db/schema")).itemProyecto.id, aprobado));
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText("Sin ítems aprobados todavía");
});

test("la entrega muestra la fecha y los días que quedan", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId } = await proyectoConItems(deps, { entregaEnDias: 10 });
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText(/Quedan 10 días/);
});

test("una entrega vencida se avisa", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId } = await proyectoConItems(deps, { entregaEnDias: -3 });
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText(/Vencida hace 3 días/);
});

test("sin horas cargadas dice 'Sin estimar', no 0 horas", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText("Sin estimar");
});

test("con horas cargadas se suman solo esas y se avisa lo que falta estimar", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId, aprobado } = await proyectoConItems(deps);
  await deps.db.insert(avanceItem).values({ itemId: aprobado, area: "melamina", estado: "pendiente", horasEstimadas: 12 });
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText("12 h");
  expect(screen.getByText("Solo lo estimado · 1 área sin estimar")).toBeTruthy();
});

test("Coordinación cambia la fecha de entrega; Planta no ve el campo", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  fireEvent.change(await screen.findByLabelText("Fecha de entrega"), { target: { value: "2027-02-10" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar fecha" }));
  await waitFor(() => expect(screen.getAllByText(/10 feb 2027/).length).toBeGreaterThanOrEqual(1));
});

test("Planta no puede cambiar la fecha de entrega", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  await screen.findByRole("heading", { name: "Equipamiento CETPRO" });
  expect(screen.queryByLabelText("Fecha de entrega")).toBeNull();
});

test("cada ítem muestra su foto referencial si el modelo la tiene", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId } = await proyectoConItems(deps, { fotoModelo: true });
  montar(`/proyectos/${proyectoId}`);
  const fotos = await screen.findAllByAltText("Foto de Mesa CPU 650");
  expect((fotos[0] as HTMLImageElement).src).toBe("https://almacen.falso/mesa.jpg");
});

test("un ítem sin datos de stock avisa que faltan datos; no dice que alcanza", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText(/Sin dato de stock: 3/);
});

test("ventas da de alta un ítem con su modelo y queda por revisar", async () => {
  const { deps } = await entornoWeb("ventas");
  const { proyectoId, versionId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Agregar ítem" }));
  fireEvent.change(screen.getByLabelText("Descripción del ítem"), { target: { value: "Mesa CPU aula 3" } });
  fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "20" } });
  fireEvent.change(screen.getByLabelText("Modelo"), { target: { value: versionId } });
  fireEvent.change(screen.getByLabelText("Color de la melamina"), { target: { value: "Griss" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar ítem" }));
  await screen.findByText("Mesa CPU aula 3");
  expect(screen.getAllByText("Por revisar").length).toBe(2);
});

test("Planta no ve 'Agregar ítem'", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  await screen.findByRole("heading", { name: "Equipamiento CETPRO" });
  expect(screen.queryByRole("button", { name: "Agregar ítem" })).toBeNull();
});

test("un proyecto que no existe muestra el error y un enlace para volver", async () => {
  await entornoWeb("planta");
  montar("/proyectos/no-existe");
  await screen.findByText(/Proyecto no encontrado/);
  expect(screen.getByRole("link", { name: "← Proyectos" })).toBeTruthy();
});

test("la tarjeta de materiales dice cuántos faltan y cuántos no tienen dato de stock", async () => {
  const { deps } = await entornoWeb("planta");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText("Materiales con faltante");
  expect(await screen.findByText("Sin dato de stock en 3 materiales")).toBeTruthy();
});

test("la tabla muestra el tipo de mueble y las áreas del modelo, y arriba el resumen por tipo", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  const fila = (await screen.findByRole("link", { name: "Mesa CPU aula 1" })).closest("tr")!;
  await waitFor(() => expect(within(fila).getByText("Metal")).toBeTruthy());
  expect(within(fila).getByText("Melamina")).toBeTruthy();
  expect(within(fila).getByText("Mesa")).toBeTruthy();
  expect(screen.getByText("15 mesas")).toBeTruthy(); // 10 aprobadas + 5 por revisar: son las unidades pedidas
});

test("avisa en la fila cuando la descripción dice metal y el modelo solo tiene melamina", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId } = await proyectoConItems(deps);
  const [m] = await deps.db.insert(modelo).values({ codigo: "TAB-1", nombre: "Tabla", categoria: "mesa" }).returning();
  const [v] = await deps.db.insert(versionModelo).values({ modeloId: m!.id, numero: 1, estado: "validada" }).returning();
  await deps.db.insert(pieza).values({ versionModeloId: v!.id, nombre: "Tabla", area: "melamina", cantidadPorUnidad: 1 });
  await deps.db.insert(itemProyecto).values({ proyectoId, descripcion: "MESA METALICA CON DIVISIONES", cantidad: 6, versionModeloId: v!.id });
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText(/La descripción menciona metal/);
});

test("el proyecto muestra cuánto se despachó del total y por ítem", async () => {
  const { deps } = await entornoWeb("almacen");
  const { proyectoId, aprobado } = await proyectoConItems(deps);
  const { despacho } = await import("../../db/schema");
  await deps.db.insert(despacho).values({ itemId: aprobado, cantidad: 4, registradoPor: "usuario-almacen" });
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText("4 de 15 unidades"); // 10 del ítem aprobado + 5 del que está por revisar
  const fila = (await screen.findByRole("link", { name: "Mesa CPU aula 1" })).closest("tr")!;
  await waitFor(() => expect(within(fila).getByText("4/10")).toBeTruthy());
});

test("cuando salieron todas las unidades el proyecto aparece como entregado", async () => {
  const { deps } = await entornoWeb("almacen");
  const { proyectoId, aprobado, porRevisar } = await proyectoConItems(deps);
  const { despacho, itemProyecto } = await import("../../db/schema");
  const { eq } = await import("drizzle-orm");
  await deps.db.update(itemProyecto).set({ estado: "aprobado_tecnico", versionCongeladaId: (await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, aprobado)))[0]!.versionCongeladaId }).where(eq(itemProyecto.id, porRevisar));
  await deps.db.insert(despacho).values([{ itemId: aprobado, cantidad: 10, registradoPor: "usuario-almacen" }, { itemId: porRevisar, cantidad: 5, registradoPor: "usuario-almacen" }]);
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText("Entregado");
});

test("avisa en la fila cuando el modelo asignado es de otro tipo de mueble (un anaquel con el modelo de una mesa)", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId, versionId } = await proyectoConItems(deps); // modelo de mesa
  await deps.db.insert(itemProyecto).values({ proyectoId, descripcion: "ANAQUEL METALICO CON DIVISIONES", cantidad: 6, versionModeloId: versionId });
  montar(`/proyectos/${proyectoId}`);
  await screen.findByText(/El ítem es un anaquel, pero el modelo asignado es de mesas/);
});

test("el proyecto lleva a la sección independiente de optimización", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  const enlace = await screen.findByRole("link", { name: "Optimización de materiales" });
  expect(enlace.getAttribute("href")).toBe(`/proyectos/${proyectoId}/optimizacion`);
});

test("coordinación elimina el proyecto escribiendo su nombre; sin eso el botón no actúa", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const { proyectoId } = await proyectoConItems(deps);
  montar(`/proyectos/${proyectoId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Eliminar proyecto" }));
  const confirmar = screen.getByRole("button", { name: "Sí, eliminar para siempre" }) as HTMLButtonElement;
  expect(confirmar.disabled).toBe(true);
  fireEvent.input(screen.getByLabelText(/Escribe el nombre del proyecto/), { target: { value: "Equipamiento CETPRO" } });
  expect((screen.getByRole("button", { name: "Sí, eliminar para siempre" }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Sí, eliminar para siempre" }));
  await screen.findByRole("heading", { name: "Proyectos" });
  expect(await deps.db.select().from(proyecto)).toEqual([]);
});

test("Planta y Ventas no ven «Eliminar proyecto»", async () => {
  for (const rol of ["planta", "ventas"] as const) {
    const { deps } = await entornoWeb(rol);
    const { proyectoId } = await proyectoConItems(deps);
    const { cleanup } = await import("@testing-library/react");
    montar(`/proyectos/${proyectoId}`);
    await screen.findByRole("heading", { name: "Equipamiento CETPRO" });
    expect(screen.queryByRole("button", { name: "Eliminar proyecto" })).toBeNull();
    cleanup();
  }
});
