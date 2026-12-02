import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { itemProyecto } from "../../db/schema";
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
