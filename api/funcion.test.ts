import { test, expect } from "bun:test";
import { createServer, type Server } from "node:http";
import { readdirSync, readFileSync } from "node:fs";
import { huellaDelCodigo } from "../scripts/empacar";

/** Levanta la función EMPAQUETADA (api/index.mjs, la que ejecuta Vercel) en un servidor de Node de verdad. */
async function levantar(env: Record<string, string | undefined>) {
  const guardado = { ...process.env };
  for (const k of ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN", "ACCESO_ABIERTO", "BLOB_READ_WRITE_TOKEN", "VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"]) delete process.env[k];
  Object.assign(process.env, env);
  // Un módulo nuevo por prueba: la función guarda la aplicación armada la primera vez que se usa.
  const modulo = (await import(`./index.mjs?v=${Math.random()}`)) as { default: (a: unknown, b: unknown) => Promise<void> };
  const servidor: Server = createServer((req, res) => void modulo.default(req, res));
  await new Promise<void>((ok) => servidor.listen(0, ok));
  const puerto = (servidor.address() as { port: number }).port;
  return { url: `http://localhost:${puerto}`, cerrar: () => { servidor.close(); process.env = guardado as never; } };
}
const ENTORNO = { BETTER_AUTH_SECRET: "s".repeat(40), BETTER_AUTH_URL: "https://estilo-oficina.vercel.app", TURSO_DATABASE_URL: "libsql://prueba-usuario.turso.io", TURSO_AUTH_TOKEN: "token-de-prueba" };

test("el paquete subido corresponde al código actual (si falla: bun run empacar y subir api/)", () => {
  // La huella va DENTRO de api/index.mjs (lo que de verdad se publica), no en un archivo aparte que se pueda actualizar sin reempacar.
  const primera = readFileSync("api/index.mjs", "utf8").split("\n", 1)[0]!;
  expect(primera).toBe(`// huella: ${huellaDelCodigo()}`);
});

test("lo único que Vercel debe tomar como función en api/ es index.mjs: lo demás va en .vercelignore", () => {
  const ignorados = new Set(readFileSync(".vercelignore", "utf8").split("\n").map((l) => l.trim()));
  const sobrantes = readdirSync("api").filter((n) => n !== "index.mjs" && !n.startsWith(".") && !ignorados.has(`api/${n}`));
  expect(sobrantes).toEqual([]);
});

test("la función empaquetada responde /api/salud por HTTP", async () => {
  const s = await levantar(ENTORNO);
  try {
    const r = await fetch(`${s.url}/api/salud`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
  } finally { s.cerrar(); }
});

test("si falta una variable de entorno, la respuesta dice cuál (no una pantalla en blanco)", async () => {
  const s = await levantar({ ...ENTORNO, BETTER_AUTH_SECRET: undefined });
  try {
    const r = await fetch(`${s.url}/api/salud`);
    expect(r.status).toBe(500);
    expect(((await r.json()) as { error: string }).error).toMatch(/Configuración incompleta: Falta BETTER_AUTH_SECRET/);
  } finally { s.cerrar(); }
});

test("un pedido sin sesión a una ruta de cambios responde 401 con un mensaje, no se cuelga", async () => {
  const s = await levantar(ENTORNO);
  try {
    const r = await fetch(`${s.url}/api/proyectos`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nombre: "x" }) });
    expect(r.status).toBe(401);
    expect(((await r.json()) as { error: string }).error).toMatch(/Entra con tu usuario/);
  } finally { s.cerrar(); }
});

test("con el acceso cerrado, leer sin sesión también da 401", async () => {
  const s = await levantar({ ...ENTORNO, ACCESO_ABIERTO: "false" });
  try {
    expect((await fetch(`${s.url}/api/yo`)).status).toBe(401);
  } finally { s.cerrar(); }
});
