import { test, expect } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { cambioEstadoItem, itemProyecto, optimizado, pieza, proyecto, stock } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();
const DIA = 24 * 60 * 60 * 1000;

async function pantalla(rol: Rol) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  const abrir = () => montar(`/proyectos/${f.proyectoId}/requerimiento`);
  return { deps, ...f, abrir };
}
const enTabla = async (texto: string) => (await screen.findAllByText(texto)).find((e: HTMLElement) => e.closest("tr"))!;
const filaDe = (texto: string) => screen.getAllByText(texto).find((e: HTMLElement) => e.closest("tr"))!.closest("tr")!;

test("la tabla lista cada material y color con su necesidad estimada", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  await screen.findByRole("heading", { name: "Requerimiento de materiales" });
  const mel = (await enTabla("Melamina 18 mm")).closest("tr")!;
  expect(within(mel).getByText("Haya")).toBeTruthy();
  expect(within(mel).getByText("Estimado")).toBeTruthy();
  await within(mel).findByText(/0[.,]81 plancha/); // 10 × 0,4225 ÷ 5,246
  expect(within(filaDe("Tubo 1 pulgada")).getByText(/^4 barra/)).toBeTruthy(); // 10 × 2,4 ÷ 6
  expect(within(filaDe("Regatón de PVC")).getByText(/40 unidad/)).toBeTruthy();
});

test("sin stock registrado dice 'Sin dato', nunca 0", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  const fila = (await enTabla("Regatón de PVC")).closest("tr")!;
  expect(within(fila).getAllByText("Sin dato").length).toBeGreaterThanOrEqual(1);
  expect(within(fila).queryByText("0")).toBeNull();
});

test("el faltante aparece en rojo y cuánto es", async () => {
  const { deps, reg, abrir } = await pantalla("planta");
  await deps.db.insert(stock).values({ materialId: reg, color: "Negro", cantidad: 12, actualizadoEn: new Date() });
  abrir();
  const fila = (await enTabla("Regatón de PVC")).closest("tr")!;
  const faltante = await within(fila).findByText("28");
  expect(faltante.closest("td")!.className).toContain("bg-red"); // la celda completa va en rojo
});

test("con stock suficiente no hay faltante", async () => {
  const { deps, reg, abrir } = await pantalla("planta");
  await deps.db.insert(stock).values({ materialId: reg, color: "Negro", cantidad: 100, actualizadoEn: new Date() });
  abrir();
  const fila = (await enTabla("Regatón de PVC")).closest("tr")!;
  await within(fila).findByText("Sin faltante");
});

test("un stock viejo se marca 'Desactualizado'", async () => {
  const { deps, reg, abrir } = await pantalla("planta");
  await deps.db.insert(stock).values({ materialId: reg, color: "Negro", cantidad: 100, actualizadoEn: new Date(Date.now() - 45 * DIA) });
  abrir();
  const fila = (await enTabla("Regatón de PVC")).closest("tr")!;
  await within(fila).findByText("Desactualizado");
});

