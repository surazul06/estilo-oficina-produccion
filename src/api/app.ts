import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { etag } from "hono/etag";
import { ErrorDominio } from "../domain/errores";
import { autenticar, requiereSesion } from "./auth-middleware";
import { cargarPendientes } from "./pendientes";
import { rutasArchivos } from "./rutas/archivos";
import { rutasChecklists } from "./rutas/checklists";
import { rutasDespachos } from "./rutas/despachos";
import { rutasItems } from "./rutas/items";
import { rutasMateriales } from "./rutas/materiales";
import { rutasModelos, rutasVersiones } from "./rutas/modelos";
import { rutasPedidos } from "./rutas/pedidos";
import { rutasPagos } from "./rutas/pagos";
import { rutasStock } from "./rutas/stock";
import { rutasResumen } from "./rutas/resumen";
import { rutasPrecios } from "./rutas/precios";
import { rutasProyectos } from "./rutas/proyectos";
import { rutasRequerimiento } from "./rutas/requerimiento";
import type { Deps, VariablesApp } from "./tipos";

export type { Deps, Config, Usuario } from "./tipos";

const conEtiqueta = etag();
/** Las consultas llevan una huella de su contenido: el navegador siempre pregunta, y si nada cambió recibe un 304 vacío en vez de todos los datos otra vez. */
const revalidar = createMiddleware(async (c, next) => {
  if (c.req.method !== "GET" || c.req.path.startsWith("/api/archivos/")) return next();
  const r = await conEtiqueta(c, next);
  if (c.res.ok || c.res.status === 304) c.header("cache-control", "private, no-cache");
  return r;
});

export function crearApp(deps: Deps): Hono<{ Variables: VariablesApp }> {
  const app = new Hono<{ Variables: VariablesApp }>();

  // Los errores de reglas de negocio se traducen a su código HTTP en un solo lugar.
  app.onError((e, c) => {
    if (e instanceof ErrorDominio) {
      const estado = { invalido: 400, prohibido: 403, conflicto: 409, no_encontrado: 404 }[e.codigo] as 400 | 403 | 404 | 409;
      return c.json({ error: e.message }, estado);
    }
    console.error(e);
    return c.json({ error: "Error interno" }, 500);
  });

  // Rutas públicas.
  app.get("/api/salud", (c) => c.json({ ok: true }));
  const auth = deps.autenticacion;
  if (auth) app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  // Desde aquí, todo conoce al usuario de la sesión.
  app.use("/api/*", revalidar);
  app.use("/api/*", autenticar(deps.resolverUsuario, deps.config.accesoAbierto));
  app.get("/api/yo", requiereSesion, (c) => c.json(c.get("usuario")));
  app.get("/api/pendientes", requiereSesion, async (c) => c.json(await cargarPendientes(deps.db, deps.almacen, deps.config, c.get("usuario")!.rol)));
  app.route("/api/materiales", rutasMateriales(deps));
  app.route("/api/modelos", rutasModelos(deps));
  app.route("/api/versiones", rutasVersiones(deps));
  if (deps.almacen.rutasLocales) app.route("/api/archivos/local", deps.almacen.rutasLocales);
  if (deps.almacen.rutasBlob) app.route("/api/archivos/blob", deps.almacen.rutasBlob);
  app.route("/api/archivos", rutasArchivos(deps));
  app.route("/api/checklists", rutasChecklists(deps));
  app.route("/api/proyectos", rutasProyectos(deps));
  app.route("/api/proyectos", rutasRequerimiento(deps));
  app.route("/api/items", rutasItems(deps));
  app.route("/api", rutasDespachos(deps));
  app.route("/api", rutasPedidos(deps));
  app.route("/api", rutasPrecios(deps));
  app.route("/api", rutasPagos(deps));
  app.route("/api", rutasResumen(deps));
  app.route("/api", rutasStock(deps));

  return app;
}
