import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { modelo, versionModelo } from "../../db/schema";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conModelos(rol: "diseno" | "ventas" = "diseno") {
  const { deps } = await entornoWeb(rol);
  await deps.db.insert(modelo).values([
    { codigo: "MES-CPU-650", nombre: "Mesa CPU 650", nivel: "secundaria", categoria: "mesa" },
    { codigo: "SIL-DOC-PRISMA", nombre: "Silla docente Prisma", nivel: "primaria", categoria: "silla" },
    { codigo: "TAB-RESP", nombre: "Tablero de respuestas", nivel: "inicial", categoria: "tablero" },
  ]);
  return deps;
}

test("la lista muestra los modelos con su código y nombre", async () => {
  await conModelos();
  montar("/modelos");
  await screen.findByText("Mesa CPU 650");
  expect(screen.getByText("SIL-DOC-PRISMA")).toBeTruthy();
  expect(screen.getAllByRole("row").length).toBe(4); // encabezado + 3
});

test("el filtro por nivel deja solo los modelos de ese nivel", async () => {
  await conModelos();
  montar("/modelos");
  await screen.findByText("Mesa CPU 650");
  fireEvent.change(screen.getByLabelText("Nivel"), { target: { value: "secundaria" } });
  await waitFor(() => expect(screen.getAllByRole("row").length).toBe(2));
  expect(screen.getByText("Mesa CPU 650")).toBeTruthy();
});

test("la búsqueda por texto filtra por nombre o código", async () => {
  await conModelos();
  montar("/modelos");
  await screen.findByText("Mesa CPU 650");
  fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "prisma" } });
  fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
  await waitFor(() => expect(screen.getAllByRole("row").length).toBe(2));
  expect(screen.getByText("Silla docente Prisma")).toBeTruthy();
});

test("diseño ve 'Nuevo modelo'; ventas no", async () => {
  await conModelos("diseno");
  montar("/modelos");
  await screen.findByText("Mesa CPU 650");
  expect(screen.getByRole("button", { name: "Nuevo modelo" })).toBeTruthy();
});

test("ventas no ve 'Nuevo modelo'", async () => {
  await conModelos("ventas");
  montar("/modelos");
  await screen.findByText("Mesa CPU 650");
  expect(screen.queryByRole("button", { name: "Nuevo modelo" })).toBeNull();
});

test("diseño crea un modelo desde el formulario y aparece en la lista", async () => {
  await conModelos();
  montar("/modelos");
  await screen.findByText("Mesa CPU 650");
  fireEvent.click(screen.getByRole("button", { name: "Nuevo modelo" }));
  fireEvent.change(screen.getByLabelText("Código"), { target: { value: "ESC-DOC" } });
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Escritorio docente" } });
  fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "escritorio" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear modelo" }));
  await screen.findByText("Escritorio docente");
});

test("un código repetido muestra el error en español", async () => {
  await conModelos();
  montar("/modelos");
  await screen.findByText("Mesa CPU 650");
  fireEvent.click(screen.getByRole("button", { name: "Nuevo modelo" }));
  fireEvent.change(screen.getByLabelText("Código"), { target: { value: "MES-CPU-650" } });
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Otra" } });
  fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "mesa" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear modelo" }));
  await screen.findByText(/Ya existe un modelo con el código MES-CPU-650/);
});

test("las versiones de un modelo se ven con su estado", async () => {
  const deps = await conModelos();
  const [m] = await deps.db.select().from(modelo);
  await deps.db.insert(versionModelo).values({ modeloId: m!.id, numero: 1, estado: "validada" });
  montar("/modelos");
  await screen.findByText(/v1 · Validada/);
});
