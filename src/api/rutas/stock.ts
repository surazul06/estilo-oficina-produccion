import { Hono } from "hono";
import { z } from "zod";
import readExcelFile from "read-excel-file/universal";
import { eq } from "drizzle-orm";
import { material, stock } from "../../db/schema";
import { cambioDeSaldo, loteDeCarga } from "../movimientos";
import { analizarCargaStock, type MaterialConocido } from "../../domain/carga-stock";
import { ErrorDominio } from "../../domain/errores";
import { esUnidadEntera } from "../../domain/unidades";
import { compararConPlataforma, leerExcelAlmacen, type Hoja } from "../../domain/excel-almacen";
import { normalizarTexto } from "../../domain/texto";
import { guardia } from "../auth-middleware";
import { leerCuerpo } from "../validar";
import type { Deps, VariablesApp } from "../tipos";

const MAXIMO_CARACTERES = 1_000_000;
const MAXIMO_EXCEL_BYTES = 5_000_000;

const ConteoSchema = z.object({
  filas: z.array(z.object({
    materialId: z.string().min(1),
    color: z.string().trim().nullable().transform((c) => (c === "" ? null : c)),
    cantidad: z.number().min(0),
    /** La `revision` del saldo que se contó; `null` = no había saldo registrado. */
    revision: z.number().int().min(0).nullable(),
  })).min(1, "Completa al menos un conteo").max(500, "Registra el conteo en partes de hasta 500 filas"),
});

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
    const usuarioId = c.get("usuario")!.id;
    const lote = loteDeCarga(db);
    for (const f of filas) {
      if (f.accion !== "crea" && f.accion !== "actualiza") continue;
      const previo = filasStock.find((s) => s.materialId === f.materialId && normalizarTexto(s.color ?? "") === normalizarTexto(f.color ?? ""));
      lote.agregarSaldo(cambioDeSaldo(db, { materialId: f.materialId!, color: f.color, cantidad: f.cantidad!, previo, tipo: "carga_csv", usuarioId, ahora }));
      if (f.ubicacion && f.ubicacion !== f.ubicacionAntes) lote.agregar(db.update(material).set({ ubicacion: f.ubicacion }).where(eq(material.id, f.materialId!)));
    }
    const omitidas = await lote.aplicar();
    return c.json({ aplicado: true, errorGeneral: null, resumen, filas, omitidas });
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
    const usuarioId = c.get("usuario")!.id;
    const lote = loteDeCarga(db);
    for (const f of filas) {
      let materialId = f.materialId;
      if (!materialId) {
        const clave = normalizarTexto(f.material);
        materialId = idsNuevos.get(clave) ?? null;
        if (!materialId) {
          materialId = crypto.randomUUID();
          idsNuevos.set(clave, materialId);
          lote.agregar(db.insert(material).values({ id: materialId, nombre: f.material, tipo: f.tipo, unidadCompra: f.unidad, unidadConsumo: f.unidad, factorConversion: 1, merma: 0 }));
        }
      }
      if (f.accion === "sin_cambio") continue;
      const previo = f.materialId ? filasStock.find((s) => s.materialId === f.materialId && normalizarTexto(s.color ?? "") === normalizarTexto(f.color ?? "")) : undefined;
      lote.agregarSaldo(cambioDeSaldo(db, { materialId, color: f.color, cantidad: f.cantidad, previo, tipo: "carga_excel", usuarioId, ahora }));
    }
    const omitidas = await lote.aplicar();
    return c.json({ aplicado: true, ...salida, omitidas });
  });

  /** Conteo físico: registra juntas las cantidades contadas. Si algún saldo cambió desde que se abrió la lista, no se guarda ninguna. */
  r.post("/stock/conteo", guardia("stock.editar"), async (c) => {
    const { filas } = await leerCuerpo(c, ConteoSchema);
    const [materiales, filasStock] = await Promise.all([db.select().from(material), db.select().from(stock)]);
    const porId = new Map(materiales.map((m) => [m.id, m]));
    const vistas = new Set<string>();
    const cambios = filas.map((f) => {
      const m = porId.get(f.materialId);
      if (!m) throw new ErrorDominio("Material no encontrado", "no_encontrado");
      if (esUnidadEntera(m.unidadCompra) && !Number.isInteger(f.cantidad)) {
        throw new ErrorDominio(`${m.nombre} se cuenta en ${m.unidadCompra}s completas: la cantidad debe ser un número entero`);
      }
      const clave = JSON.stringify([f.materialId, normalizarTexto(f.color ?? "")]);
      if (vistas.has(clave)) throw new ErrorDominio(`${m.nombre} está repetido en el conteo`);
      vistas.add(clave);
      const previo = filasStock.find((s) => s.materialId === f.materialId && normalizarTexto(s.color ?? "") === normalizarTexto(f.color ?? ""));
      if ((previo?.revision ?? null) !== f.revision) {
        throw new ErrorDominio(`El saldo de ${m.nombre} cambió mientras contabas. No se guardó nada: vuelve a contar esa fila.`, "conflicto");
      }
      return { ...f, previo };
    });
    const ahora = new Date();
    const usuarioId = c.get("usuario")!.id;
    const lote = loteDeCarga(db);
    for (const f of cambios) {
      lote.agregarSaldo(cambioDeSaldo(db, { materialId: f.materialId, color: f.color, cantidad: f.cantidad, previo: f.previo, tipo: "conteo", usuarioId, ahora }));
    }
    const omitidas = await lote.aplicar();
    return c.json({ registradas: cambios.length - omitidas, omitidas });
  });

  return r;
}
