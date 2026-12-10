import { and, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { accesorioModelo, cambioEstadoItem, itemProyecto, material, modelo, optimizado, pieza, proyecto, stock, versionModelo } from "../db/schema";
import { ErrorDominio } from "../domain/errores";
import type { ItemCorte } from "../domain/listado-corte";
import {
  areaPiezasM2, explotarMateriales, verificarOptimizado,
  type ComponenteModelo, type ItemCalculo, type LineaRequerimiento, type ResultadoExplosion,
} from "../domain/explosion";
import type { ClaveColor } from "../domain/tipos";
import { avisoDeTipo } from "../domain/tipo-mueble";
import type { Config } from "./tipos";

const aprobado = (estado: string) => estado === "aprobado_tecnico" || estado === "liberado";

/** Carga de la base de datos lo que necesitan las funciones puras del dominio. */
export async function cargarCalculo(db: Db, proyectoId: string) {
  const [p] = await db.select().from(proyecto).where(eq(proyecto.id, proyectoId));
  if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
  const items = await db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId));
  const versiones = [...new Set(items.filter((i) => aprobado(i.estado)).map((i) => i.versionCongeladaId).filter((v): v is string => !!v))];
  const [piezas, accesorios, materiales, optimizados, stocks, cambios, modelosDeVersion] = await Promise.all([
    versiones.length ? db.select().from(pieza).where(inArray(pieza.versionModeloId, versiones)) : [],
    versiones.length ? db.select().from(accesorioModelo).where(inArray(accesorioModelo.versionModeloId, versiones)) : [],
    db.select().from(material),
    db.select().from(optimizado).where(eq(optimizado.proyectoId, proyectoId)),
    db.select().from(stock),
    items.length ? db.select({ desde: cambioEstadoItem.desde, hacia: cambioEstadoItem.hacia, creadoEn: cambioEstadoItem.creadoEn }).from(cambioEstadoItem).where(inArray(cambioEstadoItem.itemId, items.map((i) => i.id))) : [],
    versiones.length ? db.select({ versionId: versionModelo.id, categoria: modelo.categoria, nombre: modelo.nombre }).from(versionModelo).innerJoin(modelo, eq(modelo.id, versionModelo.modeloId)).where(inArray(versionModelo.id, versiones)) : [],
  ]);
  // Un ítem con el modelo de otro tipo de mueble (un anaquel con el de una mesa) no aporta piezas ni material hasta que se corrija el modelo.
  const modeloPorVersion = new Map(modelosDeVersion.map((m) => [m.versionId, m]));
  const modeloEquivocado = new Set(items.filter((i) => {
    const m = i.versionCongeladaId ? modeloPorVersion.get(i.versionCongeladaId) : undefined;
    return aprobado(i.estado) && !!m && avisoDeTipo(i.descripcion, m) !== null;
  }).map((i) => i.id));
  // Un optimizado queda viejo si, después de registrarlo, algún ítem entró o salió del conjunto de aprobados.
  // Pasar de aprobado a liberado (o al revés) no cambia las piezas, así que no cuenta.
  const ultimoCambioDeAprobados = Math.max(0, ...cambios.filter((c) => aprobado(c.desde) !== aprobado(c.hacia)).map((c) => c.creadoEn.getTime()));
  const nombre = new Map(materiales.map((m) => [m.id, m.nombre]));

  const itemsCalculo: ItemCalculo[] = items.map((i) => {
    const componentes: ComponenteModelo[] = !aprobado(i.estado) || modeloEquivocado.has(i.id) ? [] : [
      ...piezas.filter((x) => x.versionModeloId === i.versionCongeladaId).map((x) => ({
        materialId: x.materialId, origen: x.area, consumoPorUnidad: x.consumoPorUnidad, claveColor: x.claveColor,
        descripcion: x.nombre, cantidadPorUnidad: x.cantidadPorUnidad, largoMm: x.largoMm, anchoMm: x.anchoMm,
      })),
      ...accesorios.filter((x) => x.versionModeloId === i.versionCongeladaId).map((x) => ({
        materialId: x.materialId, origen: x.area, consumoPorUnidad: x.cantidadPorUnidad, claveColor: x.claveColor,
        descripcion: nombre.get(x.materialId) ?? x.materialId, cantidadPorUnidad: x.cantidadPorUnidad, largoMm: null, anchoMm: null,
      })),
    ];
    return { itemId: i.id, estado: i.estado, cantidad: i.cantidad, colores: i.colores as Partial<Record<ClaveColor, string>>, componentes };
  });

  // Piezas cortables (con material y medidas) de los ítems aprobados, para el listado de corte.
  const itemsCorte: ItemCorte[] = items.map((i) => ({
    itemId: i.id, estado: i.estado, cantidad: i.cantidad, colores: i.colores as Partial<Record<ClaveColor, string>>, versionId: i.versionCongeladaId,
    piezas: !aprobado(i.estado) || modeloEquivocado.has(i.id) ? [] : piezas
      .filter((x) => x.versionModeloId === i.versionCongeladaId && x.materialId && x.largoMm && x.anchoMm)
      .map((x) => ({
        descripcion: x.nombre, materialId: x.materialId!, claveColor: x.claveColor, largoMm: x.largoMm!, anchoMm: x.anchoMm!,
        cantidadPorUnidad: x.cantidadPorUnidad, respetarVeta: x.respetarVeta,
        cantoL1: x.cantoL1, cantoL2: x.cantoL2, cantoA1: x.cantoA1, cantoA2: x.cantoA2,
      })),
  }));

  return {
    proyecto: p, items, modeloEquivocado, itemsCalculo, itemsCorte, materiales, nombreDe: (id: string) => nombre.get(id) ?? id,
    optimizados: optimizados.map((o) => ({ materialId: o.materialId, color: o.color, cantidad: o.cantidad, desactualizado: o.registradoEn.getTime() < ultimoCambioDeAprobados })),
    stocks: stocks.map((s) => ({ materialId: s.materialId, color: s.color, cantidad: s.cantidad, actualizadoEn: s.actualizadoEn })),
  };
}
export type Calculo = Awaited<ReturnType<typeof cargarCalculo>>;

