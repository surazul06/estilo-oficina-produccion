import type { Context } from "hono";
import type { Db } from "../db/cliente";
import type { RolSesion } from "../domain/tipos";
import type { AlmacenArchivos } from "./archivos";
import type { BuscadorFotos } from "./fotos-web";

export interface Config {
  liberacionActiva: boolean;
  diasStockVigente: number;
  /** Quien abre el enlace sin entrar queda como «visor» (solo lectura). Si es falso, se exige entrar. */
  accesoAbierto?: boolean;
}
export interface Usuario { id: string; rol: RolSesion }
export type ResolverUsuario = (c: Context) => Promise<Usuario | null>;
export type VariablesApp = { usuario: Usuario | null };

export interface Deps {
  db: Db;
  resolverUsuario: ResolverUsuario;
  config: Config;
  almacen: AlmacenArchivos;
  /** Búsqueda de fotos en internet para los materiales. Si falta, se usa Openverse. */
  fotos?: BuscadorFotos;
  /** Manejador de Better Auth montado en /api/auth/*. Opcional en pruebas que no lo necesitan. */
  autenticacion?: { handler: (req: Request) => Promise<Response> };
}