test("Planta registra el optimizado y este manda sobre la estimación", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  fireEvent.click((await screen.findAllByRole("button", { name: "Registrar optimizado" }))[0]!);
  fireEvent.change(screen.getByLabelText("Cantidad optimizada"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar optimizado" }));
  await waitFor(() => expect(within(filaDe("Melamina 18 mm")).getByText("Optimizado")).toBeTruthy());
});

test("un optimizado por debajo del mínimo teórico avisa", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  fireEvent.click((await screen.findAllByRole("button", { name: "Registrar optimizado" }))[0]!);
  fireEvent.change(screen.getByLabelText("Cantidad optimizada"), { target: { value: "0.5" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar optimizado" }));
  await screen.findAllByText(/por debajo del mínimo teórico/i);
});

test("un optimizado viejo (cambiaron los ítems aprobados después) se marca desactualizado", async () => {
  const { deps, proyectoId, mel, aprobado, abrir } = await pantalla("planta");
  await deps.db.insert(optimizado).values({ proyectoId, materialId: mel, color: "Haya", cantidad: 2, registradoPor: "usuario-planta", registradoEn: new Date(Date.now() - 2 * DIA) });
  await deps.db.insert(cambioEstadoItem).values({ itemId: aprobado, desde: "por_revisar", hacia: "aprobado_tecnico", usuarioId: "usuario-diseno", creadoEn: new Date(Date.now() - DIA) });
  abrir();
  const fila = (await enTabla("Melamina 18 mm")).closest("tr")!;
  await within(fila).findByText(/Optimizado desactualizado/);
});

test("Planta puede registrar el optimizado de un material sin cálculo (tubo a mano)", async () => {
  const { deps, tubo, abrir } = await pantalla("planta");
  await deps.db.update(pieza).set({ consumoPorUnidad: null }).where(eq(pieza.materialId, tubo));
  abrir();
  await enTabla("Melamina 18 mm");
  fireEvent.click(screen.getAllByRole("button", { name: "Registrar optimizado" })[0]!);
  fireEvent.change(screen.getByLabelText("Material"), { target: { value: tubo } });
  fireEvent.change(screen.getByLabelText("Color"), { target: { value: "Negro" } });
  fireEvent.change(screen.getByLabelText("Cantidad optimizada"), { target: { value: "18" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar optimizado" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Guardar optimizado" })).toBeNull()); // el formulario se cierra al guardar
  const fila = (await enTabla("Tubo 1 pulgada")).closest("tr")!;
  await within(fila).findByText("Optimizado");
  expect(within(fila).getByText(/18 barra/)).toBeTruthy();
});

test("Ventas ve el requerimiento pero no puede registrar el optimizado", async () => {
  const { abrir } = await pantalla("ventas");
  abrir();
  await enTabla("Melamina 18 mm");
  expect(screen.queryByRole("button", { name: "Registrar optimizado" })).toBeNull();
});

test("las tarjetas dicen cuántos materiales faltan y cuántos no tienen dato de stock", async () => {
  const { deps, reg, abrir } = await pantalla("planta");
  await deps.db.insert(stock).values({ materialId: reg, color: "Negro", cantidad: 12, actualizadoEn: new Date() });
  abrir();
  await screen.findByText("Materiales con faltante");
  expect((await screen.findByText("Materiales con faltante")).parentElement!.textContent).toContain("1");
  expect(screen.getByText("Sin dato de stock").parentElement!.textContent).toContain("2");
});

test("el botón de WhatsApp abre un enlace wa.me con el resumen", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  const enlace = (await screen.findByRole("link", { name: "Compartir por WhatsApp" })) as HTMLAnchorElement;
  expect(enlace.getAttribute("href")).toStartWith("https://wa.me/?text=");
  expect(decodeURIComponent(enlace.getAttribute("href")!)).toContain("Equipamiento CETPRO");
  expect(enlace.getAttribute("target")).toBe("_blank");
});

test("los tableros ofrecen descargar el listado de piezas en CSV", async () => {
  const { mel, proyectoId, abrir } = await pantalla("planta");
  abrir();
  const enlace = (await screen.findByRole("link", { name: "Descargar listado de piezas (CSV)" })) as HTMLAnchorElement;
  expect(enlace.getAttribute("href")).toBe(`/api/proyectos/${proyectoId}/listado-corte?materialId=${mel}&color=Haya&formato=csv`);
});

test("las piezas de terceros salen como pedidos aparte", async () => {
  const { deps, versionId, abrir } = await pantalla("planta");
  await deps.db.insert(pieza).values({ versionModeloId: versionId, nombre: "Asiento polipropileno", area: "tercero", cantidadPorUnidad: 1, consumoPorUnidad: 1 });
  abrir();
  await screen.findByRole("heading", { name: "Pedidos a terceros" });
  const fila = (await screen.findByText("Asiento polipropileno")).closest("tr")!;
  expect(within(fila).getByText("10")).toBeTruthy();
});

test("sin ítems aprobados no hay tabla y se explica", async () => {
  const { deps, aprobado, abrir } = await pantalla("planta");
  await deps.db.update(itemProyecto).set({ estado: "por_revisar", versionCongeladaId: null }).where(eq(itemProyecto.id, aprobado));
  abrir();
  await screen.findByText(/Todavía no hay ítems aprobados/);
});

test("por mueble: cada ítem aprobado muestra cuánto necesita de cada material, y el total sigue abajo", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  await screen.findByRole("heading", { name: "Por mueble" });
  const tarjeta = (await screen.findByRole("heading", { name: "Mesa CPU aula 1" })).closest("section > div, div")!.parentElement!;
  expect(within(tarjeta).getByText("10 mesas")).toBeTruthy();
  expect(within(tarjeta).getByText(/0[.,]81 plancha/)).toBeTruthy(); // 10 × 0,4225 ÷ 5,246
  expect(within(tarjeta).getByText(/40 unidad/)).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Total del proyecto" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Mesa CPU aula 2" })).toBeNull(); // el ítem por revisar no cuenta
});

