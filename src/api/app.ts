import { Hono } from "hono";
import { autenticar, requiereSesion } from "./auth-middleware";
import type { Deps, VariablesApp } from "./tipos";

export type { Deps, Config, Usuario } from "./tipos";

export function crearApp(deps: Deps): Hono<{ Variables: VariablesApp }> {
  const app = new Hono<{ Variables: VariablesApp }>();

  // Rutas públicas.
  app.get("/api/salud", (c) => c.json({ ok: true }));
  const auth = deps.autenticacion;
  if (auth) app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  // Desde aquí, todo conoce al usuario de la sesión.
  app.use("/api/*", autenticar(deps.resolverUsuario));
  app.get("/api/yo", requiereSesion, (c) => c.json(c.get("usuario")));

  return app;
}