/** Optimizado frente al área real de piezas; null si no se puede calcular (sin plancha o sin piezas). */
export function detalleOptimizado(c: Calculo, materialId: string, color: string | null, planchas: number) {
  const m = c.materiales.find((x) => x.id === materialId);
  if (!m?.planchaLargoMm || !m.planchaAnchoMm) return null;
  const area = areaPiezasM2(c.itemsCalculo, materialId, color);
  if (area === 0) return null;
  const areaPlanchaM2 = (m.planchaLargoMm * m.planchaAnchoMm) / 1_000_000;
  return { areaPiezasM2: area, areaPlanchaM2, ...verificarOptimizado({ areaPiezasM2: area, areaPlanchaM2, planchas }) };
}

export const avisoDe = (c: Calculo, materialId: string, color: string | null, planchas: number) => detalleOptimizado(c, materialId, color, planchas)?.aviso ?? null;

export type LineaConNombre = LineaRequerimiento & { materialNombre: string; aviso: string | null };

type Prioridad = { id: string; fechaDespacho: Date | null; creadoEn: Date };
/** ¿Va `a` antes que `b` en la fila por el stock? Primero la entrega más cercana (sin fecha, al final); a igualdad, el más antiguo. */
export function vaAntes(a: Prioridad, b: Prioridad): boolean {
  const fa = a.fechaDespacho?.getTime() ?? Infinity, fb = b.fechaDespacho?.getTime() ?? Infinity;
  if (fa !== fb) return fa < fb;
  if (a.creadoEn.getTime() !== b.creadoEn.getTime()) return a.creadoEn < b.creadoEn;
  return a.id < b.id;
}

/**
 * Lo que ya tienen reservado los proyectos activos con ítems aprobados que van ANTES en la fila por el stock (ver `vaAntes`).
 * Solo cuentan los de delante: si cada proyecto descontara a todos los demás, dos proyectos que se disputan el mismo stock
 * pedirían comprar cada uno el faltante entero y se compraría el doble. Los archivados no cuentan.
 */
export async function comprometidoDeOtros(db: Db, config: Config, proyectoId: string): Promise<Comprometido> {
  const [yo] = await db.select({ id: proyecto.id, fechaDespacho: proyecto.fechaDespacho, creadoEn: proyecto.creadoEn }).from(proyecto).where(eq(proyecto.id, proyectoId));
  if (!yo) return [];
  const otros = (await db.select({ id: proyecto.id, fechaDespacho: proyecto.fechaDespacho, creadoEn: proyecto.creadoEn }).from(proyecto)
    .where(and(eq(proyecto.estado, "activo"), ne(proyecto.id, proyectoId)))).filter((o) => vaAntes(o, yo));
  const total: Comprometido = [];
  for (const o of otros) {
    const c = await cargarCalculo(db, o.id);
    if (!c.items.some((i) => aprobado(i.estado))) continue;
    for (const l of calcularRequerimiento(c, config).lineas) total.push({ materialId: l.materialId, color: l.color, cantidad: l.requerido });
  }
  return total;
}
export type Comprometido = { materialId: string; color: string | null; cantidad: number }[];

export function calcularRequerimiento(c: Calculo, config: Config, comprometido: Comprometido = []): Omit<ResultadoExplosion, "lineas"> & { lineas: LineaConNombre[] } {
  const r = explotarMateriales({
    comprometido,
    items: c.itemsCalculo,
    materiales: c.materiales.map((m) => ({ id: m.id, nombre: m.nombre, factorConversion: m.factorConversion, merma: m.merma })),
    optimizados: c.optimizados, stocks: c.stocks, ahora: new Date(), diasStockVigente: config.diasStockVigente,
  });
  return {
    ...r,
    sinConsumo: r.sinConsumo.map((p) => ({ ...p, materialNombre: c.nombreDe(p.materialId) })),
    lineas: r.lineas.map((l) => ({
      ...l, materialNombre: c.nombreDe(l.materialId),
      aviso: l.optimizado === null ? null : avisoDe(c, l.materialId, l.color, l.optimizado),
    })),
  };
}
