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

const AVANCE = async (proyectoId: string) =>
  ((await (await fetch(`/api/proyectos/${proyectoId}/avance`)).json()) as { items: { areas: { area: string; estado: string; terminadas: number }[] }[] }).items.flatMap((i) => i.areas);

test("Planta suma unidades terminadas de a una y queda guardado", async () => {
  const { proyectoId } = await pantalla("planta");
  await screen.findByText("0 de 10 terminadas");
  fireEvent.click(await screen.findByRole("button", { name: "Sumar una unidad terminada de Mesa CPU aula 1" }));
  await screen.findByText("1 de 10 terminadas");
  fireEvent.click(screen.getByRole("button", { name: "Sumar una unidad terminada de Mesa CPU aula 1" }));
  await screen.findByText("2 de 10 terminadas");
  expect(screen.getByText("En proceso")).toBeTruthy();
  expect((await AVANCE(proyectoId)).find((x) => x.area === "melamina")).toMatchObject({ terminadas: 2, estado: "en_proceso" });
  fireEvent.click(screen.getByRole("button", { name: "Quitar una unidad terminada de Mesa CPU aula 1" }));
  await screen.findByText("1 de 10 terminadas");
});

test("«Todas» marca las 10 unidades y el área queda terminada", async () => {
  const { proyectoId } = await pantalla("planta");
  fireEvent.click(await screen.findByRole("button", { name: "Marcar todas terminadas de Mesa CPU aula 1" }));
  await screen.findByText("10 de 10 terminadas");
  expect(screen.getByText("Terminado")).toBeTruthy();
  expect((await AVANCE(proyectoId)).find((x) => x.area === "melamina")).toMatchObject({ terminadas: 10, estado: "terminado" });
});

test("Planta escribe el número exacto, y uno mayor a la cantidad no se guarda", async () => {
  await pantalla("planta");
  fireEvent.change(await screen.findByLabelText("Unidades terminadas de Mesa CPU aula 1"), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar unidades de Mesa CPU aula 1" }));
  await screen.findByText("7 de 10 terminadas");
  fireEvent.change(screen.getByLabelText("Unidades terminadas de Mesa CPU aula 1"), { target: { value: "50" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar unidades de Mesa CPU aula 1" }));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByText("7 de 10 terminadas")).toBeTruthy(); // el campo tiene máximo 10: el navegador no deja enviar 50
});

test("Ventas ve las unidades terminadas pero no puede cambiarlas", async () => {
  await pantalla("ventas");
  await screen.findByText("0 de 10 terminadas");
  expect(screen.queryByRole("button", { name: /Sumar una unidad/ })).toBeNull();
  expect(screen.getByText("Pendiente")).toBeTruthy();
});

test("sin ítems aprobados se explica en vez de quedar en blanco", async () => {
  const { deps, aprobado } = await pantalla("planta");
  await deps.db.update(itemProyecto).set({ estado: "por_revisar", versionCongeladaId: null }).where(eq(itemProyecto.id, aprobado));
  fireEvent.click(await screen.findByRole("tab", { name: "Metal" }));
  await screen.findByText(/No hay ítems aprobados con trabajo de metal/);
});
