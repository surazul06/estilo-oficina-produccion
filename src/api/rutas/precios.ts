import { Hono } from "hono";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { compra, cotizacion, lineaPedido, material, pedido, proveedor } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { puedeVerPrecios } from "../../domain/permisos";
import { precioConIgv } from "../../domain/precios";
import { normalizarTexto } from "../../domain/texto";
import { esUnidadEntera } from "../../domain/unidades";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const texto = (max: number) => z.string().trim().min(1).max(max).nullish();
const NuevaCotizacion = z.object({
  proveedor: z.union([
    z.object({ id: z.string().min(1) }),
    z.object({ nombre: z.string().trim().min(1, "El proveedor necesita nombre").max(120), contacto: texto(120), telefono: texto(40), enlace: texto(300), nota: texto(300) }),
  ]),
  precioUnitario: z.number().min(0, "El precio no puede ser negativo"),
  incluyeIgv: z.boolean(),
  cantidadDisponible: z.number().positive("La cantidad disponible debe ser mayor que 0").nullish(),
  plazoDias: z.number().int().min(0, "El plazo no puede ser negativo").max(365).nullish(),
  referencia: texto(300),
  fecha: z.coerce.date().nullish(),
});

const verPrecios = (c: { get: (k: "usuario") => { rol: Parameters<typeof puedeVerPrecios>[0] } | null }) => {
  if (!c.get("usuario") || !puedeVerPrecios(c.get("usuario")!.rol)) throw new ErrorDominio("No tienes permiso para ver precios ni proveedores", "prohibido");
};

