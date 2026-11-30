import { test, expect } from "bun:test";
import { crearApp } from "./app";

test("GET /api/salud responde ok", async () => {
  const res = await crearApp().request("/api/salud");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});
