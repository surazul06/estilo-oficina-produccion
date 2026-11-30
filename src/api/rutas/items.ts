import { Hono } from "hono";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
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
    // La condición va en el UPDATE: si entre la lectura y la escritura el ítem fue aprobado, no se escribe.
    const [actualizado] = await db.update(itemProyecto).set(cambios)
      .where(and(eq(itemProyecto.id, it.id), inArray(itemProyecto.estado, ["por_revisar", "observado"]))).returning();
    if (!actualizado) throw new ErrorDominio("El ítem cambió mientras lo editabas. Recarga y vuelve a intentar.", "conflicto");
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

    // Comparar y cambiar: el UPDATE solo aplica si el ítem sigue en el estado y la revisión que leímos.
    // Los INSERT siguientes dependen de changes() > 0, así que si otro se adelantó no dejan historial duplicado.
    const sentencias = [
      db.update(itemProyecto)
        .set({ estado: nuevo.estado, revision: nuevo.revision, versionCongeladaId: congelada })
        .where(and(eq(itemProyecto.id, it.id), eq(itemProyecto.estado, it.estado), eq(itemProyecto.revision, it.revision)))
        .returning({ id: itemProyecto.id }),
      db.insert(cambioEstadoItem).select(sql`select ${crypto.randomUUID()}, ${it.id}, ${it.estado}, ${hacia}, ${usuario.id}, ${motivo?.trim() || null}, ${Date.now()} where changes() > 0`),
      ...(insertRevision
        ? [db.insert(revision).select(sql`select ${crypto.randomUUID()}, ${insertRevision.valores.itemId}, ${insertRevision.valores.numeroRevision}, ${insertRevision.valores.usuarioId}, ${insertRevision.valores.resultado}, ${insertRevision.valores.observaciones}, ${JSON.stringify(insertRevision.valores.puntosMarcados)}, ${Date.now()} where changes() > 0`)]
        : []),
    ] as unknown as Parameters<typeof db.batch>[0];
    const [aplicado] = (await db.batch(sentencias))[0] as unknown as { id: string }[];
    if (!aplicado) throw new ErrorDominio("El ítem cambió mientras lo editabas. Recarga y vuelve a intentar.", "conflicto");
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
