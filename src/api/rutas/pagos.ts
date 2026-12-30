import { Hono } from "hono";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { archivo, compra, comprobante, comprobanteCompra, lineaPedido, pago, proveedor, usuario } from "../../db/schema";
import { agrupar } from "../../domain/agrupar";
import { ErrorDominio } from "../../domain/errores";
import { puedeVerPrecios } from "../../domain/permisos";
import { estadoInicialComprobante, redondear2, TOLERANCIA_SOLES, totalCompra } from "../../domain/pagos";
import { normalizarTexto } from "../../domain/texto";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const NuevoComprobante = z.object({
  tipo: z.enum(["factura", "boleta"]),
  numero: z.string().trim().min(1, "Escribe el número del comprobante").max(40),
  proveedorId: z.string().min(1),
  monto: z.number().positive("El monto debe ser mayor que 0"),
  fecha: z.coerce.date().nullish(),
  archivoId: z.string().min(1).nullish(),
  compraIds: z.array(z.string().min(1)).min(1, "Indica qué compra cubre el comprobante"),
});
const NuevoPago = z.object({
  monto: z.number().positive("El monto debe ser mayor que 0"),
  medio: z.enum(["transferencia", "efectivo", "tarjeta", "otro"]),
  fecha: z.coerce.date().nullish(),
  nota: z.string().trim().min(1).max(300).nullish(),
});
const Filtros = z.object({ estado: z.enum(["pendiente", "controlado", "en_revision"]).optional() });

const verPrecios = (c: { get: (k: "usuario") => { rol: Parameters<typeof puedeVerPrecios>[0] } | null }) => {
  if (!c.get("usuario") || !puedeVerPrecios(c.get("usuario")!.rol)) throw new ErrorDominio("No tienes permiso para ver comprobantes ni pagos", "prohibido");
};

