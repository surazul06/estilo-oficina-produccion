import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { archivo, material, optimizado, usuario } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { piezasPorArea } from "../../domain/explosion";
import { normalizarTexto } from "../../domain/texto";
import { aCsv, aCsvOptimizador, listadoCorte, metrosCanto } from "../../domain/listado-corte";
import { etiquetasDeItem } from "../../domain/etiquetas";
import { aCsvCompras, listaDeCompras, textoCompras } from "../../domain/compras";
import { enlaceWhatsApp, resumenWhatsApp } from "../../domain/whatsapp";
import { calcularAvance } from "../avance";
import { avisoDe, calcularRequerimiento, cargarCalculo, comprometidoDeOtros, detalleOptimizado } from "../calculo";
import { urlDeArchivo } from "../imagenes";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const Optimizado = z.object({
  materialId: z.string().min(1),
  color: z.string().trim().nullable().transform((c) => (c === "" ? null : c)),
  cantidad: z.number().positive(),
  archivoId: z.string().min(1).nullish(),
});

const redondear = (n: number) => String(Math.round(n * 100) / 100);

export function rutasRequerimiento({ db, config, almacen }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.get("/:id/avance", requiereSesion, async (c) => c.json(await calcularAvance(db, almacen, config, c.req.param("id"))));

  r.get("/:id/requerimiento", requiereSesion, async (c) =>
    c.json(calcularRequerimiento(await cargarCalculo(db, c.req.param("id")), config, await comprometidoDeOtros(db, config, c.req.param("id")))));

  // Todo lo de la optimización en un solo lugar: lo estimado, lo optimizado, quién y cuándo lo registró, el archivo del resultado y el chequeo contra el área de piezas.
  r.get("/:id/optimizacion", requiereSesion, async (c) => {
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const lineas = calcularRequerimiento(calculo, config, await comprometidoDeOtros(db, config, calculo.proyecto.id)).lineas;
    const registros = await db.select({ o: optimizado, quien: usuario.nombre, a: archivo })
      .from(optimizado).leftJoin(usuario, eq(usuario.id, optimizado.registradoPor)).leftJoin(archivo, eq(archivo.id, optimizado.archivoId))
      .where(eq(optimizado.proyectoId, calculo.proyecto.id));
    const unidades = new Map((await db.select({ id: material.id, unidadCompra: material.unidadCompra }).from(material)).map((m) => [m.id, m.unidadCompra]));
    return c.json({
      lineas: await Promise.all(lineas.map(async (l) => {
        const reg = registros.find((x) => x.o.materialId === l.materialId && normalizarTexto(x.o.color ?? "") === normalizarTexto(l.color ?? ""));
        const url = reg?.a ? await urlDeArchivo(almacen, reg.a) : null;
        return {
          materialId: l.materialId, materialNombre: l.materialNombre, unidadCompra: unidades.get(l.materialId) ?? "", color: l.color,
          estimado: l.estimado, optimizado: l.optimizado, requerido: l.requerido, desactualizado: l.optimizadoDesactualizado,
          registradoPor: reg?.quien ?? null, registradoEn: reg?.o.registradoEn ?? null,
          archivo: reg?.a ? { id: reg.a.id, tipo: reg.a.tipo, nombre: reg.a.nombreOriginal, url } : null,
          detalle: l.optimizado === null ? null : detalleOptimizado(calculo, l.materialId, l.color, l.optimizado),
        };
      })),
    });
  });

  r.put("/:id/optimizado", guardia("optimizado.registrar"), async (c) => {
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const { materialId, color, cantidad, archivoId } = await leerCuerpo(c, Optimizado);
    const [m] = await db.select({ id: material.id }).from(material).where(eq(material.id, materialId));
    if (!m) throw new ErrorDominio("Material no encontrado");
    if (archivoId) {
      const [a] = await db.select({ id: archivo.id }).from(archivo).where(eq(archivo.id, archivoId));
      if (!a) throw new ErrorDominio("Archivo no encontrado");
    }
    const proyectoId = calculo.proyecto.id;
    // "Negro" y "negro" son el mismo color: se actualiza la fila existente en vez de crear otra.
    const delMaterial = await db.select().from(optimizado).where(and(eq(optimizado.proyectoId, proyectoId), eq(optimizado.materialId, materialId)));
    const previo = delMaterial.find((o) => normalizarTexto(o.color ?? "") === normalizarTexto(color ?? ""));
    const datos = { color, cantidad, archivoId: archivoId ?? null, registradoPor: c.get("usuario")!.id, registradoEn: new Date() };
    if (previo) await db.update(optimizado).set(datos).where(eq(optimizado.id, previo.id));
    else await db.insert(optimizado).values({ proyectoId, materialId, ...datos });
    return c.json({ materialId, color, cantidad, archivoId: datos.archivoId, aviso: avisoDe(calculo, materialId, color, cantidad) });
  });

  r.get("/:id/trabajo", requiereSesion, async (c) => {
    const area = c.req.query("area");
    if (area !== "melamina" && area !== "metal") throw new ErrorDominio("El área debe ser melamina o metal");
    const calculo = await cargarCalculo(db, c.req.param("id"));
    // Con la liberación activa Planta solo ve lo que Coordinación liberó.
    const visibles = calculo.itemsCalculo.filter((i) => (config.liberacionActiva ? i.estado === "liberado" : true));
    const descripcion = new Map(calculo.items.map((i) => [i.id, i.descripcion]));
    return c.json(piezasPorArea(visibles, area).map((l) => ({ ...l, itemDescripcion: descripcion.get(l.itemId) ?? "" })));
  });

  r.get("/:id/listado-corte", requiereSesion, async (c) => {
    const materialId = c.req.query("materialId");
    if (!materialId) throw new ErrorDominio("Indica el materialId del que quieres el listado");
    const color = c.req.query("color")?.trim() || null;
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const filas = listadoCorte(calculo.itemsCorte, materialId, color);
    if (c.req.query("formato") === "csv") {
      return new Response(aCsv(filas), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="listado-de-piezas.csv"' } });
    }
    if (c.req.query("formato") === "optimizador") {
      const nombre = calculo.materiales.find((m) => m.id === materialId)?.nombre ?? materialId;
      return new Response(aCsvOptimizador(filas, color ? `${nombre} ${color}` : nombre), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="listado-para-optimizador.csv"' } });
    }
    return c.json({ filas, metrosCanto: metrosCanto(filas) });
  });

  // Qué comprar (en unidades enteras) y qué confirmar con Almacén, con el texto listo para WhatsApp o el CSV para el proveedor.
  r.get("/:id/compras", requiereSesion, async (c) => {
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const { lineas } = calcularRequerimiento(calculo, config, await comprometidoDeOtros(db, config, c.req.param("id")));
    const unidad = new Map(calculo.materiales.map((m) => [m.id, m.unidadCompra]));
    const lista = listaDeCompras(lineas.map((l) => ({
      materialNombre: l.materialNombre, color: l.color, unidad: unidad.get(l.materialId) ?? "", requerido: l.requerido,
      stock: l.stock, faltante: l.faltante, stockDesactualizado: l.stockDesactualizado,
    })));
    if (c.req.query("formato") === "csv") {
      return new Response(aCsvCompras(lista), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="lista-de-compras.csv"' } });
    }
    return c.json({ ...lista, whatsapp: enlaceWhatsApp(textoCompras(calculo.proyecto.nombre, lista)) });
  });

  // Etiquetas para pegar en cada pieza cortada. Se recorta a 2000 por pedido: imprimir más de una vez es mejor que colgar la pantalla.
  r.get("/:id/etiquetas", requiereSesion, async (c) => {
    const LIMITE = 2000;
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const descripcion = new Map(calculo.items.map((i) => [i.id, i.descripcion]));
    const porItem = calculo.itemsCorte.map((i) => ({ id: i.itemId, etiquetas: etiquetasDeItem(i, calculo.nombreDe) })).filter((x) => x.etiquetas.length > 0);
    const pedido = c.req.query("itemId");
    const todas = porItem.filter((x) => !pedido || x.id === pedido).flatMap((x) => x.etiquetas.map((e) => ({ ...e, itemDescripcion: descripcion.get(x.id) ?? "" })));
    return c.json({
      proyecto: { nombre: calculo.proyecto.nombre, codigoOp: calculo.proyecto.codigoOp },
      items: porItem.map((x) => ({ id: x.id, descripcion: descripcion.get(x.id) ?? "", etiquetas: x.etiquetas.length })),
      etiquetas: todas.slice(0, LIMITE), recortado: todas.length > LIMITE,
    });
  });

  r.get("/:id/resumen", requiereSesion, async (c) => {
    const calculo = await cargarCalculo(db, c.req.param("id"));
    const { lineas } = calcularRequerimiento(calculo, config, await comprometidoDeOtros(db, config, c.req.param("id")));
    const etiqueta = (l: { materialNombre: string; color: string | null }) => `${l.materialNombre}${l.color ? ` (${l.color})` : ""}`;
    const faltantes = lineas.filter((l) => (l.faltante ?? 0) > 0).map((l) => `${etiqueta(l)}: ${redondear(l.faltante!)}`);
    // Sin stock cargado o con stock viejo no se puede afirmar que no falte nada.
    const sinDatoStock = lineas.filter((l) => l.stock === null || l.stockDesactualizado).map(etiqueta);
    const optimizadosPorRevisar = lineas.filter((l) => l.optimizadoDesactualizado || l.aviso === "por_debajo_del_minimo" || l.aviso === "muy_ajustado").map(etiqueta);
    const itemsAprobados = calculo.items.filter((i) => i.estado === "aprobado_tecnico" || i.estado === "liberado").length;
    const texto = resumenWhatsApp({ proyecto: calculo.proyecto.nombre, itemsAprobados, itemsTotal: calculo.items.length, faltantes, sinDatoStock, optimizadosPorRevisar });
    return c.json({
      itemsAprobados, itemsTotal: calculo.items.length,
      materialesConFaltante: faltantes.length, materialesSinDatoDeStock: sinDatoStock.length, optimizadosPorRevisar: optimizadosPorRevisar.length,
      whatsapp: enlaceWhatsApp(texto),
    });
  });

  return r;
}
