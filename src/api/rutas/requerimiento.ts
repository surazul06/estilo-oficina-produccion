import { Hono } from "hono";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { archivo, material, optimizado } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { piezasPorArea } from "../../domain/explosion";
import { aCsv, listadoCorte, metrosCanto } from "../../domain/listado-corte";
import { enlaceWhatsApp, resumenWhatsApp } from "../../domain/whatsapp";
import { avisoDe, calcularRequerimiento, cargarCalculo } from "../calculo";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const Optimizado = z.object({
  materialId: z.string().min(1),
  color: z.string().trim().nullable().transform((c) => (c === "" ? null : c)),
  cantidad: z.number().positive(),
  archivoId: z.string().min(1).nullish(),
});

const redondear = (n: number) => String(Math.round(n * 100) / 100);

export function rutasRequerimiento({ db, config }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.get("/:id/requerimiento", requiereSesion, async (c) =>
    c.json(calcularRequerimiento(await cargarCalculo(db, c.req.param("id")), config)));

  r.put("/:id/optimizado", guardia("optimizado.registrar"), async (c) => {
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const { materialId, color, cantidad, archivoId } = await leerCuerpo(c, Optimizado);
    const [m] = await db.select({ id: material.id }).from(material).where(eq(material.id, materialId));
    if (!m) throw new ErrorDominio("Material no encontrado");
    if (archivoId) {
      const [a] = await db.select({ id: archivo.id }).from(archivo).where(eq(archivo.id, archivoId));
      if (!a) throw new ErrorDominio("Archivo no encontrado");
    }
    const proyectoId = calculo.proyecto.id;
    const mismoColor = color === null ? isNull(optimizado.color) : eq(optimizado.color, color);
    const [previo] = await db.select().from(optimizado).where(and(eq(optimizado.proyectoId, proyectoId), eq(optimizado.materialId, materialId), mismoColor));
    const datos = { cantidad, archivoId: archivoId ?? null, registradoPor: c.get("usuario")!.id, registradoEn: new Date() };
    if (previo) await db.update(optimizado).set(datos).where(eq(optimizado.id, previo.id));
    else await db.insert(optimizado).values({ proyectoId, materialId, color, ...datos });
    return c.json({ materialId, color, cantidad, archivoId: datos.archivoId, aviso: avisoDe(calculo, materialId, color, cantidad) });
  });

  r.get("/:id/trabajo", requiereSesion, async (c) => {
    const area = c.req.query("area");
    if (area !== "melamina" && area !== "metal") throw new ErrorDominio("El área debe ser melamina o metal");
    const calculo = await cargarCalculo(db, c.req.param("id"));
    // Con la liberación activa Planta solo ve lo que Coordinación liberó.
    const visibles = calculo.itemsCalculo.filter((i) => (config.liberacionActiva ? i.estado === "liberado" : true));
    const descripcion = new Map(calculo.items.map((i) => [i.id, i.descripcion]));
    return c.json(piezasPorArea(visibles, area).map((l) => ({ ...l, itemDescripcion: descripcion.get(l.itemId) ?? "" })));
  });

  r.get("/:id/listado-corte", requiereSesion, async (c) => {
    const materialId = c.req.query("materialId");
    if (!materialId) throw new ErrorDominio("Indica el materialId del que quieres el listado");
    const color = c.req.query("color")?.trim() || null;
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const filas = listadoCorte(calculo.itemsCorte, materialId, color);
    if (c.req.query("formato") === "csv") {
      return new Response(aCsv(filas), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="listado-de-piezas.csv"' } });
    }
    return c.json({ filas, metrosCanto: metrosCanto(filas) });
  });

  r.get("/:id/resumen", requiereSesion, async (c) => {
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const { lineas } = calcularRequerimiento(calculo, config);
    const faltantes = lineas.filter((l) => (l.faltante ?? 0) > 0).map((l) => `${l.materialNombre}${l.color ? ` (${l.color})` : ""}: ${redondear(l.faltante!)}`);
    const itemsAprobados = calculo.items.filter((i) => i.estado === "aprobado_tecnico" || i.estado === "liberado").length;
    const texto = resumenWhatsApp({ proyecto: calculo.proyecto.nombre, itemsAprobados, itemsTotal: calculo.items.length, faltantes });
    return c.json({ itemsAprobados, itemsTotal: calculo.items.length, materialesConFaltante: faltantes.length, whatsapp: enlaceWhatsApp(texto) });
  });

  return r;
}