/** Comprobantes (factura o boleta), su control por Contabilidad y los pagos que registra Compras. Todo es solo registro: no se emite ningún pago. */
export function rutasPagos({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.post("/comprobantes", guardia("comprobante.subir"), async (c) => {
    const datos = await leerCuerpo(c, NuevoComprobante);
    const ids = [...new Set(datos.compraIds)];
    const compras = await db.select({ id: compra.id, proveedorId: compra.proveedorId, cantidad: compra.cantidad, precio: compra.precioUnitario, igv: compra.incluyeIgv, anuladaEn: compra.anuladaEn })
      .from(compra).where(inArray(compra.id, ids));
    if (compras.length !== ids.length) throw new ErrorDominio("Una de las compras no existe", "no_encontrado");
    if (compras.some((k) => k.anuladaEn)) throw new ErrorDominio("Una de las compras está anulada");
    if (compras.some((k) => k.proveedorId !== datos.proveedorId)) throw new ErrorDominio("El comprobante es de un proveedor y cubre compras de otro");
    const [p] = await db.select({ id: proveedor.id }).from(proveedor).where(eq(proveedor.id, datos.proveedorId));
    if (!p) throw new ErrorDominio("Proveedor no encontrado", "no_encontrado");
    if (datos.archivoId) {
      const [a] = await db.select({ id: archivo.id }).from(archivo).where(eq(archivo.id, datos.archivoId));
      if (!a) throw new ErrorDominio("Archivo no encontrado", "no_encontrado");
    }
    const clave = normalizarTexto(datos.numero);
    const [repetido] = await db.select({ id: comprobante.id }).from(comprobante)
      .where(and(eq(comprobante.proveedorId, datos.proveedorId), eq(comprobante.tipo, datos.tipo), eq(comprobante.numeroNormalizado, clave), isNull(comprobante.anuladoEn)));
    if (repetido) throw new ErrorDominio("Ya hay un comprobante de ese proveedor con ese número", "conflicto");
    const esperado = redondear2(compras.reduce((s, k) => s + totalCompra(k.cantidad, k.precio, k.igv), 0));
    const estado = estadoInicialComprobante(datos.monto, esperado);
    const id = crypto.randomUUID();
    await db.batch([
      db.insert(comprobante).values({ id, tipo: datos.tipo, numero: datos.numero, numeroNormalizado: clave, proveedorId: datos.proveedorId, monto: datos.monto, fecha: datos.fecha ?? new Date(), archivoId: datos.archivoId ?? null, estado, subidoPor: c.get("usuario")!.id }),
      db.insert(comprobanteCompra).values(ids.map((compraId) => ({ comprobanteId: id, compraId }))),
    ]);
    return c.json({ id, estado, esperado }, 201);
  });

  /** Comprobantes vigentes, con lo que sumaban las compras que cubren, para que Contabilidad vea si cuadran. */
  r.get("/comprobantes", requiereSesion, async (c) => {
    verPrecios(c);
    const { estado } = Filtros.parse(c.req.query());
    const filas = await db.select({
      id: comprobante.id, tipo: comprobante.tipo, numero: comprobante.numero, proveedor: proveedor.nombre, monto: comprobante.monto, fecha: comprobante.fecha, estado: comprobante.estado,
      archivoId: comprobante.archivoId, subidoPor: usuario.nombre, controladoEn: comprobante.controladoEn,
    }).from(comprobante).innerJoin(proveedor, eq(comprobante.proveedorId, proveedor.id)).innerJoin(usuario, eq(comprobante.subidoPor, usuario.id))
      .where(and(isNull(comprobante.anuladoEn), estado ? eq(comprobante.estado, estado) : undefined)).orderBy(sql`comprobante.rowid desc`);
    if (filas.length === 0) return c.json([]);
    const enlaces = await db.select({ comprobanteId: comprobanteCompra.comprobanteId, cantidad: compra.cantidad, precio: compra.precioUnitario, igv: compra.incluyeIgv, pedidoId: lineaPedido.pedidoId })
      .from(comprobanteCompra).innerJoin(compra, eq(comprobanteCompra.compraId, compra.id)).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id))
      .where(inArray(comprobanteCompra.comprobanteId, filas.map((f) => f.id)));
    const enlacesDe = agrupar(enlaces, (e) => e.comprobanteId);
    return c.json(filas.map((f) => {
      const suyas = enlacesDe.get(f.id) ?? [];
      return { ...f, esperado: redondear2(suyas.reduce((s, e) => s + totalCompra(e.cantidad, e.precio, e.igv), 0)), pedidos: [...new Set(suyas.map((e) => e.pedidoId))] };
    }));
  });

  r.post("/comprobantes/:id/controlar", guardia("comprobante.controlar"), async (c) => {
    const [f] = await db.select({ id: comprobante.id, estado: comprobante.estado, anuladoEn: comprobante.anuladoEn }).from(comprobante).where(eq(comprobante.id, c.req.param("id")));
    if (!f || f.anuladoEn) throw new ErrorDominio("Comprobante no encontrado", "no_encontrado");
    const [hecho] = await db.batch([db.update(comprobante).set({ estado: "controlado", controladoPor: c.get("usuario")!.id, controladoEn: new Date() })
      .where(and(eq(comprobante.id, f.id), isNull(comprobante.anuladoEn), sql`${comprobante.estado} <> 'controlado'`)).returning({ id: comprobante.id })]);
    if ((hecho as { id: string }[]).length === 0) throw new ErrorDominio("Este comprobante ya estaba controlado", "conflicto");
    return c.json({ id: f.id, estado: "controlado" });
  });

  r.delete("/comprobantes/:id", guardia("comprobante.subir"), async (c) => {
    const [f] = await db.select({ id: comprobante.id, anuladoEn: comprobante.anuladoEn }).from(comprobante).where(eq(comprobante.id, c.req.param("id")));
    if (!f) throw new ErrorDominio("Comprobante no encontrado", "no_encontrado");
    if (f.anuladoEn) throw new ErrorDominio("Este comprobante ya estaba anulado", "conflicto");
    const [hecho] = await db.batch([db.update(comprobante).set({ anuladoEn: new Date(), anuladoPor: c.get("usuario")!.id })
      .where(and(eq(comprobante.id, f.id), isNull(comprobante.anuladoEn), sql`${comprobante.estado} <> 'controlado'`)).returning({ id: comprobante.id })]);
    if ((hecho as { id: string }[]).length === 0) throw new ErrorDominio("Contabilidad ya controló este comprobante: no se puede anular", "conflicto");
    return c.json({ id: f.id, anulado: true });
  });

  r.post("/compras/:compraId/pagos", guardia("pago.registrar"), async (c) => {
    const datos = await leerCuerpo(c, NuevoPago);
    const [k] = await db.select({ id: compra.id, cantidad: compra.cantidad, precio: compra.precioUnitario, igv: compra.incluyeIgv, anuladaEn: compra.anuladaEn }).from(compra).where(eq(compra.id, c.req.param("compraId")));
    if (!k) throw new ErrorDominio("Compra no encontrada", "no_encontrado");
    if (k.anuladaEn) throw new ErrorDominio("Esta compra está anulada");
    const total = totalCompra(k.cantidad, k.precio, k.igv);
    // La suma se comprueba dentro del propio INSERT: dos pagos a la vez no pueden pasar de lo que cuesta la compra.
    const cabe = sql`(select coalesce(sum(monto), 0) from pago where compra_id = ${k.id} and anulado_en is null) + ${datos.monto} <= ${total + TOLERANCIA_SOLES}`;
    const id = crypto.randomUUID();
    const [creado] = await db.batch([db.insert(pago).select(sql`select ${id}, ${k.id}, ${datos.monto}, ${(datos.fecha ?? new Date()).getTime()}, ${datos.medio}, ${datos.nota ?? null}, ${c.get("usuario")!.id}, null, null, ${Date.now()}
      where ${cabe} and exists (select 1 from compra where id = ${k.id} and anulada_en is null)`).returning({ id: pago.id })]);
    if ((creado as { id: string }[]).length === 0) throw new ErrorDominio("Ese pago pasaría de lo que cuesta la compra. Revisa los pagos ya registrados.", "conflicto");
    return c.json({ id }, 201);
  });

  r.delete("/pagos/:id", guardia("pago.registrar"), async (c) => {
    const [f] = await db.select({ id: pago.id, anuladoEn: pago.anuladoEn }).from(pago).where(eq(pago.id, c.req.param("id")));
    if (!f) throw new ErrorDominio("Pago no encontrado", "no_encontrado");
    if (f.anuladoEn) throw new ErrorDominio("Este pago ya estaba anulado", "conflicto");
    await db.update(pago).set({ anuladoEn: new Date(), anuladoPor: c.get("usuario")!.id }).where(and(eq(pago.id, f.id), isNull(pago.anuladoEn)));
    return c.json({ id: f.id, anulado: true });
  });

  return r;
}
