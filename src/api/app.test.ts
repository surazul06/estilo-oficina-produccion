import { test, expect } from "bun:test";
import { crearApp } from "./app";
import { depsDePrueba } from "./prueba";

test("GET /api/salud responde ok", async () => {
  const res = await crearApp(await depsDePrueba()).request("/api/salud");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});
