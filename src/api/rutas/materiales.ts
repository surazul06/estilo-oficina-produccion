import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { material, stock } from "../../db/schema";
import { MaterialCambioSchema, MaterialNuevoSchema, parsearCsvMateriales } from "../../domain/csv-materiales";
import { ErrorDominio } from "../../domain/errores";
import { normalizarTexto } from "../../domain/texto";
import { esUnidadEntera } from "../../domain/unidades";
import { guardia, requiereSesion } from "../auth-middleware";
import { buscadorOpenverse, tipoDeImagen, urlDeFotoValida } from "../fotos-web";
import { EXTENSION_POR_TIPO } from "../archivos";
import { archivo } from "../../db/schema";
import { urlsDeArchivos, verificarImagen } from "../imagenes";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const StockSchema = z.object({
  color: z.string().trim().nullable().transform((c) => (c === "" ? null : c)),
  cantidad: z.number().min(0),
});

export function rutasMateriales({ db, almacen, fotos = buscadorOpenverse() }: Deps) {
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

  /** Opciones de foto de internet para este material (busca por su nombre). Almacén elige una. */
  r.get("/:id/fotos", guardia("stock.editar"), async (c) => {
    const [m] = await db.select().from(material).where(eq(material.id, c.req.param("id")));
    if (!m) throw new ErrorDominio("Material no encontrado", "no_encontrado");
    const consulta = (c.req.query("q") ?? "").trim() || m.nombre;
    try { return c.json({ consulta, opciones: await fotos.buscar(consulta) }); }
    catch (e) {
      console.error("Búsqueda de fotos:", e);
      const detalle = e instanceof Error && e.message ? ` (${e.message})` : "";
      throw new ErrorDominio(`No pude buscar fotos ahora${detalle}. Prueba de nuevo en un momento o sube una foto propia`, "conflicto");
    }
  });

  /** Guarda como foto del material la opción elegida: la API la descarga y la guarda en el almacén (no queda enlazada a internet). */
  r.post("/:id/foto-web", guardia("stock.editar"), async (c) => {
    const { url } = await leerCuerpo(c, z.object({ url: z.string().min(1) }));
    if (!urlDeFotoValida(url)) throw new ErrorDominio("Esa foto no es una de las opciones sugeridas");
    if (!almacen.guardar) throw new ErrorDominio("Este almacén no permite guardar fotos de internet: sube una foto propia", "conflicto");
    const [m] = await db.select().from(material).where(eq(material.id, c.req.param("id")));
    if (!m) throw new ErrorDominio("Material no encontrado", "no_encontrado");
    let bytes: Uint8Array;
    try { bytes = await fotos.descargar(url); } catch { throw new ErrorDominio("No pude bajar esa foto: elige otra", "conflicto"); }
    const tipo = tipoDeImagen(bytes);
    if (!tipo) throw new ErrorDominio("Esa foto no es JPEG, PNG ni WebP: elige otra");
    const clave = `${crypto.randomUUID()}.${EXTENSION_POR_TIPO[tipo]}`;
    const urlGuardada = await almacen.guardar(clave, bytes, tipo);
    const [fila] = await db.insert(archivo).values({ tipo, clave, nombreOriginal: `${m.nombre}.${EXTENSION_POR_TIPO[tipo]}`.slice(0, 120), tamanoBytes: bytes.length, subidoPor: c.get("usuario")!.id, url: urlGuardada }).returning();
    await db.update(material).set({ imagenArchivoId: fila!.id }).where(eq(material.id, m.id));
    return c.json({ id: m.id, imagenArchivoId: fila!.id });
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