/** Cotizaciones de Compras, historial de precios por material y resumen por proveedor. Todo lleva precios: solo lo ven los roles que los ven. */
export function rutasPrecios({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.post("/pedidos/lineas/:lineaId/cotizaciones", guardia("cotizacion.registrar"), async (c) => {
    const datos = await leerCuerpo(c, NuevaCotizacion);
    const [linea] = await db.select({ id: lineaPedido.id, nombre: material.nombre, unidadCompra: material.unidadCompra })
      .from(lineaPedido).innerJoin(pedido, eq(lineaPedido.pedidoId, pedido.id)).innerJoin(material, eq(lineaPedido.materialId, material.id))
      .where(and(eq(lineaPedido.id, c.req.param("lineaId")), isNull(lineaPedido.anuladoEn), isNull(pedido.anuladoEn)));
    if (!linea) throw new ErrorDominio("Línea de pedido no encontrada", "no_encontrado");
    if (datos.cantidadDisponible != null && esUnidadEntera(linea.unidadCompra) && !Number.isInteger(datos.cantidadDisponible)) {
      throw new ErrorDominio(`${linea.nombre} se cuenta en ${linea.unidadCompra}s completas: la cantidad debe ser un número entero`);
    }
    let proveedorId: string;
    if ("id" in datos.proveedor) {
      const [p] = await db.select({ id: proveedor.id }).from(proveedor).where(eq(proveedor.id, datos.proveedor.id));
      if (!p) throw new ErrorDominio("Proveedor no encontrado", "no_encontrado");
      proveedorId = p.id;
    } else {
      // Proveedor nuevo (o el que ya existe con ese nombre sin distinguir mayúsculas ni tildes): se arma solo al cotizar.
      const clave = normalizarTexto(datos.proveedor.nombre);
      await db.insert(proveedor).values({ nombre: datos.proveedor.nombre, nombreNormalizado: clave, contacto: datos.proveedor.contacto ?? null, telefono: datos.proveedor.telefono ?? null, enlace: datos.proveedor.enlace ?? null, nota: datos.proveedor.nota ?? null }).onConflictDoNothing();
      const [p] = await db.select({ id: proveedor.id }).from(proveedor).where(eq(proveedor.nombreNormalizado, clave));
      proveedorId = p!.id;
    }
    const [k] = await db.insert(cotizacion).values({
      lineaId: linea.id, proveedorId, precioUnitario: datos.precioUnitario, incluyeIgv: datos.incluyeIgv, cantidadDisponible: datos.cantidadDisponible ?? null,
      plazoDias: datos.plazoDias ?? null, referencia: datos.referencia ?? null, fecha: datos.fecha ?? new Date(), registradoPor: c.get("usuario")!.id,
    }).returning({ id: cotizacion.id });
    return c.json({ id: k!.id }, 201);
  });

  r.delete("/cotizaciones/:id", guardia("cotizacion.registrar"), async (c) => {
    const [k] = await db.select({ id: cotizacion.id, anuladaEn: cotizacion.anuladaEn }).from(cotizacion).where(eq(cotizacion.id, c.req.param("id")));
    if (!k) throw new ErrorDominio("Cotización no encontrada", "no_encontrado");
    if (k.anuladaEn) throw new ErrorDominio("Esta cotización ya estaba anulada", "conflicto");
    await db.update(cotizacion).set({ anuladaEn: new Date(), anuladaPor: c.get("usuario")!.id }).where(and(eq(cotizacion.id, k.id), isNull(cotizacion.anuladaEn)));
    return c.json({ id: k.id, anulada: true });
  });

  /** Historial de precios de un material: lo cotizado y lo comprado (vigentes), con proveedor, precio con y sin IGV y su contacto o enlace. */
  r.get("/materiales/:id/historial-precios", requiereSesion, async (c) => {
    verPrecios(c);
    const [m] = await db.select({ id: material.id, nombre: material.nombre, unidad: material.unidadCompra }).from(material).where(eq(material.id, c.req.param("id")));
    if (!m) throw new ErrorDominio("Material no encontrado", "no_encontrado");
    const [compras, cotizadas] = await Promise.all([
      db.select({
        id: compra.id, proveedorId: proveedor.id, proveedor: proveedor.nombre, contacto: proveedor.contacto, telefono: proveedor.telefono, enlace: proveedor.enlace,
        precioUnitario: compra.precioUnitario, incluyeIgv: compra.incluyeIgv, cantidad: compra.cantidad, fecha: compra.fecha, color: lineaPedido.color, pedidoId: lineaPedido.pedidoId,
      }).from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id)).innerJoin(proveedor, eq(compra.proveedorId, proveedor.id))
        .where(and(eq(lineaPedido.materialId, m.id), isNull(compra.anuladaEn))),
      db.select({
        id: cotizacion.id, proveedorId: proveedor.id, proveedor: proveedor.nombre, contacto: proveedor.contacto, telefono: proveedor.telefono, enlace: proveedor.enlace,
        precioUnitario: cotizacion.precioUnitario, incluyeIgv: cotizacion.incluyeIgv, cantidad: cotizacion.cantidadDisponible, fecha: cotizacion.fecha, referencia: cotizacion.referencia,
        plazoDias: cotizacion.plazoDias, color: lineaPedido.color, pedidoId: lineaPedido.pedidoId,
      }).from(cotizacion).innerJoin(lineaPedido, eq(cotizacion.lineaId, lineaPedido.id)).innerJoin(proveedor, eq(cotizacion.proveedorId, proveedor.id))
        .where(and(eq(lineaPedido.materialId, m.id), isNull(cotizacion.anuladaEn))),
    ]);
    const filas = [
      ...compras.map((x) => ({ ...x, tipo: "compra" as const, referencia: null as string | null, plazoDias: null as number | null })),
      ...cotizadas.map((x) => ({ ...x, tipo: "cotizacion" as const })),
    ].map((x) => ({ ...x, precioConIgv: precioConIgv(x.precioUnitario, x.incluyeIgv) })).sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
    return c.json({ material: m, filas });
  });

  /** Materiales con precios conocidos (cotizados o comprados): el último y el más bajo con IGV, y a cuántos proveedores se les ha pedido precio. */
  r.get("/materiales-precios", requiereSesion, async (c) => {
    verPrecios(c);
    const base = { materialId: material.id, material: material.nombre, unidad: material.unidadCompra, proveedorId: proveedor.id, proveedor: proveedor.nombre };
    const [compras, cotizadas] = await Promise.all([
      db.select({ ...base, precio: compra.precioUnitario, igv: compra.incluyeIgv, fecha: compra.fecha })
        .from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id)).innerJoin(material, eq(lineaPedido.materialId, material.id)).innerJoin(proveedor, eq(compra.proveedorId, proveedor.id)).where(isNull(compra.anuladaEn)),
      db.select({ ...base, precio: cotizacion.precioUnitario, igv: cotizacion.incluyeIgv, fecha: cotizacion.fecha })
        .from(cotizacion).innerJoin(lineaPedido, eq(cotizacion.lineaId, lineaPedido.id)).innerJoin(material, eq(lineaPedido.materialId, material.id)).innerJoin(proveedor, eq(cotizacion.proveedorId, proveedor.id)).where(isNull(cotizacion.anuladaEn)),
    ]);
    const porMaterial = new Map<string, { materialId: string; material: string; unidad: string; ultimo: { precio: number; proveedor: string; fecha: Date }; masBajo: { precio: number; proveedor: string }; proveedores: Set<string>; registros: number }>();
    for (const x of [...compras, ...cotizadas].sort((a, b) => a.fecha.getTime() - b.fecha.getTime())) {
      const precio = precioConIgv(x.precio, x.igv);
      const g = porMaterial.get(x.materialId);
      if (!g) { porMaterial.set(x.materialId, { materialId: x.materialId, material: x.material, unidad: x.unidad, ultimo: { precio, proveedor: x.proveedor, fecha: x.fecha }, masBajo: { precio, proveedor: x.proveedor }, proveedores: new Set([x.proveedorId]), registros: 1 }); continue; }
      g.ultimo = { precio, proveedor: x.proveedor, fecha: x.fecha };
      if (precio < g.masBajo.precio) g.masBajo = { precio, proveedor: x.proveedor };
      g.proveedores.add(x.proveedorId);
      g.registros++;
    }
    return c.json([...porMaterial.values()].sort((a, b) => a.material.localeCompare(b.material, "es")).map(({ proveedores, ...g }) => ({ ...g, proveedores: proveedores.size })));
  });

  /** Proveedores con cuánto se les ha comprado y cuándo fue la última vez (compras vigentes). */
  r.get("/proveedores/resumen", requiereSesion, async (c) => {
    verPrecios(c);
    const filas = await db.select({
      id: proveedor.id, nombre: proveedor.nombre, contacto: proveedor.contacto, telefono: proveedor.telefono, enlace: proveedor.enlace, nota: proveedor.nota,
      compras: sql<number>`count(${compra.id})`, ultimaCompra: sql<number | null>`max(${compra.fecha})`,
    }).from(proveedor).leftJoin(compra, and(eq(compra.proveedorId, proveedor.id), isNull(compra.anuladaEn))).groupBy(proveedor.id).orderBy(proveedor.nombreNormalizado);
    return c.json(filas.map((f) => ({ ...f, compras: Number(f.compras), ultimaCompra: f.ultimaCompra === null ? null : new Date(Number(f.ultimaCompra)).toISOString() })));
  });

  return r;
}
