import { Hono } from "hono";
import { eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { material, stock } from "../../db/schema";
import { analizarCargaStock, type MaterialConocido } from "../../domain/carga-stock";
import { ErrorDominio } from "../../domain/errores";
import { normalizarTexto } from "../../domain/texto";
import { guardia } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";

const MAXIMO_CARACTERES = 1_000_000;

/** Carga masiva de stock (Excel pegado o CSV). Sin `aplicar=1` solo muestra qué pasaría; con él escribe. */
export function rutasStock({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.post("/stock/carga", guardia("stock.editar"), async (c) => {
    const texto = await c.req.text();
    if (texto.trim() === "") throw new ErrorDominio("El archivo está vacío");
    if (texto.length > MAXIMO_CARACTERES) throw new ErrorDominio("El archivo es demasiado grande: divídelo en partes");
    const aplicar = c.req.query("aplicar") === "1";

    const [materiales, filasStock] = await Promise.all([db.select().from(material), db.select().from(stock)]);
    const conocidos: MaterialConocido[] = materiales.map((m) => ({
      id: m.id, nombre: m.nombre, unidadCompra: m.unidadCompra, ubicacion: m.ubicacion,
      stock: filasStock.filter((s) => s.materialId === m.id).map((s) => ({ color: s.color, cantidad: s.cantidad })),
    }));
    const { filas, errorGeneral } = analizarCargaStock(texto, conocidos);
    const resumen = { crea: 0, actualiza: 0, sin_cambio: 0, no_encontrado: 0, error: 0 };
    for (const f of filas) resumen[f.accion]++;
    if (!aplicar || errorGeneral) return c.json({ aplicado: false, errorGeneral: errorGeneral ?? null, resumen, filas });

    const ahora = new Date();
    const operaciones = filas.flatMap((f): BatchItem<"sqlite">[] => {
      if (f.accion !== "crea" && f.accion !== "actualiza") return [];
      const previo = filasStock.find((s) => s.materialId === f.materialId && normalizarTexto(s.color ?? "") === normalizarTexto(f.color ?? ""));
      const ops: BatchItem<"sqlite">[] = [previo
        ? db.update(stock).set({ cantidad: f.cantidad!, actualizadoEn: ahora }).where(eq(stock.id, previo.id))
        : db.insert(stock).values({ materialId: f.materialId!, color: f.color, cantidad: f.cantidad!, actualizadoEn: ahora })];
      if (f.ubicacion && f.ubicacion !== f.ubicacionAntes) ops.push(db.update(material).set({ ubicacion: f.ubicacion }).where(eq(material.id, f.materialId!)));
      return ops;
    });
    if (operaciones.length > 0) await db.batch(operaciones as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
    return c.json({ aplicado: true, errorGeneral: null, resumen, filas });
  });

  return r;
}
