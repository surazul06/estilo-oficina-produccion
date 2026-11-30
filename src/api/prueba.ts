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
