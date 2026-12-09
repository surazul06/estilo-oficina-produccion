import { test, expect } from "bun:test";
import { z } from "zod";
import { api, ErrorApi } from "./api";
import { respuesta, usarDom } from "./prueba";

usarDom();

test("api devuelve el JSON de una respuesta correcta", async () => {
  globalThis.fetch = (async () => respuesta({ ok: true })) as unknown as typeof fetch;
  expect(await api("/api/salud")).toEqual({ ok: true });
});

test("api lanza ErrorApi con el mensaje del servidor en un 403", async () => {
  globalThis.fetch = (async () => respuesta({ error: "No tienes permiso para hacer esto" }, 403)) as unknown as typeof fetch;
  await expect(api("/api/materiales")).rejects.toMatchObject({ status: 403, mensaje: "No tienes permiso para hacer esto" });
});

test("un error sin cuerpo JSON usa un mensaje en español según el estado", async () => {
  globalThis.fetch = (async () => new Response("<html>boom</html>", { status: 500 })) as unknown as typeof fetch;
  const e = (await api("/api/x").catch((x: unknown) => x)) as ErrorApi;
  expect(e).toBeInstanceOf(ErrorApi);
  expect(e.mensaje).toContain("servidor");
});

test("sin conexión lanza ErrorApi con un mensaje claro", async () => {
  globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
  await expect(api("/api/x")).rejects.toMatchObject({ status: 0, mensaje: expect.stringContaining("conexión") });
});

test("api valida la respuesta con el esquema y falla si no coincide", async () => {
  globalThis.fetch = (async () => respuesta({ ok: "si" })) as unknown as typeof fetch;
  await expect(api("/api/x", { esquema: z.object({ ok: z.boolean() }) })).rejects.toMatchObject({ mensaje: "Respuesta inesperada del servidor" });
});

test("api manda el cuerpo como JSON y usa el método pedido", async () => {
  let visto: { metodo?: string; cuerpo?: string; tipo?: string | null } = {};
  globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
    visto = { metodo: init?.method, cuerpo: String(init?.body), tipo: new Headers(init?.headers).get("content-type") };
    return respuesta({});
  }) as unknown as typeof fetch;
  await api("/api/x", { method: "PUT", body: JSON.stringify({ a: 1 }) });
  expect(visto).toEqual({ metodo: "PUT", cuerpo: '{"a":1}', tipo: "application/json" });
});

test("una respuesta correcta que no es JSON (una página HTML, por ejemplo) es un error, no un dato", async () => {
  globalThis.fetch = (async () => new Response("<html>login</html>", { status: 200 })) as unknown as typeof fetch;
  await expect(api("/api/x")).rejects.toMatchObject({ mensaje: "Respuesta inesperada del servidor" });
});

test("un 204 sin cuerpo sigue siendo válido", async () => {
  globalThis.fetch = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
  expect(await api("/api/x")).toBeNull();
});

test("en un error del servidor (5xx) no se muestra el texto interno, aunque venga en el cuerpo", async () => {
  globalThis.fetch = (async () => respuesta({ error: "SQLITE_ERROR: no such table: x" }, 500)) as unknown as typeof fetch;
  const e = (await api("/api/x").catch((x: unknown) => x)) as ErrorApi;
  expect(e.mensaje).not.toContain("SQLITE");
  expect(e.mensaje).toContain("servidor");
});

test("en un error de negocio (4xx) sí se muestra el texto del servidor", async () => {
  globalThis.fetch = (async () => respuesta({ error: "Ese código ya existe" }, 409)) as unknown as typeof fetch;
  await expect(api("/api/x")).rejects.toMatchObject({ status: 409, mensaje: "Ese código ya existe" });
});
