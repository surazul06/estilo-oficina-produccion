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
