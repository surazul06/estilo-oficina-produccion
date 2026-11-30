import type { MiddlewareHandler } from "hono";
import { puede, type Accion } from "../domain/permisos";
import type { ResolverUsuario, VariablesApp } from "./tipos";

type Mw = MiddlewareHandler<{ Variables: VariablesApp }>;

export const autenticar = (resolver: ResolverUsuario): Mw => async (c, next) => {
  c.set("usuario", await resolver(c));
  await next();
};

export const requiereSesion: Mw = async (c, next) => {
  if (!c.get("usuario")) return c.json({ error: "Inicia sesión para continuar" }, 401);
  await next();
};

export const guardia = (accion: Accion): Mw => async (c, next) => {
  const u = c.get("usuario");
  if (!u) return c.json({ error: "Inicia sesión para continuar" }, 401);
  if (!puede(u.rol, accion)) return c.json({ error: "No tienes permiso para hacer esto" }, 403);
  await next();
};
