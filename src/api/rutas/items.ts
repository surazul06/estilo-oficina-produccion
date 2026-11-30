import { Hono } from "hono";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { cambioEstadoItem, itemProyecto, revision, versionModelo } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { aplicarTransicion } from "../../domain/estados";
import { ESTADOS_ITEM } from "../../domain/tipos";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";
import { prepararRevision } from "./checklists";
import { ItemCambio, verificarVersion } from "./proyectos";

const Transicion = z.object({
  hacia: z.enum(ESTADOS_ITEM),
  motivo: z.string().optional(),
  observaciones: z.string().optional(),
  puntosMarcados: z.array(z.string()).default([]),
});

export function rutasItems({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();
  const cargar = async (id: string) => {
    const [it] = await db.select().from(itemProyecto).where(eq(itemProyecto.id, id));
    if (!it) throw new ErrorDominio("Ítem no encontrado", "no_encontrado");
    return it;
  };

  r.get("/:id", requiereSesion, async (c) => c.json(await cargar(c.req.param("id"))));

  r.patch("/:id", guardia("item.cargar"), async (c) => {
    const it = await cargar(c.req.param("id"));
    if (it.estado !== "por_revisar" && it.estado !== "observado") {
      throw new ErrorDominio("Un ítem aprobado no se edita: reábrelo con un motivo y vuelve a revisarlo", "conflicto");
    }
    const cambios = await leerCuerpo(c, ItemCambio);
    await verificarVersion(db, cambios.versionModeloId);
    if (Object.keys(cambios).length === 0) return c.json(it);
    const [actualizado] = await db.update(itemProyecto).set(cambios).where(eq(itemProyecto.id, it.id)).returning();
    return c.json(actualizado);
  });

  r.post("/:id/transicion", requiereSesion, async (c) => {
    const it = await cargar(c.req.param("id"));
    const usuario = c.get("usuario")!;
    const { hacia, motivo, observaciones, puntosMarcados } = await leerCuerpo(c, Transicion);

    const nuevo = aplicarTransicion({ estado: it.estado, revision: it.revision }, hacia, usuario.rol, motivo);

    if (hacia === "aprobado_tecnico") {
      if (!it.versionModeloId) throw new ErrorDominio("Enlaza el ítem a un modelo antes de aprobarlo", "conflicto");
      const [v] = await db.select({ estado: versionModelo.estado }).from(versionModelo).where(eq(versionModelo.id, it.versionModeloId));
      if (v?.estado !== "validada") throw new ErrorDominio("Solo se aprueba un ítem cuya versión de modelo está validada", "conflicto");
    }

    const congelada = hacia === "aprobado_tecnico" ? it.versionModeloId
      : hacia === "por_revisar" || hacia === "observado" ? null
      : it.versionCongeladaId;

    const texto = (observaciones ?? motivo ?? "").trim();
    const revisa = hacia === "aprobado_tecnico" || hacia === "observado";
    if (hacia === "observado" && texto === "") throw new ErrorDominio("Escribe las observaciones del ítem");

    // La revisión se valida primero (puntos del checklist) y entra en el mismo lote que el cambio de estado.
    const insertRevision = revisa
      ? await prepararRevision(db, { itemId: it.id, usuarioId: usuario.id, resultado: hacia === "observado" ? "observado" : "conforme", observaciones: texto, puntosMarcados })
      : null;

    await db.batch([
      db.update(itemProyecto).set({ estado: nuevo.estado, revision: nuevo.revision, versionCongeladaId: congelada }).where(eq(itemProyecto.id, it.id)),
      db.insert(cambioEstadoItem).values({ itemId: it.id, desde: it.estado, hacia, usuarioId: usuario.id, motivo: motivo?.trim() || null }),
      ...(insertRevision ? [insertRevision.sentencia] : []),
    ]);
    return c.json(await cargar(it.id));
  });

  r.get("/:id/historial", requiereSesion, async (c) => {
    const it = await cargar(c.req.param("id"));
    const [cambios, revisiones] = await Promise.all([
      db.select().from(cambioEstadoItem).where(eq(cambioEstadoItem.itemId, it.id)).orderBy(asc(cambioEstadoItem.creadoEn), sql`rowid`),
      db.select().from(revision).where(eq(revision.itemId, it.id)).orderBy(asc(revision.creadoEn), sql`rowid`),
    ]);
    return c.json({ cambios, revisiones });
  });

  return r;
}