test("por mueble: lo que no tiene consumo cargado dice «Sin estimar», no una cifra a medias", async () => {
  const { deps, abrir } = await pantalla("planta");
  await deps.db.update(pieza).set({ consumoPorUnidad: null }).where(eq(pieza.nombre, "Parante"));
  abrir();
  const tarjeta = (await screen.findByRole("heading", { name: "Mesa CPU aula 1" })).parentElement!;
  expect(within(tarjeta).getByText("Sin estimar")).toBeTruthy();
});

test("avisa cuánto del stock ya está comprometido en otros proyectos y cuánto queda disponible", async () => {
  const { deps, versionId, mel, abrir } = await pantalla("planta");
  await deps.db.insert(stock).values({ materialId: mel, color: "Haya", cantidad: 1, actualizadoEn: new Date() });
  const [otro] = await deps.db.insert(proyecto).values({ nombre: "Otro colegio", cliente: "X", normaAplicable: "expediente", creadoEn: new Date(0) }).returning();
  await deps.db.insert(itemProyecto).values({ proyectoId: otro!.id, descripcion: "Mesa CPU", cantidad: 10, versionModeloId: versionId, versionCongeladaId: versionId, estado: "aprobado_tecnico", colores: { melamina: "Haya", metal: "Negro", regaton: "Negro" } });
  abrir();
  const fila = (await enTabla("Melamina 18 mm")).closest("tr")!;
  await within(fila).findByText(/ya comprometido en otros proyectos · disponible 0/);
});

test("la lista de compras dice cuánto comprar en unidades enteras y qué confirmar con Almacén", async () => {
  const { deps, mel, abrir } = await pantalla("almacen");
  await deps.db.insert(stock).values({ materialId: mel, color: "Haya", cantidad: 0.3, actualizadoEn: new Date() });
  abrir();
  await screen.findByRole("heading", { name: "Lista de compras" });
  const fila = (await screen.findAllByText(/Melamina 18 mm · Haya/)).map((e: HTMLElement) => e.closest("tr")).find(Boolean)!;
  expect(within(fila).getByText("1 plancha")).toBeTruthy(); // falta 0,51 → se compra 1
  await screen.findByText(/Confirmar el stock con Almacén antes de comprar/);
  expect(screen.getByRole("link", { name: "Descargar lista de compras (CSV)" })).toBeTruthy();
  expect((screen.getByRole("link", { name: "Enviar lista de compras por WhatsApp" }) as HTMLAnchorElement).href).toContain("wa.me");
});

test("una pieza aprobada sin consumo ni optimizado se avisa arriba: el requerimiento está incompleto", async () => {
  const { deps, abrir } = await pantalla("planta");
  await deps.db.update(pieza).set({ consumoPorUnidad: null }).where(eq(pieza.nombre, "Parante"));
  abrir();
  await screen.findByText(/Requerimiento incompleto: 1 pieza\(s\)/);
  expect(screen.getByText(/Parante \(Tubo 1 pulgada\)/)).toBeTruthy();
});
