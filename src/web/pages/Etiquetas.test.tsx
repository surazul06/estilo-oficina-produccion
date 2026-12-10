import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();

async function pantalla(rol: Rol = "planta") {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps); // un ítem aprobado de 10 mesas con 1 tablero de melamina por unidad
  montar(`/proyectos/${f.proyectoId}/etiquetas`);
  return { deps, ...f };
}

test("muestra una etiqueta por cada pieza con sus medidas, material, color y a qué mueble pertenece", async () => {
  await pantalla();
  await screen.findByRole("heading", { name: "Etiquetas de piezas" });
  await waitFor(() => expect(screen.getAllByText("Tablero superior").length).toBe(10)); // 10 mesas × 1 pieza
  expect(screen.getByText("10 etiquetas")).toBeTruthy();
  expect(screen.getAllByText("650 × 650 mm").length).toBe(10);
  expect(screen.getAllByText("Melamina 18 mm · Haya").length).toBe(10);
  expect(screen.getByText("Mueble 1 de 10 · pieza 1 de 1")).toBeTruthy();
  expect(screen.getByText("Mueble 10 de 10 · pieza 1 de 1")).toBeTruthy();
});

test("cada etiqueta lleva un código QR que abre el despiece del ítem", async () => {
  const { aprobado } = await pantalla();
  await waitFor(() => expect(screen.getAllByRole("img", { name: /Abrir el despiece de Mesa CPU aula 1/ }).length).toBe(10));
  expect(aprobado).toBeTruthy();
});

test("se puede elegir un solo ítem y hay un botón para imprimir", async () => {
  await pantalla();
  await screen.findByRole("heading", { name: "Etiquetas de piezas" });
  await waitFor(() => expect(screen.getByLabelText("Ítem")).toBeTruthy());
  const selector = screen.getByLabelText("Ítem") as HTMLSelectElement;
  expect([...selector.options].map((o) => o.text)).toEqual(["Todos los ítems (10 etiquetas)", "Mesa CPU aula 1 (10 etiquetas)"]);
  fireEvent.change(selector, { target: { value: selector.options[1]!.value } });
  await waitFor(() => expect(screen.getByText("10 etiquetas")).toBeTruthy());
  expect(screen.getByRole("button", { name: "Imprimir etiquetas" })).toBeTruthy();
});

test("sin ítems aprobados explica por qué no hay etiquetas", async () => {
  const { deps } = await entornoWeb("planta");
  const f = await proyectoConItems(deps);
  const { itemProyecto } = await import("../../db/schema");
  const { eq } = await import("drizzle-orm");
  await deps.db.update(itemProyecto).set({ estado: "por_revisar", versionCongeladaId: null }).where(eq(itemProyecto.id, f.aprobado));
  montar(`/proyectos/${f.proyectoId}/etiquetas`);
  await screen.findByText(/Todavía no hay piezas para etiquetar/);
});
