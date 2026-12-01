import { test, expect } from "bun:test";
import { fireEvent } from "@testing-library/react";
import { proyecto } from "../../db/schema";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conProyectos(rol: "ventas" | "planta" = "ventas") {
  const { deps } = await entornoWeb(rol);
  await deps.db.insert(proyecto).values([
    { nombre: "Equipamiento CETPRO", cliente: "Constructora JRM", codigoOp: "Z0100-164", normaAplicable: "minedu_ebr", fechaDespacho: new Date("2026-12-20T00:00:00Z") },
    { nombre: "Cajoneras", cliente: "Oficinas SAC", normaAplicable: "expediente" },
  ]);
  return deps;
}

test("la lista muestra cada proyecto con su cliente, OP y entrega", async () => {
  await conProyectos();
  montar("/proyectos");
  await screen.findByText("Equipamiento CETPRO");
  expect(screen.getByText("Constructora JRM")).toBeTruthy();
  expect(screen.getByText("Z0100-164")).toBeTruthy();
  expect(screen.getByText(/20 dic 2026/i)).toBeTruthy();
  expect(screen.getByText("Sin fecha")).toBeTruthy();
});

test("sin proyectos se explica qué hacer", async () => {
  await entornoWeb("ventas");
  montar("/proyectos");
  await screen.findByText(/Todavía no hay proyectos/);
});

test("ventas crea un proyecto con su norma y fecha de entrega", async () => {
  await conProyectos();
  montar("/proyectos");
  await screen.findByText("Cajoneras");
  fireEvent.click(screen.getByRole("button", { name: "Nuevo proyecto" }));
  fireEvent.change(screen.getByLabelText("Nombre del proyecto"), { target: { value: "Aula de innovación" } });
  fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "Colegio San Juan" } });
  fireEvent.change(screen.getByLabelText("Norma aplicable"), { target: { value: "minedu_ebr" } });
  fireEvent.change(screen.getByLabelText("Fecha de entrega"), { target: { value: "2027-01-15" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
  await screen.findByText("Aula de innovación");
  expect(screen.getByText(/15 ene 2027/i)).toBeTruthy();
});

test("Planta no puede crear proyectos", async () => {
  await conProyectos("planta");
  montar("/proyectos");
  await screen.findByText("Cajoneras");
  expect(screen.queryByRole("button", { name: "Nuevo proyecto" })).toBeNull();
});
