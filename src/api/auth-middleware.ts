import type { MiddlewareHandler } from "hono";
import { puede, type Accion } from "../domain/permisos";
import type { ResolverUsuario, VariablesApp } from "./tipos";

type Mw = MiddlewareHandler<{ Variables: VariablesApp }>;

const LECTURA = ["GET", "HEAD", "OPTIONS"];

export const autenticar = (resolver: ResolverUsuario, accesoAbierto = false): Mw => async (c, next) => {
  const u = await resolver(c);
  if (!u && accesoAbierto) {
    // Sin sesión y con acceso abierto: solo lectura. Cualquier cambio exige entrar con usuario.
    if (!LECTURA.includes(c.req.method)) return c.json({ error: "Entra con tu usuario para hacer cambios" }, 401);
    c.set("usuario", { id: "visor", rol: "visor" });
  } else {
    c.set("usuario", u);
  }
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
