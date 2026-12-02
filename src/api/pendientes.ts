import { eq } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { proyecto } from "../db/schema";
import { pendientesDe, type HechosProyecto } from "../domain/pendientes";
import type { RolSesion } from "../domain/tipos";
import type { AlmacenArchivos } from "./archivos";
import { calcularAvance } from "./avance";
import { calcularRequerimiento, cargarCalculo, comprometidoDeOtros } from "./calculo";
import type { Config } from "./tipos";

/** Lo que hay pendiente para un rol en todos los proyectos activos. */
export async function cargarPendientes(db: Db, almacen: AlmacenArchivos, config: Config, rol: RolSesion) {
  const activos = await db.select().from(proyecto).where(eq(proyecto.estado, "activo"));
  const hechos: HechosProyecto[] = [];
  for (const p of activos) {
    const avance = await calcularAvance(db, almacen, config, p.id);
    const { lineas } = calcularRequerimiento(await cargarCalculo(db, p.id), config, await comprometidoDeOtros(db, config, p.id));
    hechos.push({
      id: p.id, nombre: p.nombre, codigoOp: p.codigoOp, diasRestantes: avance.tiempo.diasRestantes, despachoCompleto: avance.despacho.completo,
      materialesConFaltante: lineas.filter((l) => (l.faltante ?? 0) > 0).length,
      materialesSinDatoStock: lineas.filter((l) => l.stock === null || l.stockDesactualizado).length,
      items: avance.items.map((i) => ({ id: i.itemId, estado: i.estado, porcentaje: i.porcentaje, cantidad: i.cantidad, despachadas: i.despachadas })),
    });
  }
  return pendientesDe(rol, hechos, config);
}
