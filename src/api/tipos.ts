import type { Context } from "hono";
import type { Db } from "../db/cliente";
import type { Rol } from "../domain/tipos";

export interface Config { liberacionActiva: boolean; diasStockVigente: number }
export interface Usuario { id: string; rol: Rol }
export type ResolverUsuario = (c: Context) => Promise<Usuario | null>;
export type VariablesApp = { usuario: Usuario | null };

export interface Deps {
  db: Db;
  resolverUsuario: ResolverUsuario;
  config: Config;
  /** Manejador de Better Auth montado en /api/auth/*. Opcional en pruebas que no lo necesitan. */
  autenticacion?: { handler: (req: Request) => Promise<Response> };
}
