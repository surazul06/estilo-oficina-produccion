import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { compra, lineaPedido, pedido, proyecto, recepcion } from "../db/schema";
import { pendientesDe, type HechosPedido, type HechosProyecto } from "../domain/pendientes";
import type { RolSesion } from "../domain/tipos";
import type { AlmacenArchivos } from "./archivos";
import { calcularAvance } from "./avance";
import { calcularRequerimiento, cargarCalculo, comprometidoDeOtros } from "./calculo";
import type { Config } from "./tipos";

/** Los pedidos de materiales con el estado de cada línea: lo pedido, lo comprado y lo recibido (sin anuladas). `proyectoActivo` es false si su proyecto está archivado. */
async function cargarPedidos(db: Db): Promise<HechosPedido[]> {
  const filas = await db.select({ id: pedido.id, rol: pedido.rolSolicitante, proyectoId: pedido.proyectoId, proyecto: proyecto.nombre, estadoProyecto: proyecto.estado })
    .from(pedido).leftJoin(proyecto, eq(pedido.proyectoId, proyecto.id)).where(isNull(pedido.anuladoEn)).orderBy(pedido.creadoEn, pedido.id);
  const lineas = await db.select({ id: lineaPedido.id, pedidoId: lineaPedido.pedidoId, cantidad: lineaPedido.cantidad }).from(lineaPedido).where(isNull(lineaPedido.anuladoEn));
  const compradas = new Map((await db.select({ lineaId: compra.lineaId, total: sql<number>`coalesce(sum(${compra.cantidad}), 0)` }).from(compra).where(isNull(compra.anuladaEn)).groupBy(compra.lineaId)).map((f) => [f.lineaId, Number(f.total)]));
  const recibidas = new Map((await db.select({ lineaId: compra.lineaId, total: sql<number>`coalesce(sum(${recepcion.cantidad}), 0)` })
    .from(recepcion).innerJoin(compra, eq(recepcion.compraId, compra.id)).where(and(isNull(recepcion.anuladaEn), isNull(compra.anuladaEn))).groupBy(compra.lineaId)).map((f) => [f.lineaId, Number(f.total)]));
  return filas.map((f) => ({
    id: f.id, proyectoId: f.proyectoId, proyecto: f.proyecto, proyectoActivo: f.proyectoId === null || f.estadoProyecto === "activo", rolSolicitante: f.rol,
    lineas: lineas.filter((l) => l.pedidoId === f.id).map((l) => ({ pedido: l.cantidad, comprado: compradas.get(l.id) ?? 0, recibido: recibidas.get(l.id) ?? 0 })),
  }));
}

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
  return pendientesDe(rol, hechos, config, await cargarPedidos(db));
}
