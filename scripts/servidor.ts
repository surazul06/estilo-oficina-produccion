// Uso: bun run servidor   →   plataforma completa (pantalla + API) con base y archivos en esta computadora.
// Variables (archivo .env): TURSO_DATABASE_URL=file:datos/estilo.db, BETTER_AUTH_SECRET, BETTER_AUTH_URL; opcionales: PORT, ORIGENES_EXTRA, ACCESO_ABIERTO
import { existsSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { hostname, networkInterfaces } from "node:os";
import { dirname, resolve } from "node:path";
import { crearDb, migrarDb } from "../src/db/cliente";
import { crearAppPropia, servirPantalla } from "../src/servidor";

const env = process.env;
const puerto = Number(env.PORT ?? 3000);
const url = env.TURSO_DATABASE_URL ?? "";

// Direcciones con las que se puede abrir desde otras computadoras y celulares de la misma red.
const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i!.address);
const nombres = [...new Set([hostname(), hostname().replace(/\.local$/, "")])];
const origenesLocales = [`http://localhost:${puerto}`, ...ips.map((ip) => `http://${ip}:${puerto}`), ...nombres.map((n) => `http://${n}:${puerto}`)];

let app: ReturnType<typeof crearAppPropia>;
try {
  if (url.startsWith("file:")) mkdirSync(dirname(resolve(url.slice(5))), { recursive: true });
  const db = crearDb(url);
  await migrarDb(db); // deja las tablas al día en cada arranque (se puede repetir sin problema)
  app = crearAppPropia(env, { db, origenesLocales });
} catch (e) {
  console.error(`No se pudo iniciar: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}

const dist = resolve("dist");
if (!existsSync(resolve(dist, "index.html"))) {
  console.log("Preparando la pantalla (solo la primera vez)…");
  const { build } = await import("vite");
  await build({ configFile: "vite.config.ts", logLevel: "error" });
}

const servidor = Bun.serve({ port: puerto, hostname: "0.0.0.0", fetch: servirPantalla(app, dist) });
console.log(`Plataforma lista en el puerto ${servidor.port}.`);
console.log(`  En esta Mac:      http://localhost:${puerto}`);
for (const n of nombres.slice(0, 1)) console.log(`  Otras máquinas:   http://${n}:${puerto}`);
for (const ip of ips) console.log(`  Por dirección IP: http://${ip}:${puerto}`);

const apagar = () => { servidor.stop(true); process.exit(0); };
process.on("SIGINT", apagar);
process.on("SIGTERM", apagar);
