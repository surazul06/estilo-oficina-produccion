import { test, expect } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { itemProyecto } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();

async function pantalla(rol: Rol, opciones: Parameters<typeof proyectoConItems>[1] = {}) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps, opciones);
  montar(`/proyectos/${f.proyectoId}/trabajo`);
  return { deps, ...f };
}

test("por defecto muestra el trabajo de melamina con las cantidades totales del lote", async () => {
  await pantalla("planta");
  await screen.findByRole("heading", { name: "Trabajo por área" });
  const fila = (await screen.findByText("Tablero superior")).closest("li")!;
  expect(within(fila).getByText(/10/)).toBeTruthy(); // 1 por unidad × 10
  expect(screen.queryByText("Parante")).toBeNull();
});

test("al cambiar a metal se ven las piezas y accesorios de metal", async () => {
  await pantalla("planta");
  fireEvent.click(await screen.findByRole("tab", { name: "Metal" }));
  await screen.findByText("Parante");
  expect(screen.getByText("Regatón de PVC")).toBeTruthy();
  expect(within(screen.getByText("Parante").closest("li")!).getByText(/40/)).toBeTruthy(); // 4 × 10
  expect(screen.queryByText("Tablero superior")).toBeNull();
});

test("solo aparecen los ítems aprobados, no los que están por revisar", async () => {
  await pantalla("planta");
  await screen.findByText("Mesa CPU aula 1");
  expect(screen.queryByText("Mesa CPU aula 2")).toBeNull();
});

test("cada ítem muestra su foto referencial y enlaza a su ficha", async () => {
  await pantalla("planta", { fotoModelo: true });
  const foto = await screen.findByAltText("Foto de Mesa CPU 650");
  expect((foto as HTMLImageElement).src).toBe("https://almacen.falso/mesa.jpg");
  expect(screen.getByRole("link", { name: "Mesa CPU aula 1" })).toBeTruthy();
});

test("Planta marca el área terminada desde aquí y queda guardado", async () => {
  const { proyectoId } = await pantalla("planta");
  fireEvent.change(await screen.findByLabelText("Estado de melamina de Mesa CPU aula 1"), { target: { value: "terminado" } });
  await waitFor(async () => expect(((await screen.findByLabelText("Estado de melamina de Mesa CPU aula 1")) as HTMLSelectElement).value).toBe("terminado"));
  const a = (await (await fetch(`/api/proyectos/${proyectoId}/avance`)).json()) as { items: { areas: { area: string; estado: string }[] }[] };
  expect(a.items.flatMap((i) => i.areas).find((x) => x.area === "melamina")!.estado).toBe("terminado");
});

test("Ventas ve el estado del área pero no puede cambiarlo", async () => {
  await pantalla("ventas");
  await screen.findByText("Mesa CPU aula 1");
  expect(screen.queryByLabelText("Estado de melamina de Mesa CPU aula 1")).toBeNull();
  expect(screen.getByText("Pendiente")).toBeTruthy();
});

test("sin ítems aprobados se explica en vez de quedar en blanco", async () => {
  const { deps, aprobado } = await pantalla("planta");
  await deps.db.update(itemProyecto).set({ estado: "por_revisar", versionCongeladaId: null }).where(eq(itemProyecto.id, aprobado));
  fireEvent.click(await screen.findByRole("tab", { name: "Metal" }));
  await screen.findByText(/No hay ítems aprobados con trabajo de metal/);
});

test("Planta inicia y termina el trabajo con los botones grandes", async () => {
  await pantalla("planta");
  fireEvent.click(await screen.findByRole("button", { name: "Iniciar" }));
  await screen.findByRole("button", { name: "Terminar" });
  expect(screen.getByRole("button", { name: "Pausar" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Terminar" }));
  await screen.findByRole("button", { name: "Reabrir" });
  expect(((await screen.findByLabelText("Estado de melamina de Mesa CPU aula 1")) as HTMLSelectElement).value).toBe("terminado");
});

test("Ventas no ve los botones de Iniciar ni Terminar", async () => {
  await pantalla("ventas");
  await screen.findByText("Mesa CPU aula 1");
  expect(screen.queryByRole("button", { name: "Iniciar" })).toBeNull();
});
