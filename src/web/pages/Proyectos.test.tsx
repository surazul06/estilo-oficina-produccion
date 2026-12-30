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

test("archivar un proyecto pide confirmación, lo saca de la lista y se recupera desde «Ver archivados»", async () => {
  await conProyectos();
  montar("/proyectos");
  fireEvent.click(await screen.findByText("Cajoneras"));
  await screen.findByRole("heading", { name: "Cajoneras" });
  fireEvent.click(screen.getByRole("button", { name: "Archivar proyecto" }));
  screen.getByText(/Se podrá restaurar/);
  fireEvent.click(screen.getByRole("button", { name: "Sí, archivar" }));
  await screen.findByText(/Este proyecto está archivado/);
  fireEvent.click(screen.getAllByRole("link", { name: /Proyectos/ })[0]!);
  await screen.findByText("Equipamiento CETPRO");
  expect(screen.queryByText("Cajoneras")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Ver archivados" }));
  fireEvent.click(await screen.findByText("Cajoneras"));
  await screen.findByText(/Este proyecto está archivado/);
  fireEvent.click(screen.getByRole("button", { name: "Restaurar proyecto" }));
  await screen.findByRole("button", { name: "Archivar proyecto" });
  expect(screen.queryByText(/Este proyecto está archivado/)).toBeNull();
});

test("quien solo puede mirar no ve los botones de archivar", async () => {
  await conProyectos("planta");
  montar("/proyectos");
  fireEvent.click(await screen.findByText("Cajoneras"));
  await screen.findByRole("heading", { name: "Cajoneras" });
  expect(screen.queryByRole("button", { name: "Archivar proyecto" })).toBeNull();
});

test("la lista pide los datos de todos los proyectos de una vez, no uno por uno", async () => {
  await conProyectos();
  const pedidos: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = ((e: RequestInfo | URL, i?: RequestInit) => { pedidos.push(String(e)); return real(e, i); }) as typeof fetch;
  montar("/proyectos");
  await screen.findByText("Cajoneras");
  await screen.findAllByText("0 de 0"); // ya llegó el resumen
  expect(pedidos.filter((p) => p.startsWith("/api/proyectos")).sort()).toEqual(["/api/proyectos", "/api/proyectos/resumenes"]);
});
