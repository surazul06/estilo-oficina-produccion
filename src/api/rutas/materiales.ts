import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { material, stock } from "../../db/schema";
import { MaterialCambioSchema, MaterialNuevoSchema, parsearCsvMateriales } from "../../domain/csv-materiales";
import { ErrorDominio } from "../../domain/errores";
import { normalizarTexto } from "../../domain/texto";
import { esUnidadEntera } from "../../domain/unidades";
import { guardia, requiereSesion } from "../auth-middleware";
import { urlsDeArchivos, verificarImagen } from "../imagenes";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const StockSchema = z.object({
  color: z.string().trim().nullable().transform((c) => (c === "" ? null : c)),
  cantidad: z.number().min(0),
});

export function rutasMateriales({ db, almacen }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.get("/", requiereSesion, async (c) => {
    const [materiales, stocks] = await Promise.all([db.select().from(material), db.select().from(stock)]);
    const urls = await urlsDeArchivos(db, almacen, materiales.map((m) => m.imagenArchivoId));
    return c.json(materiales.map((m) => ({
      ...m,
      imagenUrl: m.imagenArchivoId ? urls.get(m.imagenArchivoId) ?? null : null,
      stock: stocks.filter((s) => s.materialId === m.id).map(({ color, cantidad, actualizadoEn }) => ({ color, cantidad, actualizadoEn })),
    })));
  });

  r.post("/", guardia("stock.editar"), async (c) => {
    const [m] = await db.insert(material).values(await leerCuerpo(c, MaterialNuevoSchema)).returning();
    return c.json(m, 201);
  });

  /** Materiales de la biblioteca con nombre parecido (con su stock en Almacén): se muestran antes de crear uno nuevo desde un pedido, para no duplicar. */
  r.get("/parecidos", requiereSesion, async (c) => {
    const clave = normalizarTexto(c.req.query("nombre") ?? "");
    if (clave === "") return c.json([]);
    const palabras = clave.split(/\s+/).filter((p) => p.length >= 3);
    const todos = await db.select().from(material);
    const parecidos = todos.filter((m) => {
      const n = normalizarTexto(m.nombre);
      return n.includes(clave) || clave.includes(n) || palabras.some((p) => n.includes(p));
    }).slice(0, 8);
    const stocks = parecidos.length ? await db.select().from(stock) : [];
    return c.json(parecidos.map((m) => ({
      id: m.id, nombre: m.nombre, tipo: m.tipo, unidad: m.unidadCompra,
      stock: stocks.filter((s) => s.materialId === m.id).map(({ color, cantidad }) => ({ color, cantidad })),
    })));
  });

  /** Quien hace pedidos puede dar de alta un material que no existe, sin pasar por la importación CSV. Una sola unidad (compra = consumo). El stock no se toca: lo cuenta Almacén. */
  r.post("/desde-pedido", guardia("pedido.crear"), async (c) => {
    const d = await leerCuerpo(c, z.object({ nombre: z.string().trim().min(1, "El material necesita nombre").max(120), tipo: MaterialNuevoSchema.shape.tipo, unidad: z.string().trim().min(1, "Indica la unidad").max(30) }));
    const existente = (await db.select().from(material)).find((m) => normalizarTexto(m.nombre) === normalizarTexto(d.nombre));
    if (existente) throw new ErrorDominio(`Ya existe «${existente.nombre}» en la biblioteca: úsalo en vez de crear otro`, "conflicto");
    const [m] = await db.insert(material).values({ nombre: d.nombre, tipo: d.tipo, unidadCompra: d.unidad, unidadConsumo: d.unidad, factorConversion: 1, merma: 0 }).returning();
    return c.json({ id: m!.id, nombre: m!.nombre, unidadCompra: m!.unidadCompra }, 201);
  });

  r.post("/importar", guardia("stock.editar"), async (c) => {
    const { validos, errores } = parsearCsvMateriales(await c.req.text());
    if (validos.length > 0) await db.insert(material).values(validos);
    return c.json({ importados: validos.length, errores });
  });

  r.patch("/:id", guardia("stock.editar"), async (c) => {
    const cambios = await leerCuerpo(c, MaterialCambioSchema);
    const [m] = Object.keys(cambios).length === 0
      ? await db.select().from(material).where(eq(material.id, c.req.param("id")))
      : await db.update(material).set(cambios).where(eq(material.id, c.req.param("id"))).returning();
    if (!m) throw new ErrorDominio("Material no encontrado", "no_encontrado");
    return c.json(m);
  });

  // Foto del material o accesorio (la sube Almacén). `null` la quita.
  r.put("/:id/imagen", guardia("stock.editar"), async (c) => {
    const { archivoId } = await leerCuerpo(c, z.object({ archivoId: z.string().min(1).nullable() }));
    if (archivoId) await verificarImagen(db, archivoId);
    const [m] = await db.update(material).set({ imagenArchivoId: archivoId }).where(eq(material.id, c.req.param("id"))).returning();
    if (!m) throw new ErrorDominio("Material no encontrado", "no_encontrado");
    return c.json({ id: m.id, imagenArchivoId: m.imagenArchivoId });
  });

  r.put("/:id/stock", guardia("stock.editar"), async (c) => {
    const materialId = c.req.param("id");
    const { color, cantidad } = await leerCuerpo(c, StockSchema);
    const [existe] = await db.select().from(material).where(eq(material.id, materialId));
    if (!existe) throw new ErrorDominio("Material no encontrado", "no_encontrado");
    if (esUnidadEntera(existe.unidadCompra) && !Number.isInteger(cantidad)) {
      throw new ErrorDominio(`${existe.nombre} se cuenta en ${existe.unidadCompra}s completas: la cantidad debe ser un número entero`);
    }
    // "Negro" y "negro" son el mismo color: se actualiza la fila existente en vez de crear otra.
    const delMaterial = await db.select().from(stock).where(eq(stock.materialId, materialId));
    const previo = delMaterial.find((s) => normalizarTexto(s.color ?? "") === normalizarTexto(color ?? ""));
    const ahora = new Date();
    if (previo) await db.update(stock).set({ color, cantidad, actualizadoEn: ahora }).where(eq(stock.id, previo.id));
    else await db.insert(stock).values({ materialId, color, cantidad, actualizadoEn: ahora });
    return c.json({ materialId, color, cantidad, actualizadoEn: ahora });
  });

  return r;
}
