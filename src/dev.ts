// Servidor de desarrollo: bun run dev  →  http://localhost:3000 (cambia el puerto con PORT)
import { crearApp } from "./api/app";
import { crearAuth, resolverUsuarioDeAuth } from "./api/auth";
import { almacenLocal } from "./api/archivos";
import { SECRETO_DESARROLLO } from "./api/secreto-dev";
import { crearDb, migrarDb } from "./db/cliente";

const db = crearDb(process.env.TURSO_DATABASE_URL ?? "file:local.db", process.env.TURSO_AUTH_TOKEN);
await migrarDb(db);
const auth = crearAuth(db, {
  secret: process.env.BETTER_AUTH_SECRET ?? SECRETO_DESARROLLO,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  origenesConfiables: ["http://localhost:5173"], // Vite (bun run web)
});
const app = crearApp({
  db,
  almacen: almacenLocal("datos/archivos"),
  autenticacion: auth,
  resolverUsuario: resolverUsuarioDeAuth(auth),
  config: { liberacionActiva: process.env.LIBERACION_ACTIVA === "true", diasStockVigente: Number(process.env.STOCK_VIGENTE_DIAS ?? 30), accesoAbierto: process.env.ACCESO_ABIERTO !== "false" },
});

const puerto = Number(process.env.PORT ?? 3000);
console.log(`API en http://localhost:${puerto} · base de datos: ${process.env.TURSO_DATABASE_URL ?? "file:local.db"}`);

export default { port: puerto, fetch: app.fetch };
