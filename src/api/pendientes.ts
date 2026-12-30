import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { compra, lineaPedido, pedido, proyecto, recepcion } from "../db/schema";
import { agrupar } from "../domain/agrupar";
import { pendientesDe, type HechosPedido, type HechosProyecto } from "../domain/pendientes";
import type { RolSesion } from "../domain/tipos";
import type { AlmacenArchivos } from "./archivos";
import { calcularAvances } from "./avance";
import { resumenDeMateriales } from "./calculo";
import type { Config } from "./tipos";

/** Los pedidos de materiales con el estado de cada línea: lo pedido, lo comprado y lo recibido (sin anuladas). `proyectoActivo` es false si su proyecto está archivado. */
async function cargarPedidos(db: Db): Promise<HechosPedido[]> {
  const [filas, lineas, compradas, recibidas] = await Promise.all([
    db.select({ id: pedido.id, rol: pedido.rolSolicitante, proyectoId: pedido.proyectoId, proyecto: proyecto.nombre, estadoProyecto: proyecto.estado })
      .from(pedido).leftJoin(proyecto, eq(pedido.proyectoId, proyecto.id)).where(isNull(pedido.anuladoEn)).orderBy(pedido.creadoEn, pedido.id),
    db.select({ id: lineaPedido.id, pedidoId: lineaPedido.pedidoId, cantidad: lineaPedido.cantidad }).from(lineaPedido).where(isNull(lineaPedido.anuladoEn)),
    db.select({ lineaId: compra.lineaId, total: sql<number>`coalesce(sum(${compra.cantidad}), 0)` }).from(compra).where(isNull(compra.anuladaEn)).groupBy(compra.lineaId),
    db.select({ lineaId: compra.lineaId, total: sql<number>`coalesce(sum(${recepcion.cantidad}), 0)` })
      .from(recepcion).innerJoin(compra, eq(recepcion.compraId, compra.id)).where(and(isNull(recepcion.anuladaEn), isNull(compra.anuladaEn))).groupBy(compra.lineaId),
  ]);
  const lineasDe = agrupar(lineas, (l) => l.pedidoId);
  const [comprado, recibido] = [compradas, recibidas].map((x) => new Map(x.map((f) => [f.lineaId, Number(f.total)]))) as [Map<string, number>, Map<string, number>];
  return filas.map((f) => ({
    id: f.id, proyectoId: f.proyectoId, proyecto: f.proyecto, proyectoActivo: f.proyectoId === null || f.estadoProyecto === "activo", rolSolicitante: f.rol,
    lineas: (lineasDe.get(f.id) ?? []).map((l) => ({ pedido: l.cantidad, comprado: comprado.get(l.id) ?? 0, recibido: recibido.get(l.id) ?? 0 })),
  }));
}

/** Lo que hay pendiente para un rol en todos los proyectos activos. */
export async function cargarPendientes(db: Db, almacen: AlmacenArchivos, config: Config, rol: RolSesion) {
  const activos = await db.select().from(proyecto).where(eq(proyecto.estado, "activo"));
  const [avances, pedidos] = await Promise.all([calcularAvances(db, almacen, config, activos.map((p) => p.id)), cargarPedidos(db)]);
  const hechos = activos.map((p): HechosProyecto => {
    const avance = avances.get(p.id)!;
    return {
      id: p.id, nombre: p.nombre, codigoOp: p.codigoOp, diasRestantes: avance.tiempo.diasRestantes, despachoCompleto: avance.despacho.completo,
      ...resumenDeMateriales(avance.requerimiento.lineas),
      items: avance.items.map((i) => ({ id: i.itemId, estado: i.estado, porcentaje: i.porcentaje, cantidad: i.cantidad, despachadas: i.despachadas })),
    };
  });
  return pendientesDe(rol, hechos, config, pedidos);
}
