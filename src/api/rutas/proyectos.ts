import { Hono } from "hono";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { itemProyecto, proyecto, versionModelo } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { CLAVES_COLOR } from "../../domain/tipos";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Db } from "../../db/cliente";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const ProyectoNuevo = z.object({
  nombre: z.string().trim().min(1),
  cliente: z.string().trim().min(1),
  codigoOp: z.string().trim().min(1).nullish(),
  fechaInicio: z.coerce.date().nullish(),
  fechaDespacho: z.coerce.date().nullish(),
  normaAplicable: z.enum(["minedu_ebr", "expediente"]),
});

const ItemBase = z.object({
  descripcion: z.string().trim().min(1),
  cantidad: z.number().int().positive(),
  versionModeloId: z.string().min(1).nullish(),
  colores: z.partialRecord(z.enum(CLAVES_COLOR), z.string().trim().min(1)).optional(),
  archivoFuenteId: z.string().min(1).nullish(),
  paginaFuente: z.number().int().positive().nullish(),
});
export const ItemNuevo = ItemBase;
export const ItemCambio = ItemBase.partial();

export async function verificarVersion(db: Db, versionModeloId: string | null | undefined): Promise<void> {
  if (!versionModeloId) return;
  const [v] = await db.select({ id: versionModelo.id }).from(versionModelo).where(eq(versionModelo.id, versionModeloId));
  if (!v) throw new ErrorDominio("La versión de modelo no existe");
}

export function rutasProyectos({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.post("/", guardia("proyecto.crear"), async (c) => {
    const [p] = await db.insert(proyecto).values(await leerCuerpo(c, ProyectoNuevo)).returning();
    return c.json(p, 201);
  });

  r.get("/", requiereSesion, async (c) => c.json(await db.select().from(proyecto)));

  // Fecha de entrega comprometida: se escribe a mano; no hay cálculo por capacidad en el piloto.
  r.patch("/:id", guardia("proyecto.fecha"), async (c) => {
    const { fechaDespacho } = await leerCuerpo(c, z.object({ fechaDespacho: z.coerce.date().nullable() }));
    const [p] = await db.update(proyecto).set({ fechaDespacho }).where(eq(proyecto.id, c.req.param("id"))).returning();
    if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    return c.json(p);
  });

  r.get("/:id", requiereSesion, async (c) => {
    const [p] = await db.select().from(proyecto).where(eq(proyecto.id, c.req.param("id")));
    if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    return c.json({ ...p, items: await db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, p.id)).orderBy(asc(itemProyecto.descripcion)) });
  });

  r.post("/:id/items", guardia("item.cargar"), async (c) => {
    const proyectoId = c.req.param("id");
    const [p] = await db.select({ id: proyecto.id }).from(proyecto).where(eq(proyecto.id, proyectoId));
    if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    const datos = await leerCuerpo(c, ItemNuevo);
    await verificarVersion(db, datos.versionModeloId);
    const [it] = await db.insert(itemProyecto).values({ ...datos, colores: datos.colores ?? {}, proyectoId }).returning();
    return c.json(it, 201);
  });

  return r;
}
