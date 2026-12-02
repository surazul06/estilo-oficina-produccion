import { Hono } from "hono";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { accesorioModelo, avanceItem, cambioEstadoItem, itemProyecto, pieza, revision, versionModelo } from "../../db/schema";
import { areasDeItem, estadoDeArea } from "../../domain/avance";
import { ErrorDominio } from "../../domain/errores";
import { aplicarTransicion } from "../../domain/estados";
import { AREAS, ESTADOS_ITEM } from "../../domain/tipos";
import { visibleParaPlanta } from "../avance";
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

const Avance = z.object({
  /** Unidades del ítem que ya están terminadas en esta área (0 hasta la cantidad del ítem). */
  terminadas: z.number().int().min(0).optional(),
  horasEstimadas: z.number().min(0).nullable().optional(),
}).refine((a) => a.terminadas !== undefined || a.horasEstimadas !== undefined, "Indica las unidades terminadas o las horas estimadas");

export function rutasItems({ db, config }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();
  const cargar = async (id: string) => {
    const [it] = await db.select().from(itemProyecto).where(eq(itemProyecto.id, id));
    if (!it) throw new ErrorDominio("Ítem no encontrado", "no_encontrado");
    return it;
  };

  r.get("/:id", requiereSesion, async (c) => c.json(await cargar(c.req.param("id"))));

  // Avance de fabricación de un área del ítem: Planta y Coordinación lo marcan; sin fila = pendiente.
  r.put("/:id/avance/:area", guardia("avance.registrar"), async (c) => {
    const area = z.enum(AREAS).safeParse(c.req.param("area"));
    if (!area.success) throw new ErrorDominio("El área debe ser melamina, metal o tercero");
    const cambios = await leerCuerpo(c, Avance);
    const it = await cargar(c.req.param("id"));
    if (!visibleParaPlanta(it.estado, config)) {
      throw new ErrorDominio(`Solo se registra avance de ítems ${config.liberacionActiva ? "liberados" : "aprobados"}`, "conflicto");
    }
    const piezas = it.versionCongeladaId ? await db.select({ origen: pieza.area }).from(pieza).where(eq(pieza.versionModeloId, it.versionCongeladaId)) : [];
    const accesorios = it.versionCongeladaId ? await db.select({ origen: accesorioModelo.area }).from(accesorioModelo).where(eq(accesorioModelo.versionModeloId, it.versionCongeladaId)) : [];
    if (!areasDeItem([...piezas, ...accesorios]).includes(area.data)) throw new ErrorDominio(`Este ítem no tiene piezas de ${area.data}`);

    const [previo] = await db.select().from(avanceItem).where(and(eq(avanceItem.itemId, it.id), eq(avanceItem.area, area.data)));
    const terminadas = cambios.terminadas ?? previo?.terminadas ?? 0;
    if (terminadas > it.cantidad) throw new ErrorDominio(`El ítem pide ${it.cantidad} unidades: no se pueden marcar ${terminadas} como terminadas`);
    const datos = {
      terminadas, estado: estadoDeArea(terminadas, it.cantidad),
      horasEstimadas: cambios.horasEstimadas === undefined ? previo?.horasEstimadas ?? null : cambios.horasEstimadas,
      actualizadoPor: c.get("usuario")!.id, actualizadoEn: new Date(),
    };
    const [fila] = await db.insert(avanceItem).values({ itemId: it.id, area: area.data, ...datos })
      .onConflictDoUpdate({ target: [avanceItem.itemId, avanceItem.area], set: datos }).returning();
    return c.json(fila);
  });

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
