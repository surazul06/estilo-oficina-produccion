import { Hono } from "hono";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { accesorioModelo, avanceEstacion, avanceItem, cambioEstadoItem, itemProyecto, modelo, pieza, revision, versionModelo } from "../../db/schema";
import { areasDeItem } from "../../domain/avance";
import { ErrorDominio } from "../../domain/errores";
import { ESTACIONES, esEstacionDe, resumenDeArea } from "../../domain/estaciones";
import { aplicarTransicion } from "../../domain/estados";
import { avisoDeTipo } from "../../domain/tipo-mueble";
import { AREAS, ESTADOS_ITEM, type Area } from "../../domain/tipos";
import { visibleParaPlanta } from "../avance";
import { verificarImagen } from "../imagenes";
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

  // Comprobaciones comunes del avance: área válida, ítem listo para Planta y que el ítem tenga piezas de esa área.
  const prepararAvance = async (idItem: string, areaParam: string) => {
    const area = z.enum(AREAS).safeParse(areaParam);
    if (!area.success) throw new ErrorDominio("El área debe ser melamina, metal o tercero");
    const it = await cargar(idItem);
    if (!visibleParaPlanta(it.estado, config)) {
      throw new ErrorDominio(`Solo se registra avance de ítems ${config.liberacionActiva ? "liberados" : "aprobados"}`, "conflicto");
    }
    const piezas = it.versionCongeladaId ? await db.select({ origen: pieza.area }).from(pieza).where(eq(pieza.versionModeloId, it.versionCongeladaId)) : [];
    const accesorios = it.versionCongeladaId ? await db.select({ origen: accesorioModelo.area }).from(accesorioModelo).where(eq(accesorioModelo.versionModeloId, it.versionCongeladaId)) : [];
    if (!areasDeItem([...piezas, ...accesorios]).includes(area.data)) throw new ErrorDominio(`Este ítem no tiene piezas de ${area.data}`);
    return { it, area: area.data };
  };

  // Deja la fila del área al día con sus estaciones (unidades que pasaron la última y estado), sin tocar las horas.
  const sincronizarArea = async (it: { id: string; cantidad: number }, area: Area, usuarioId: string) => {
    const filas = await db.select().from(avanceEstacion).where(and(eq(avanceEstacion.itemId, it.id), eq(avanceEstacion.area, area)));
    const r = resumenDeArea(area, Object.fromEntries(filas.map((f) => [f.estacion, f.terminadas])), it.cantidad);
    const datos = { terminadas: r.terminadas, estado: r.estado, actualizadoPor: usuarioId, actualizadoEn: new Date() };
    const [fila] = await db.insert(avanceItem).values({ itemId: it.id, area, ...datos })
      .onConflictDoUpdate({ target: [avanceItem.itemId, avanceItem.area], set: datos }).returning();
    return fila!;
  };

  const guardarEstaciones = async (itemId: string, area: Area, estaciones: readonly string[], terminadas: number, usuarioId: string) => {
    for (const estacion of estaciones) {
      const datos = { terminadas, actualizadoPor: usuarioId, actualizadoEn: new Date() };
      await db.insert(avanceEstacion).values({ itemId, area, estacion, ...datos })
        .onConflictDoUpdate({ target: [avanceEstacion.itemId, avanceEstacion.area, avanceEstacion.estacion], set: datos });
    }
  };

  // Avance de un área del ítem. Con `terminadas` marca TODAS las estaciones del área en esa cantidad (atajo para «toda el área»);
  // con `horasEstimadas` guarda las horas del área. El avance fino se anota por estación (ruta de abajo).
  r.put("/:id/avance/:area", guardia("avance.registrar"), async (c) => {
    const cambios = await leerCuerpo(c, Avance);
    const { it, area } = await prepararAvance(c.req.param("id"), c.req.param("area"));
    if (cambios.terminadas !== undefined && cambios.terminadas > it.cantidad) throw new ErrorDominio(`El ítem pide ${it.cantidad} unidades: no se pueden marcar ${cambios.terminadas} como terminadas`);
    const usuarioId = c.get("usuario")!.id;
    if (cambios.terminadas !== undefined) await guardarEstaciones(it.id, area, ESTACIONES[area], cambios.terminadas, usuarioId);
    const fila = await sincronizarArea(it, area, usuarioId);
    if (cambios.horasEstimadas !== undefined) {
      await db.update(avanceItem).set({ horasEstimadas: cambios.horasEstimadas }).where(and(eq(avanceItem.itemId, it.id), eq(avanceItem.area, area)));
      return c.json({ ...fila, horasEstimadas: cambios.horasEstimadas });
    }
    return c.json(fila);
  });

  // Unidades terminadas de UNA estación del taller (corte, canteado, soldadura…): es lo que Planta anota a diario.
  r.put("/:id/avance/:area/:estacion", guardia("avance.registrar"), async (c) => {
    const { terminadas } = await leerCuerpo(c, z.object({ terminadas: z.number().int().min(0) }));
    const { it, area } = await prepararAvance(c.req.param("id"), c.req.param("area"));
    const estacion = c.req.param("estacion");
    if (!esEstacionDe(area, estacion)) throw new ErrorDominio(`El área ${area} no tiene la estación ${estacion}. Estaciones: ${ESTACIONES[area].join(", ")}`);
    if (terminadas > it.cantidad) throw new ErrorDominio(`El ítem pide ${it.cantidad} unidades: no se pueden marcar ${terminadas} como terminadas`);
    const usuarioId = c.get("usuario")!.id;
    await guardarEstaciones(it.id, area, [estacion], terminadas, usuarioId);
    await sincronizarArea(it, area, usuarioId);
    return c.json({ itemId: it.id, area, estacion, terminadas });
  });

  // Ficha técnica del ítem (la página de la OP que le corresponde, como imagen). También es su imagen en las listas. `null` la quita.
  r.put("/:id/ficha", guardia("item.cargar"), async (c) => {
    const { archivoId } = await leerCuerpo(c, z.object({ archivoId: z.string().min(1).nullable() }));
    const it = await cargar(c.req.param("id"));
    if (archivoId) await verificarImagen(db, archivoId);
    await db.update(itemProyecto).set({ fichaArchivoId: archivoId, imagenArchivoId: archivoId }).where(eq(itemProyecto.id, it.id));
    return c.json({ itemId: it.id, fichaArchivoId: archivoId });
  });

  r.patch("/:id", guardia("item.cargar"), async (c) => {
    const it = await cargar(c.req.param("id"));
    if (it.estado !== "por_revisar" && it.estado !== "observado") {
      throw new ErrorDominio("Un ítem aprobado no se edita: reábrelo con un motivo y vuelve a revisarlo", "conflicto");
    }
    const cambios = await leerCuerpo(c, ItemCambio);
    await verificarVersion(db, cambios.versionModeloId);
    if (Object.keys(cambios).length === 0) return c.json(it);
    // No se puede bajar la cantidad por debajo de lo que Planta ya terminó: el avance no puede superar lo que pide el ítem.
    if (cambios.cantidad !== undefined) {
      const [{ mayor }] = await db.select({ mayor: sql<number>`coalesce(max(${avanceEstacion.terminadas}), 0)` }).from(avanceEstacion).where(eq(avanceEstacion.itemId, it.id)) as [{ mayor: number }];
      if (cambios.cantidad < mayor) throw new ErrorDominio(`Planta ya terminó ${mayor} unidades: la cantidad no puede ser menor.`, "conflicto");
    }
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

    // Lo mismo al liberar: un ítem aprobado antes de este control no debe llegar a Planta con el modelo de otro mueble.
    if (hacia === "liberado" && it.versionCongeladaId) {
      const [dueno] = await db.select({ categoria: modelo.categoria, nombre: modelo.nombre }).from(versionModelo)
        .innerJoin(modelo, eq(modelo.id, versionModelo.modeloId)).where(eq(versionModelo.id, it.versionCongeladaId));
      const aviso = dueno ? avisoDeTipo(it.descripcion, dueno) : null;
      if (aviso) throw new ErrorDominio(`${aviso} Pulsa «Volver a revisión» para corregirlo.`, "conflicto");
    }

    if (hacia === "aprobado_tecnico") {
      if (!it.versionModeloId) throw new ErrorDominio("Enlaza el ítem a un modelo antes de aprobarlo", "conflicto");
      // Un anaquel no se aprueba con el modelo de una mesa: se corrige el modelo antes.
      const [dueno] = await db.select({ categoria: modelo.categoria, nombre: modelo.nombre }).from(versionModelo)
        .innerJoin(modelo, eq(modelo.id, versionModelo.modeloId)).where(eq(versionModelo.id, it.versionModeloId));
      const aviso = dueno ? avisoDeTipo(it.descripcion, dueno) : null;
      if (aviso) throw new ErrorDominio(aviso, "conflicto");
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
