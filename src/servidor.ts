import { join, resolve, sep } from "node:path";
import { crearApp } from "./api/app";
import { almacenLocal } from "./api/archivos";
import { buscadorDeEntorno } from "./api/fotos-web";
import { crearAuth, resolverUsuarioDeAuth } from "./api/auth";
import type { Db } from "./db/cliente";
import { crearDb } from "./db/cliente";

type Entorno = Record<string, string | undefined>;

/**
 * Arma la aplicación para el servidor propio (una Mac de la oficina): base de datos en un archivo local
 * y archivos en disco. Si falta algo imprescindible lanza un error que dice qué variable falta.
 */
export function crearAppPropia(env: Entorno, opciones: { db?: Db; origenesLocales?: string[] } = {}) {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Falta BETTER_AUTH_SECRET (una clave larga y secreta, de 32 caracteres o más)");
  if (!env.BETTER_AUTH_URL) throw new Error("Falta BETTER_AUTH_URL (la dirección con la que se abre la plataforma, por ejemplo http://mac-oficina.local:3000)");
  const url = env.TURSO_DATABASE_URL;
  if (!url) throw new Error("Falta TURSO_DATABASE_URL (en el servidor propio es la ruta del archivo: file:datos/estilo.db)");
  if (!url.startsWith("file:")) throw new Error("El servidor propio trabaja con un archivo local: TURSO_DATABASE_URL debe empezar con file:");

  const db = opciones.db ?? crearDb(url);
  const baseURL = new URL(env.BETTER_AUTH_URL).origin;
  const origenes = [...new Set([
    baseURL,
    ...(opciones.origenesLocales ?? []),
    ...(env.ORIGENES_EXTRA ?? "").split(",").map((s) => s.trim()).filter(Boolean).map((h) => new URL(h).origin),
  ])];

  const auth = crearAuth(db, { secret, baseURL, origenesConfiables: origenes });
  return crearApp({
    db,
    almacen: almacenLocal(env.ARCHIVOS_DIR ?? "datos/archivos"),
    fotos: buscadorDeEntorno(env),
    autenticacion: auth,
    resolverUsuario: resolverUsuarioDeAuth(auth),
    config: {
      liberacionActiva: env.LIBERACION_ACTIVA === "true",
      diasStockVigente: Number(env.STOCK_VIGENTE_DIAS ?? 30),
      accesoAbierto: env.ACCESO_ABIERTO !== "false",
    },
  });
}

/**
 * Un solo puerto para todo: /api/* va a la API; lo demás es la pantalla ya compilada (`dist`).
 * Cualquier ruta que no sea un archivo devuelve index.html (la pantalla maneja sus propias rutas).
 */
export function servirPantalla(api: { fetch: (req: Request) => Response | Promise<Response> }, dist: string) {
  const raiz = resolve(dist);
  const inicio = () => new Response(Bun.file(join(raiz, "index.html")), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });

  return async (req: Request): Promise<Response> => {
    let ruta: string;
    try { ruta = decodeURIComponent(new URL(req.url).pathname); } catch { return inicio(); }
    if (ruta.startsWith("/api/")) return api.fetch(req);

    const archivo = resolve(join(raiz, ruta));
    if (ruta !== "/" && archivo.startsWith(raiz + sep) && (await Bun.file(archivo).exists())) {
      // Los archivos de /assets/ llevan un código en el nombre: si cambian, cambia el nombre, así que se pueden guardar mucho tiempo.
      const cache = ruta.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache";
      return new Response(Bun.file(archivo), { headers: { "cache-control": cache } });
    }
    return inicio();
  };
}
