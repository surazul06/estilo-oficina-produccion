import { Hono } from "hono";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { despacho, itemProyecto } from "../../db/schema";
import { resumenDespacho, validarDespacho } from "../../domain/despacho";
import { ErrorDominio } from "../../domain/errores";
import { ESTACIONES } from "../../domain/estaciones";
import { areasDelItem, unidadesListas, visibleParaPlanta } from "../avance";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const Nuevo = z.object({
  cantidad: z.number(),
  documento: z.string().trim().min(1).max(60).nullish(),
  nota: z.string().trim().min(1).max(300).nullish(),
  fecha: z.coerce.date().nullish(),
});

/** Salidas de mercadería hacia el cliente: cuántas unidades de cada ítem ya se despacharon, con su guía y fecha. */
export function rutasDespachos({ db, config }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  const cargarItem = async (id: string) => {
    const [it] = await db.select().from(itemProyecto).where(eq(itemProyecto.id, id));
    if (!it) throw new ErrorDominio("Ítem no encontrado", "no_encontrado");
    return it;
  };
  const vigentes = (itemId: string) => and(eq(despacho.itemId, itemId), isNull(despacho.anuladoEn));

  r.get("/items/:id/despachos", requiereSesion, async (c) => {
    const it = await cargarItem(c.req.param("id"));
    const [filas, listas] = await Promise.all([
      db.select().from(despacho).where(eq(despacho.itemId, it.id)).orderBy(asc(despacho.fecha), sql`rowid`),
      unidadesListas(db, it),
    ]);
    return c.json({
      despachos: filas.map((d) => ({ id: d.id, cantidad: d.cantidad, documento: d.documento, nota: d.nota, fecha: d.fecha, anulado: d.anuladoEn !== null })),
      resumen: { ...resumenDespacho(it.cantidad, filas.filter((d) => d.anuladoEn === null)), listas },
    });
  });

  r.post("/items/:id/despachos", guardia("despacho.registrar"), async (c) => {
    const datos = await leerCuerpo(c, Nuevo);
    const it = await cargarItem(c.req.param("id"));
    if (!visibleParaPlanta(it.estado, config)) throw new ErrorDominio(`Solo se despachan ítems ${config.liberacionActiva ? "liberados" : "aprobados"}`, "conflicto");
    const previas = await db.select({ cantidad: despacho.cantidad }).from(despacho).where(vigentes(it.id));
    const areas = await areasDelItem(db, it);
    validarDespacho(it.cantidad, resumenDespacho(it.cantidad, previas).despachadas, datos.cantidad, await unidadesListas(db, it));

    // Las sumas se vuelven a comprobar dentro del propio INSERT: dos salidas a la vez, o un avance corregido a la vez, no pueden
    // dejar más unidades despachadas que la cantidad del ítem o que lo terminado en cada área.
    const id = crypto.randomUUID();
    const total = sql`(select coalesce(sum(cantidad), 0) from despacho where item_id = ${it.id} and anulado_en is null) + ${datos.cantidad}`;
    const terminadas = areas.map((a) => sql`(select coalesce(terminadas, 0) from avance_estacion where item_id = ${it.id} and area = ${a} and estacion = ${ESTACIONES[a].at(-1)!}) >= ${total}`);
    const condiciones = sql.join([sql`${total} <= ${it.cantidad}`, ...terminadas], sql` and `);
    const creado = await db.insert(despacho).select(sql`select ${id}, ${it.id}, ${datos.cantidad}, ${datos.documento ?? null}, ${datos.nota ?? null}, ${(datos.fecha ?? new Date()).getTime()}, ${c.get("usuario")!.id}, null, null, ${Date.now()}
      where ${condiciones}`).returning({ id: despacho.id });
    if (creado.length === 0) throw new ErrorDominio("El avance o los despachos cambiaron mientras registrabas. Recarga y revisa cuántas unidades quedan.", "conflicto");
    const todas = await db.select({ cantidad: despacho.cantidad }).from(despacho).where(vigentes(it.id));
    return c.json({ id, resumen: resumenDespacho(it.cantidad, todas) }, 201);
  });

  // Anular una salida equivocada: deja de contar, pero queda en el historial con quién y cuándo.
  r.delete("/despachos/:id", guardia("despacho.registrar"), async (c) => {
    const [d] = await db.select().from(despacho).where(eq(despacho.id, c.req.param("id")));
    if (!d) throw new ErrorDominio("Despacho no encontrado", "no_encontrado");
    const [anulado] = await db.update(despacho).set({ anuladoEn: new Date(), anuladoPor: c.get("usuario")!.id })
      .where(and(eq(despacho.id, d.id), isNull(despacho.anuladoEn))).returning({ id: despacho.id });
    if (!anulado) throw new ErrorDominio("Este despacho ya estaba anulado", "conflicto");
    return c.json({ id: d.id, anulado: true });
  });

  return r;
}
