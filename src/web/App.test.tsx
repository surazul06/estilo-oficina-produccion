import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { entornoWeb, montar, respuesta, screen, usarDom } from "./prueba";

usarDom();

test("sin sesión, abrir /proyectos/p1 muestra la entrada y recuerda el destino", async () => {
  await entornoWeb(null);
  montar("/proyectos/p1");
  await screen.findByRole("button", { name: "Entrar" });
  expect(sessionStorage.getItem("destino")).toBe("/proyectos/p1");
});

test("el menú de ventas no muestra Almacén ni Checklists", async () => {
  await entornoWeb("ventas");
  montar("/proyectos");
  await screen.findAllByRole("link", { name: "Proyectos" });
  expect(screen.queryByRole("link", { name: "Almacén" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Checklists" })).toBeNull();
  expect(screen.getAllByRole("link", { name: "Modelos" }).length).toBe(1); // la pestaña dentro de Proyectos; ya no hay menú aparte
});

test("el menú de diseño muestra Almacén y Checklists", async () => {
  await entornoWeb("diseno");
  montar("/proyectos");
  await screen.findByRole("link", { name: "Almacén" });
  expect(screen.getByRole("link", { name: "Checklists" })).toBeTruthy();
});

test("el menú muestra el rol de quien tiene la sesión", async () => {
  await entornoWeb("gerencia");
  montar("/proyectos");
  await screen.findByText("Gerencia");
});

function conLogin(correcta: boolean) {
  let dentro = false;
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    if (u === "/api/yo") return dentro ? respuesta({ id: "u1", rol: "diseno" }) : respuesta({ error: "Inicia sesión" }, 401);
    if (u === "/api/auth/sign-in/email") {
      if (!correcta) return respuesta({ message: "Invalid email or password" }, 401);
      expect(JSON.parse(String(init?.body))).toEqual({ email: "bruno@x.pe", password: "clave-larga-123" });
      dentro = true;
      return respuesta({});
    }
    if (u === "/api/auth/sign-out") { dentro = false; return respuesta({}); }
    return respuesta([]);
  }) as typeof fetch;
}

test("entrar con correo y contraseña lleva al destino recordado", async () => {
  conLogin(true);
  montar("/materiales");
  fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "bruno@x.pe" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "clave-larga-123" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByRole("heading", { name: "Almacén" });
  expect(sessionStorage.getItem("destino")).toBeNull();
});

test("una contraseña equivocada muestra el mensaje y no entra", async () => {
  conLogin(false);
  montar("/proyectos");
  fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "bruno@x.pe" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "mala" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByText("Correo o contraseña incorrectos");
  expect(screen.queryByRole("link", { name: "Proyectos" })).toBeNull();
});

test("salir vuelve a la pantalla de entrada", async () => {
  conLogin(true);
  montar("/proyectos");
  fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "bruno@x.pe" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "clave-larga-123" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  fireEvent.click(await screen.findByRole("button", { name: "Salir" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Entrar" })).toBeTruthy());
});

test("una ruta que no existe muestra un aviso en español", async () => {
  await entornoWeb("ventas");
  montar("/no-existe");
  await screen.findByText("Esta página no existe");
});

function loginRechazado(estado: number) {
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u === "/api/yo") return respuesta({ error: "Inicia sesión" }, 401);
    if (u === "/api/auth/sign-in/email") return respuesta({ message: "Invalid origin", code: "INVALID_ORIGIN" }, estado);
    return respuesta([]);
  }) as unknown as typeof fetch;
}
async function intentarEntrar() {
  montar("/proyectos");
  fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "diseno@demo.pe" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "demo-12345" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

test("si el servidor rechaza el origen (403) no se acusa a la contraseña", async () => {
  loginRechazado(403);
  await intentarEntrar();
  await screen.findByText(/no acepta el inicio de sesión desde esta dirección/);
  expect(screen.queryByText("Correo o contraseña incorrectos")).toBeNull();
});

test("si el servidor falla (500) se dice que es un problema del servidor, no de la contraseña", async () => {
  loginRechazado(500);
  await intentarEntrar();
  await screen.findByText(/servidor/i);
  expect(screen.queryByText("Correo o contraseña incorrectos")).toBeNull();
});

test("la contraseña se puede mostrar para ver lo que se escribe", async () => {
  await entornoWeb(null);
  montar("/entrar");
  const campo = (await screen.findByLabelText("Contraseña")) as HTMLInputElement;
  expect(campo.type).toBe("password");
  fireEvent.click(screen.getByLabelText("Mostrar contraseña"));
  expect(campo.type).toBe("text");
  fireEvent.click(screen.getByLabelText("Mostrar contraseña"));
  expect(campo.type).toBe("password");
});

test("si el servidor no cierra la sesión, se avisa y no se finge que se salió", async () => {
  conLogin(true);
  const normal = globalThis.fetch;
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) =>
    String(url) === "/api/auth/sign-out" ? respuesta({ error: "boom" }, 500) : normal(url, init)) as typeof fetch;
  montar("/proyectos");
  fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "bruno@x.pe" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "clave-larga-123" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  fireEvent.click(await screen.findByRole("button", { name: "Salir" }));
  await screen.findByText(/No se pudo cerrar la sesión/);
  expect(screen.getByRole("button", { name: "Salir" })).toBeTruthy();
});

test("los pendientes se piden una sola vez al abrir y una al cambiar de pantalla, aunque los usen el menú y la página", async () => {
  await entornoWeb("compras");
  const normal = globalThis.fetch;
  let pedidos = 0;
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url) === "/api/pendientes") pedidos++;
    return normal(url, init);
  }) as typeof fetch;
  montar("/");
  await screen.findByRole("heading", { name: "Inicio" });
  await new Promise((r) => setTimeout(r, 50));
  expect(pedidos).toBe(1);
  fireEvent.click(screen.getAllByRole("link", { name: /^Pendientes/ })[0]!);
  await screen.findByText("No tienes nada pendiente. Todo al día.");
  await new Promise((r) => setTimeout(r, 50));
  expect(pedidos).toBe(2);
});
