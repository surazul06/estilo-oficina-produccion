// Uso: bun run respaldo   →   copia la base y los archivos a ~/Respaldos-EstiloOficina/AAAA-MM-DD_HHMM (guarda los últimos 14).
// Variables (.env): TURSO_DATABASE_URL=file:…; opcionales: ARCHIVOS_DIR, RESPALDO_DIR, RESPALDOS_A_CONSERVAR
import { homedir } from "node:os";
import { join } from "node:path";
import { respaldar } from "../src/respaldo";

const env = process.env;
const url = env.TURSO_DATABASE_URL ?? "";
if (!url) { console.error("Falta TURSO_DATABASE_URL en el archivo .env"); process.exit(1); }
try {
  const carpeta = await respaldar({
    url,
    dirArchivos: env.ARCHIVOS_DIR ?? "datos/archivos",
    destino: env.RESPALDO_DIR ?? join(homedir(), "Respaldos-EstiloOficina"),
    conservar: Number(env.RESPALDOS_A_CONSERVAR ?? 14),
  });
  console.log(`Respaldo listo: ${carpeta}`);
} catch (e) {
  console.error(`No se pudo hacer el respaldo: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
