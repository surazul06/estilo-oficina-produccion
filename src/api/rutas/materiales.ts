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
