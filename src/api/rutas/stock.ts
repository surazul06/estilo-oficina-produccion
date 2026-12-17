import { Hono } from "hono";
import readExcelFile from "read-excel-file/universal";
import { eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { material, stock } from "../../db/schema";
import { analizarCargaStock, type MaterialConocido } from "../../domain/carga-stock";
import { ErrorDominio } from "../../domain/errores";
import { compararConPlataforma, leerExcelAlmacen, type Hoja } from "../../domain/excel-almacen";
import { normalizarTexto } from "../../domain/texto";
import { guardia } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";

const MAXIMO_CARACTERES = 1_000_000;
const MAXIMO_EXCEL_BYTES = 5_000_000;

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

  /** Excel oficial de Almacén (.xlsx): crea los materiales que faltan y deja el stock como dice el archivo. Sin `aplicar=1` solo muestra qué pasaría. */
  r.post("/stock/excel", guardia("stock.editar"), async (c) => {
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.length === 0) throw new ErrorDominio("El archivo está vacío");
    if (bytes.length > MAXIMO_EXCEL_BYTES) throw new ErrorDominio("El archivo es demasiado grande");
    let hojas: Hoja[];
    try { hojas = (await readExcelFile(bytes)) as unknown as Hoja[]; } catch { throw new ErrorDominio("No pude leer el archivo. Sube el Excel (.xlsx) tal como lo guarda Almacén, sin proteger con contraseña"); }
    const lectura = leerExcelAlmacen(hojas);
    const aplicar = c.req.query("aplicar") === "1";

    const [materiales, filasStock] = await Promise.all([db.select().from(material), db.select().from(stock)]);
    const filas = compararConPlataforma(lectura.items, materiales.map((m) => ({
      id: m.id, nombre: m.nombre, stock: filasStock.filter((s) => s.materialId === m.id).map((s) => ({ color: s.color, cantidad: s.cantidad })),
    })));
    const resumen = {
      materialesNuevos: filas.filter((f) => f.materialNuevo).length,
      actualiza: filas.filter((f) => f.accion === "actualiza").length,
      sinCambio: filas.filter((f) => f.accion === "sin_cambio").length,
      cambios: filas.filter((f) => f.accion !== "sin_cambio").length,
    };
    const salida = { avisos: lectura.avisos, hojasOmitidas: lectura.hojasOmitidas, resumen, filas };
    if (!aplicar) return c.json({ aplicado: false, ...salida });
    if (filas.length === 0) throw new ErrorDominio("No encontré cantidades en el archivo");

    const ahora = new Date();
    const idsNuevos = new Map<string, string>();
    const operaciones: BatchItem<"sqlite">[] = [];
    for (const f of filas) {
      let materialId = f.materialId;
      if (!materialId) {
        const clave = normalizarTexto(f.material);
        materialId = idsNuevos.get(clave) ?? null;
        if (!materialId) {
          materialId = crypto.randomUUID();
          idsNuevos.set(clave, materialId);
          operaciones.push(db.insert(material).values({ id: materialId, nombre: f.material, tipo: f.tipo, unidadCompra: f.unidad, unidadConsumo: f.unidad, factorConversion: 1, merma: 0 }));
        }
      }
      if (f.accion === "sin_cambio") continue;
      const previo = f.materialId ? filasStock.find((s) => s.materialId === f.materialId && normalizarTexto(s.color ?? "") === normalizarTexto(f.color ?? "")) : undefined;
      operaciones.push(previo
        ? db.update(stock).set({ cantidad: f.cantidad, actualizadoEn: ahora }).where(eq(stock.id, previo.id))
        : db.insert(stock).values({ materialId, color: f.color, cantidad: f.cantidad, actualizadoEn: ahora }));
    }
    if (operaciones.length > 0) await db.batch(operaciones as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
    return c.json({ aplicado: true, ...salida });
  });

  return r;
}
