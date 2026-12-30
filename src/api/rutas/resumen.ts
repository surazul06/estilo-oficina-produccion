import { Hono } from "hono";
import { and, eq, isNull, sql } from "drizzle-orm";
import { compra, comprobante, comprobanteCompra, lineaPedido, pago, pedido, proveedor, proyecto, recepcion } from "../../db/schema";
import { estadoPago, redondear2, totalCompra } from "../../domain/pagos";
import { agrupar } from "../../domain/agrupar";
import { estadoLinea, estadoPedido } from "../../domain/pedidos";
import { guardia } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";

/** Vista general de Compras para el administrador: todo sale de los mismos datos, sin tablas aparte. */
export function rutasResumen({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.get("/resumen-compras", guardia("resumen.ver"), async (c) => {
    const [pedidos, lineas, compras, filasRecibidas, filasPagadas, filasConComprobante, porEstado] = await Promise.all([
      db.select({ id: pedido.id, proyectoId: pedido.proyectoId, proyecto: proyecto.nombre, anuladoEn: pedido.anuladoEn })
        .from(pedido).leftJoin(proyecto, eq(pedido.proyectoId, proyecto.id)),
      db.select({ id: lineaPedido.id, pedidoId: lineaPedido.pedidoId, cantidad: lineaPedido.cantidad }).from(lineaPedido).where(isNull(lineaPedido.anuladoEn)),
      db.select({ id: compra.id, lineaId: compra.lineaId, pedidoId: lineaPedido.pedidoId, proveedor: proveedor.nombre, cantidad: compra.cantidad, precio: compra.precioUnitario, igv: compra.incluyeIgv })
        .from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id)).innerJoin(proveedor, eq(compra.proveedorId, proveedor.id)).where(isNull(compra.anuladaEn)),
      db.select({ compraId: recepcion.compraId, total: sql<number>`sum(${recepcion.cantidad})` }).from(recepcion).where(isNull(recepcion.anuladaEn)).groupBy(recepcion.compraId),
      db.select({ compraId: pago.compraId, total: sql<number>`sum(${pago.monto})` }).from(pago).where(isNull(pago.anuladoEn)).groupBy(pago.compraId),
      db.select({ compraId: comprobanteCompra.compraId }).from(comprobanteCompra).innerJoin(comprobante, eq(comprobanteCompra.comprobanteId, comprobante.id)).where(isNull(comprobante.anuladoEn)),
      db.select({ estado: comprobante.estado, n: sql<number>`count(*)` }).from(comprobante).where(isNull(comprobante.anuladoEn)).groupBy(comprobante.estado),
    ]);
    const recibidas = new Map(filasRecibidas.map((f) => [f.compraId, Number(f.total)]));
    const pagadas = new Map(filasPagadas.map((f) => [f.compraId, Number(f.total)]));
    const conComprobante = new Set(filasConComprobante.map((f) => f.compraId));

    // Estado de cada pedido (el mismo cálculo que el listado).
    const pedidoDe = new Map(pedidos.map((p) => [p.id, p]));
    const estadosLinea = new Map<string, ReturnType<typeof estadoLinea>[]>();
    const comprasDeLinea = agrupar(compras, (k) => k.lineaId);
    for (const l of lineas) {
      const suyas = comprasDeLinea.get(l.id) ?? [];
      const comprado = suyas.reduce((s, k) => s + k.cantidad, 0);
      const recibido = suyas.reduce((s, k) => s + (recibidas.get(k.id) ?? 0), 0);
      estadosLinea.set(l.pedidoId, [...(estadosLinea.get(l.pedidoId) ?? []), estadoLinea(l.cantidad, comprado, recibido)]);
    }
    const pedidosPorEstado: Record<string, number> = { pedido: 0, en_compra: 0, recibido_parcial: 0, recibido: 0, anulado: 0 };
    for (const p of pedidos) pedidosPorEstado[p.anuladoEn ? "anulado" : estadoPedido(estadosLinea.get(p.id) ?? [])]!++;

    // Dinero: por compra vigente, con IGV. Los pedidos cancelados no tienen compras vigentes.
    const grupos = new Map<string, { proyectoId: string | null; nombre: string; compras: number; comprado: number; pagado: number }>();
    const porPagar: { compraId: string; pedidoId: string; proveedor: string; destino: string; total: number; pagado: number; pendiente: number; sinComprobante: boolean }[] = [];
    let sinComprobante = 0;
    for (const k of compras) {
      const p = pedidoDe.get(k.pedidoId)!;
      const total = totalCompra(k.cantidad, k.precio, k.igv);
      const pagado = redondear2(pagadas.get(k.id) ?? 0);
      const clave = p.proyectoId ?? "stock";
      const g = grupos.get(clave) ?? { proyectoId: p.proyectoId, nombre: p.proyectoId ? p.proyecto ?? "Proyecto" : "Stock", compras: 0, comprado: 0, pagado: 0 };
      g.compras++; g.comprado = redondear2(g.comprado + total); g.pagado = redondear2(g.pagado + pagado);
      grupos.set(clave, g);
      const sin = !conComprobante.has(k.id);
      if (sin) sinComprobante++;
      if (estadoPago(total, pagado) !== "pagado") porPagar.push({ compraId: k.id, pedidoId: k.pedidoId, proveedor: k.proveedor, destino: g.nombre, total, pagado, pendiente: redondear2(total - pagado), sinComprobante: sin });
    }
    porPagar.sort((a, b) => b.pendiente - a.pendiente);
    const porProyecto = [...grupos.values()].sort((a, b) => (a.proyectoId === null ? -1 : b.proyectoId === null ? 1 : b.comprado - a.comprado));
    const n = (e: string) => Number(porEstado.find((f) => f.estado === e)?.n ?? 0);

    return c.json({
      pedidosPorEstado,
      pagos: { pendienteTotal: redondear2(porPagar.reduce((s, x) => s + x.pendiente, 0)), comprasPorPagar: porPagar.length, lista: porPagar.slice(0, 20) },
      comprobantes: { porControlar: n("pendiente"), enRevision: n("en_revision"), controlados: n("controlado"), comprasSinComprobante: sinComprobante },
      porProyecto,
      totales: { comprado: redondear2(porProyecto.reduce((s, g) => s + g.comprado, 0)), pagado: redondear2(porProyecto.reduce((s, g) => s + g.pagado, 0)) },
    });
  });

  return r;
}
