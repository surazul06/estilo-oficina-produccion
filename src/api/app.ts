import { Hono } from "hono";

export function crearApp(): Hono {
  const app = new Hono();
  app.get("/api/salud", (c) => c.json({ ok: true }));
  return app;
}
