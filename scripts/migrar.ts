// Uso: bun run migrar   →   deja la base de datos (Turso) con las tablas al día. Se puede repetir sin problema.
// Variables: TURSO_DATABASE_URL, TURSO_AUTH_TOKEN (en el archivo .env)
import { crearDb, migrarDb } from "../src/db/cliente";

const url = process.env.TURSO_DATABASE_URL;
if (!url) { console.error("Falta TURSO_DATABASE_URL en el archivo .env"); process.exit(1); }
await migrarDb(crearDb(url, process.env.TURSO_AUTH_TOKEN));
console.log("Base de datos al día.");
