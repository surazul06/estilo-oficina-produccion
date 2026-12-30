// Utilidades solo para pruebas: dependencias en memoria y un usuario falso leído del encabezado x-rol.
import { crearDbMemoria } from "../db/cliente";
import { usuario } from "../db/schema";
import { ROLES, type Rol } from "../domain/tipos";
import { almacenFalso } from "./archivos";
import type { Deps } from "./tipos";

export async function depsDePrueba(sobrescribir: Partial<Deps> = {}): Promise<Deps> {
  const db = await crearDbMemoria();
  // Un usuario real por rol, para que las claves foráneas (validadaPor, registradoPor...) se cumplan.
  await db.insert(usuario).values(ROLES.map((rol) => ({ id: `usuario-${rol}`, nombre: rol, correo: `${rol}@prueba.pe`, rol })));
  return {
    db,
    resolverUsuario: async (c) => {
      const rol = c.req.header("x-rol") as Rol | undefined;
      return rol ? { id: `usuario-${rol}`, rol } : null;
    },
    config: { liberacionActiva: false, diasStockVigente: 30 },
    almacen: almacenFalso(),
    ...sobrescribir,
  };
}

/** Opciones de petición JSON para app.request(). */
export const json = (rol: string | null, cuerpo?: unknown, metodo = "POST") => ({
  method: metodo,
  headers: { "content-type": "application/json", ...(rol ? { "x-rol": rol } : {}) },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});

/** Cuántas consultas a la base hace `f`. Sirve para comprobar que una ruta no consulta una vez por cada registro. */
export async function contarConsultas(db: Deps["db"], f: () => Promise<unknown>): Promise<number> {
  const cliente = (db as unknown as { $client: { execute: (...a: unknown[]) => unknown } }).$client;
  const original = cliente.execute;
  let n = 0;
  cliente.execute = function (this: unknown, ...a: unknown[]) { n++; return original.apply(this, a); };
  try { await f(); } finally { cliente.execute = original; }
  return n;
}

/** Cuántas consultas llega a haber en vuelo a la vez durante `f`. Con 1, la ruta espera cada una antes de lanzar la siguiente. */
export async function consultasALaVez(db: Deps["db"], f: () => Promise<unknown>): Promise<number> {
  const cliente = (db as unknown as { $client: { execute: (...a: unknown[]) => Promise<unknown> } }).$client;
  const original = cliente.execute;
  let ahora = 0, mayor = 0;
  cliente.execute = async function (this: unknown, ...a: unknown[]) {
    mayor = Math.max(mayor, ++ahora);
    try { return await original.apply(this, a); } finally { ahora--; }
  };
  try { await f(); } finally { cliente.execute = original; }
  return mayor;
}
