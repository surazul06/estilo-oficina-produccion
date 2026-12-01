import { createClient } from "@libsql/client/web";
import { drizzle } from "drizzle-orm/libsql/web";
import * as schema from "./schema";
import type { Db } from "./cliente";

/**
 * Base de datos remota (Turso) para producción. Usa la variante «web» de libSQL: solo JavaScript, por HTTP,
 * sin el módulo nativo (que no viaja bien a una función serverless). Los archivos locales usan `cliente.ts`.
 */
export function crearDbRemota(url: string, authToken?: string): Db {
  if (!/^(libsql|https?|wss?):/.test(url)) throw new Error("TURSO_DATABASE_URL debe empezar con libsql:// (la dirección de tu base en Turso)");
  return drizzle(createClient({ url, authToken }), { schema }) as unknown as Db;
}
