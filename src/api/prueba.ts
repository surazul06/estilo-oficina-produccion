// Utilidades solo para pruebas: dependencias en memoria y un usuario falso leído del encabezado x-rol.
import { crearDbMemoria } from "../db/cliente";
import type { Deps } from "./tipos";
import type { Rol } from "../domain/tipos";

export async function depsDePrueba(sobrescribir: Partial<Deps> = {}): Promise<Deps> {
  return {
    db: await crearDbMemoria(),
    resolverUsuario: async (c) => {
      const rol = c.req.header("x-rol") as Rol | undefined;
      return rol ? { id: `usuario-${rol}`, rol } : null;
    },
    config: { liberacionActiva: false, diasStockVigente: 30 },
    ...sobrescribir,
  };
}
