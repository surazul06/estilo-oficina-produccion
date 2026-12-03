import { test, expect } from "bun:test";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crearDbMemoria } from "./db/cliente";
import { crearAppPropia, servirPantalla } from "./servidor";

const SECRETO = "una-clave-larga-de-prueba-de-32-caracteres-o-mas";
const env = { BETTER_AUTH_SECRET: SECRETO, BETTER_AUTH_URL: "http://mac-oficina.local:3000", TURSO_DATABASE_URL: "file:datos/estilo.db" };

test("sin clave secreta o con una clave corta no arranca y dice qué falta", async () => {
  const db = await crearDbMemoria();
  expect(() => crearAppPropia({ ...env, BETTER_AUTH_SECRET: undefined }, { db })).toThrow("BETTER_AUTH_SECRET");
  expect(() => crearAppPropia({ ...env, BETTER_AUTH_SECRET: "corta" }, { db })).toThrow("BETTER_AUTH_SECRET");
  expect(() => crearAppPropia({ ...env, BETTER_AUTH_URL: undefined }, { db })).toThrow("BETTER_AUTH_URL");
});

test("el servidor propio solo trabaja con una base de archivo local, nunca remota", () => {
  expect(() => crearAppPropia({ ...env, TURSO_DATABASE_URL: "libsql://x.turso.io" })).toThrow("file:");
  expect(() => crearAppPropia({ ...env, TURSO_DATABASE_URL: undefined })).toThrow("TURSO_DATABASE_URL");
});

test("con la configuración completa responde /api/salud", async () => {
  const db = await crearDbMemoria();
  const app = crearAppPropia(env, { db });
  expect(await (await app.request("/api/salud")).json()).toEqual({ ok: true });
});

async function pantalla() {
  const dist = await mkdtemp(join(tmpdir(), "dist-"));
  await mkdir(join(dist, "assets"));
  await writeFile(join(dist, "index.html"), "<html>inicio</html>");
  await writeFile(join(dist, "assets", "app-abc.js"), "console.log(1)");
  await writeFile(join(tmpdir(), "secreto-fuera-de-dist.txt"), "no debe salir");
  const api = { fetch: async () => new Response(JSON.stringify({ desdeApi: true }), { headers: { "content-type": "application/json" } }) };
  return servirPantalla(api, dist);
}
const pedir = (f: (r: Request) => Promise<Response>, ruta: string) => f(new Request(`http://x${ruta}`));

test("la raíz y las rutas de la pantalla devuelven index.html, sin guardarlo en caché", async () => {
  const f = await pantalla();
  for (const ruta of ["/", "/proyectos/123", "/modelos"]) {
    const r = await pedir(f, ruta);
    expect(await r.text()).toBe("<html>inicio</html>");
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(r.headers.get("cache-control")).toBe("no-cache");
  }
});

test("los archivos compilados se sirven con caché larga", async () => {
  const f = await pantalla();
  const r = await pedir(f, "/assets/app-abc.js");
  expect(await r.text()).toBe("console.log(1)");
  expect(r.headers.get("cache-control")).toContain("immutable");
});

test("/api/* va a la API y no devuelve la pantalla", async () => {
  const f = await pantalla();
  expect(await (await pedir(f, "/api/lo-que-sea")).json()).toEqual({ desdeApi: true });
});

test("no se pueden leer archivos fuera de la carpeta de la pantalla", async () => {
  const f = await pantalla();
  for (const ruta of ["/../secreto-fuera-de-dist.txt", "/%2e%2e/secreto-fuera-de-dist.txt", "/assets/../../secreto-fuera-de-dist.txt"]) {
    const r = await pedir(f, ruta);
    expect(await r.text()).not.toContain("no debe salir");
  }
});
