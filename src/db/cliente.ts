import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";

export type Db = LibSQLDatabase<typeof schema>;

const CARPETA_MIGRACIONES = new URL("./migraciones", import.meta.url).pathname;

/** Mismo driver (libSQL) en desarrollo y producción: `file:local.db` o `libsql://...`. */
export function crearDb(url: string, authToken?: string): Db {
  const cliente = createClient({ url, authToken });
  void cliente.execute("PRAGMA foreign_keys = ON");
  return drizzle(cliente, { schema });
}

export const migrarDb = (db: Db) => migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });

export async function crearDbMemoria(): Promise<Db> {
  const cliente = createClient({ url: ":memory:" });
  await cliente.execute("PRAGMA foreign_keys = ON");
  const db = drizzle(cliente, { schema });
  await migrarDb(db);
  return db;
}
