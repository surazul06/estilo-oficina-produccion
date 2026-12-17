import { Hono } from "hono";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { accesorioModelo, avanceEstacion, avanceItem, cambioEstadoItem, despacho, itemProyecto, modelo, pieza, revision, versionModelo } from "../../db/schema";
import { areasDeItem } from "../../domain/avance";
import { ErrorDominio } from "../../domain/errores";
import { ESTACIONES, esEstacionDe, resumenDeArea } from "../../domain/estaciones";
import { aplicarTransicion } from "../../domain/estados";
import { avisoDeTipo } from "../../domain/tipo-mueble";
import { AREAS, ESTADOS_ITEM, type Area } from "../../domain/tipos";
import { areasDelItem, visibleParaPlanta } from "../avance";
import { verificarImagen } from "../imagenes";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";
import { prepararRevision } from "./checklists";
import { ItemCambio, verificarVersion, versionPorCodigo } from "./proyectos";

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
    if (!(await areasDelItem(db, it)).includes(area.data)) throw new ErrorDominio(`Este ítem no tiene piezas de ${area.data}`);
    return { it, area: area.data };
  };

  const cantidadDe = (itemId: string) => sql`(select cantidad from item_proyecto where id = ${itemId})`;
  const despachadasDe = (itemId: string) => sql`(select coalesce(sum(cantidad), 0) from despacho where item_id = ${itemId} and anulado_en is null)`;

  // Fila de resumen del área (unidades que pasaron la última estación y estado), calculada en la propia base a partir de las
  // estaciones. Va en el mismo lote que las escribe, así que no puede quedar desincronizada ni a medias. No toca las horas.
  const resumenDelArea = (itemId: string, area: Area, usuarioId: string) => {
    const estaciones = ESTACIONES[area];
    const cant = cantidadDe(itemId);
    const suma = sql`(select coalesce(sum(min(terminadas, ${cant})), 0) from avance_estacion where item_id = ${itemId} and area = ${area})`;
    const ultima = sql`coalesce((select min(terminadas, ${cant}) from avance_estacion where item_id = ${itemId} and area = ${area} and estacion = ${estaciones.at(-1)!}), 0)`;
    const ahora = Date.now();
    return db.insert(avanceItem)
      .select(sql`select ${crypto.randomUUID()}, ${itemId}, ${area}, case when ${suma} <= 0 then 'pendiente' when ${suma} >= ${estaciones.length} * ${cant} then 'terminado' else 'en_proceso' end, ${ultima}, null, ${usuarioId}, ${ahora} where 1`)
      .onConflictDoUpdate({ target: [avanceItem.itemId, avanceItem.area], set: { estado: sql`excluded.estado`, terminadas: sql`excluded.terminadas`, actualizadoPor: usuarioId, actualizadoEn: new Date(ahora) } })
      .returning();
  };
  const sincronizarArea = async (it: { id: string }, area: Area, usuarioId: string) => (await resumenDelArea(it.id, area, usuarioId))[0]!;

  // Escribe unidades terminadas en una o varias estaciones y deja el resumen del área al día, todo en un solo lote (o todo o nada).
  // Las reglas van dentro de cada INSERT, no en una lectura previa: así un cambio simultáneo (otra anotación, un despacho, un cambio
  // de cantidad) no las puede saltar. Siempre: no más que la cantidad del ítem y no menos que lo ya despachado. Con `enOrden`
  // (una sola estación): no más que la estación anterior ni menos que la siguiente.
  const escribirEstaciones = async (it: { id: string }, area: Area, estaciones: readonly string[], terminadas: number, usuarioId: string, enOrden: boolean) => {
    const ahora = Date.now();
    const orden = ESTACIONES[area] as readonly string[];
    const vecina = (e: string) => sql`coalesce((select terminadas from avance_estacion where item_id = ${it.id} and area = ${area} and estacion = ${e}), 0)`;
    const condicion = (estacion: string) => {
      const partes = [sql`${terminadas} <= ${cantidadDe(it.id)}`, sql`${terminadas} >= ${despachadasDe(it.id)}`];
      if (enOrden) {
        const i = orden.indexOf(estacion);
        if (i > 0) partes.push(sql`${terminadas} <= ${vecina(orden[i - 1]!)}`);
        if (i < orden.length - 1) partes.push(sql`${terminadas} >= ${vecina(orden[i + 1]!)}`);
      }
      return sql.join(partes, sql` and `);
    };
    const escrituras = estaciones.map((estacion) => db.insert(avanceEstacion)
      .select(sql`select ${crypto.randomUUID()}, ${it.id}, ${area}, ${estacion}, ${terminadas}, ${usuarioId}, ${ahora} where ${condicion(estacion)}`)
      .onConflictDoUpdate({ target: [avanceEstacion.itemId, avanceEstacion.area, avanceEstacion.estacion], set: { terminadas, actualizadoPor: usuarioId, actualizadoEn: new Date(ahora) } })
      .returning({ id: avanceEstacion.id }));
    const resultados = (await db.batch([...escrituras, resumenDelArea(it.id, area, usuarioId)] as never)) as unknown as unknown[][];
    if (resultados.slice(0, estaciones.length).some((filas) => filas.length === 0)) {
      // No se escribió nada (las reglas se evalúan en la base): se explica por qué con los datos de ahora.
      const [{ cantidad }] = await db.select({ cantidad: itemProyecto.cantidad }).from(itemProyecto).where(eq(itemProyecto.id, it.id)) as [{ cantidad: number }];
      const [{ despachadas }] = await db.select({ despachadas: sql<number>`coalesce(sum(${despacho.cantidad}), 0)` }).from(despacho).where(and(eq(despacho.itemId, it.id), isNull(despacho.anuladoEn))) as [{ despachadas: number }];
      if (terminadas > cantidad) throw new ErrorDominio(`El ítem pide ${cantidad} unidades: no se pueden marcar ${terminadas} como terminadas`, "conflicto");
      if (terminadas < despachadas) throw new ErrorDominio(`Ya se despacharon ${despachadas} unidades: lo terminado no puede ser menor`, "conflicto");
      throw new ErrorDominio(`Una estación no puede tener más unidades que la anterior ni menos que la siguiente (orden: ${orden.join(" → ")})`, "conflicto");
    }
    return resultados.at(-1)![0] as typeof avanceItem.$inferSelect;
  };

  // Avance de un área del ítem. Con `terminadas` marca TODAS las estaciones del área en esa cantidad (atajo para «toda el área»);
  // con `horasEstimadas` guarda las horas del área. El avance fino se anota por estación (ruta de abajo).
  r.put("/:id/avance/:area", guardia("avance.registrar"), async (c) => {
    const cambios = await leerCuerpo(c, Avance);
    const { it, area } = await prepararAvance(c.req.param("id"), c.req.param("area"));
    if (cambios.terminadas !== undefined && cambios.terminadas > it.cantidad) throw new ErrorDominio(`El ítem pide ${it.cantidad} unidades: no se pueden marcar ${cambios.terminadas} como terminadas`);
    const usuarioId = c.get("usuario")!.id;
    const fila = cambios.terminadas !== undefined
      ? await escribirEstaciones(it, area, ESTACIONES[area], cambios.terminadas, usuarioId, false)
      : await sincronizarArea(it, area, usuarioId);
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
    await escribirEstaciones(it, area, [estacion], terminadas, usuarioId, true);
    return c.json({ itemId: it.id, area, estacion, terminadas });
  });

  // Ficha técnica del ítem (la página de la OP que le corresponde, como imagen). También es su imagen en las listas. `null` la quita.
  r.put("/:id/ficha", guardia("item.cargar"), async (c) => {
    // `soloSiVacia` lo usa la carga masiva: la ficha se escribe solo si el ítem sigue sin ninguna (otra persona pudo cargarla mientras tanto).
    const { archivoId, soloSiVacia } = await leerCuerpo(c, z.object({ archivoId: z.string().min(1).nullable(), soloSiVacia: z.boolean().optional() }));
    const it = await cargar(c.req.param("id"));
    if (archivoId) await verificarImagen(db, archivoId);
    const [hecho] = await db.update(itemProyecto).set({ fichaArchivoId: archivoId, imagenArchivoId: archivoId })
      .where(and(eq(itemProyecto.id, it.id), soloSiVacia ? isNull(itemProyecto.fichaArchivoId) : undefined)).returning({ id: itemProyecto.id });
    if (!hecho) throw new ErrorDominio("Ese ítem ya tiene su ficha", "conflicto");
    return c.json({ itemId: it.id, fichaArchivoId: archivoId });
  });

  r.patch("/:id", guardia("item.cargar"), async (c) => {
    const it = await cargar(c.req.param("id"));
    if (it.estado !== "por_revisar" && it.estado !== "observado") {
      throw new ErrorDominio("Un ítem aprobado no se edita: reábrelo con un motivo y vuelve a revisarlo", "conflicto");
    }
    const cambios = await leerCuerpo(c, ItemCambio);
    // Al escribir o cambiar el código, el ítem se enlaza solo con el modelo de ese código (si existe y está validado).
    if (cambios.codigo !== undefined && cambios.versionModeloId === undefined && (cambios.codigo ?? "").trim().toLowerCase() !== (it.codigo ?? "").trim().toLowerCase()) {
      const v = await versionPorCodigo(db, cambios.codigo, cambios.descripcion ?? it.descripcion);
      if (v) cambios.versionModeloId = v;
    }
    // Si cambia el modelo o la descripción, el modelo resultante debe ser del mismo tipo de mueble que el ítem.
    if (cambios.versionModeloId !== undefined || cambios.descripcion !== undefined) {
      await verificarVersion(db, cambios.versionModeloId !== undefined ? cambios.versionModeloId : it.versionModeloId, cambios.descripcion ?? it.descripcion);
    }
    if (Object.keys(cambios).length === 0) return c.json(it);
    // No se puede bajar la cantidad por debajo de lo que Planta ya terminó ni de lo ya despachado.
    if (cambios.cantidad !== undefined) {
      const [{ mayor }] = await db.select({ mayor: sql<number>`coalesce(max(${avanceEstacion.terminadas}), 0)` }).from(avanceEstacion).where(eq(avanceEstacion.itemId, it.id)) as [{ mayor: number }];
      const [{ salidas }] = await db.select({ salidas: sql<number>`coalesce(sum(${despacho.cantidad}), 0)` }).from(despacho).where(and(eq(despacho.itemId, it.id), isNull(despacho.anuladoEn))) as [{ salidas: number }];
      const minimo = Math.max(mayor, salidas);
      if (cambios.cantidad < minimo) throw new ErrorDominio(`Ya hay ${minimo} unidades terminadas o despachadas: la cantidad no puede ser menor.`, "conflicto");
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

    // Reabrir un ítem aprobado crea una revisión nueva: el avance de Planta y los despachos de la anterior no se arrastran a ella
    // (la cantidad o el despiece pueden cambiar). Primero se anulan los despachos y Planta deja el avance en 0.
    if ((hacia === "por_revisar" || hacia === "observado") && (it.estado === "aprobado_tecnico" || it.estado === "liberado")) {
      const [{ avanzadas }] = await db.select({ avanzadas: sql<number>`coalesce(sum(${avanceEstacion.terminadas}), 0)` }).from(avanceEstacion).where(eq(avanceEstacion.itemId, it.id)) as [{ avanzadas: number }];
      const [{ salidas }] = await db.select({ salidas: sql<number>`coalesce(sum(${despacho.cantidad}), 0)` }).from(despacho).where(and(eq(despacho.itemId, it.id), isNull(despacho.anuladoEn))) as [{ salidas: number }];
      if (avanzadas > 0 || salidas > 0) {
        throw new ErrorDominio(`Este ítem ya tiene ${salidas > 0 ? `${salidas} unidades despachadas y ` : ""}avance de Planta. Reabrirlo mezclaría ese avance con la revisión nueva: antes, Almacén debe anular los despachos y Planta dejar el avance en 0.`, "conflicto");
      }
    }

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
        ? [db.insert(revision).select(sql`select ${crypto.randomUUID()}, ${insertRevision.valores.itemId}, ${insertRevision.valores.numeroRevision}, ${insertRevision.valores.usuarioId}, ${insertRevision.valores.resultado}, ${insertRevision.valores.observaciones}, ${JSON.stringify(insertRevision.valores.puntosMarcados)}, ${insertRevision.valores.checklistVersion}, ${Date.now()} where changes() > 0`)]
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
