import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { proyectoConItems } from "./fixturas";
import { entornoWeb, montar, respuesta, screen, usarDom } from "./prueba";

usarDom();

test("con el acceso abierto, el enlace se abre directo en el inicio, sin pedir entrar", async () => {
  const { deps } = await entornoWeb(null, { accesoAbierto: true });
  await proyectoConItems(deps);
  montar("/");
  await screen.findByRole("heading", { name: "Inicio" });
  expect(screen.getAllByRole("link", { name: /Proyectos/ }).length).toBeGreaterThan(1);
  expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
});

test("el visor se identifica como 'Solo lectura' y ofrece entrar para editar, no salir", async () => {
  await entornoWeb(null, { accesoAbierto: true });
  montar("/proyectos");
  await screen.findByText("Solo lectura");
  expect(screen.getByRole("button", { name: "Entrar para editar" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Salir" })).toBeNull();
});

test("el visor ve los materiales y modelos pero no tiene botones de crear ni editar", async () => {
  const { deps } = await entornoWeb(null, { accesoAbierto: true });
  await proyectoConItems(deps);
  montar("/proyectos");
  await screen.findByText("Equipamiento CETPRO");
  expect(screen.getByRole("link", { name: "Materiales" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Nuevo proyecto" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Checklists" })).toBeNull();
});

test("el visor abre la ficha de un ítem y no ve acciones de revisión ni controles de avance", async () => {
  const { deps } = await entornoWeb(null, { accesoAbierto: true });
  const f = await proyectoConItems(deps);
  montar(`/proyectos/${f.proyectoId}/items/${f.aprobado}`);
  await screen.findByRole("heading", { name: "Mesa CPU aula 1" });
  expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Liberar a Planta" })).toBeNull();
  expect(screen.queryByLabelText("Estado de melamina")).toBeNull();
});

test("'Entrar para editar' lleva al formulario de inicio de sesión y no rebota al visor", async () => {
  await entornoWeb(null, { accesoAbierto: true });
  montar("/proyectos");
  fireEvent.click(await screen.findByRole("button", { name: "Entrar para editar" }));
  await screen.findByLabelText("Correo");
  expect(screen.getByRole("button", { name: "Entrar" })).toBeTruthy();
});

test("con el acceso cerrado, el enlace sigue pidiendo entrar", async () => {
  await entornoWeb(null, { accesoAbierto: false });
  montar("/proyectos");
  await screen.findByRole("button", { name: "Entrar" });
  expect(screen.queryByText("Solo lectura")).toBeNull();
});

test("después de entrar con usuario, deja de ser visor y puede crear", async () => {
  let dentro = false;
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u === "/api/yo") return respuesta(dentro ? { id: "u1", rol: "ventas" } : { id: "visor", rol: "visor" });
    if (u === "/api/auth/sign-in/email") { dentro = true; return respuesta({}); }
    return respuesta([]);
  }) as unknown as typeof fetch;
  montar("/entrar");
  fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "ventas@demo.pe" } });
  fireEvent.change(screen.getByLabelText("Contraseña", { selector: "input" }), { target: { value: "demo1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByRole("button", { name: "Nuevo proyecto" });
  expect(screen.queryByText("Solo lectura")).toBeNull();
  await waitFor(() => expect(screen.getByRole("button", { name: "Salir" })).toBeTruthy());
});

test("al salir con el acceso abierto se vuelve al modo 'Solo lectura', no al formulario de entrada", async () => {
  let dentro = true;
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u === "/api/yo") return respuesta(dentro ? { id: "u1", rol: "ventas" } : { id: "visor", rol: "visor" });
    if (u === "/api/auth/sign-out") { dentro = false; return respuesta({}); }
    return respuesta([]);
  }) as unknown as typeof fetch;
  montar("/proyectos");
  fireEvent.click(await screen.findByRole("button", { name: "Salir" }));
  await screen.findByText("Solo lectura");
  expect(screen.queryByRole("button", { name: "Entrar", exact: true })).toBeNull();
  expect(screen.getByRole("heading", { name: "Proyectos" })).toBeTruthy();
});
