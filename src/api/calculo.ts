import { and, eq, inArray, or } from "drizzle-orm";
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

const agrupar = <T>(filas: T[], clave: (f: T) => string): Map<string, T[]> => {
  const grupos = new Map<string, T[]>();
  for (const f of filas) { const g = grupos.get(clave(f)); if (g) g.push(f); else grupos.set(clave(f), [f]); }
  return grupos;
};

/** Carga de la base de datos lo que necesitan las funciones puras del dominio, de varios proyectos con las mismas consultas que para uno. */
export async function cargarCalculos(db: Db, proyectoIds: string[]) {
  const deLosProyectos = inArray(itemProyecto.proyectoId, proyectoIds);
  // Las versiones salen de una subconsulta: así ninguna consulta espera a otra.
  const versiones = db.select({ id: itemProyecto.versionCongeladaId }).from(itemProyecto).where(and(deLosProyectos, inArray(itemProyecto.estado, ["aprobado_tecnico", "liberado"])));
  const [proyectos, items, piezas, accesorios, materiales, optimizados, stocks, cambios, modelosDeVersion] = await Promise.all([
    db.select().from(proyecto).where(inArray(proyecto.id, proyectoIds)),
    db.select().from(itemProyecto).where(deLosProyectos),
    db.select().from(pieza).where(inArray(pieza.versionModeloId, versiones)),
    db.select().from(accesorioModelo).where(inArray(accesorioModelo.versionModeloId, versiones)),
    db.select().from(material),
    db.select().from(optimizado).where(inArray(optimizado.proyectoId, proyectoIds)),
    db.select().from(stock),
    db.select({ proyectoId: itemProyecto.proyectoId, desde: cambioEstadoItem.desde, hacia: cambioEstadoItem.hacia, creadoEn: cambioEstadoItem.creadoEn })
      .from(cambioEstadoItem).innerJoin(itemProyecto, eq(itemProyecto.id, cambioEstadoItem.itemId)).where(deLosProyectos),
    db.select({ versionId: versionModelo.id, categoria: modelo.categoria, nombre: modelo.nombre }).from(versionModelo).innerJoin(modelo, eq(modelo.id, versionModelo.modeloId)).where(inArray(versionModelo.id, versiones)),
  ]);
  const comunes = {
    materiales, nombre: new Map(materiales.map((m) => [m.id, m.nombre])), modeloPorVersion: new Map(modelosDeVersion.map((m) => [m.versionId, m])),
    piezasDe: agrupar(piezas, (x) => x.versionModeloId), accesoriosDe: agrupar(accesorios, (x) => x.versionModeloId),
    stocks: stocks.map((s) => ({ materialId: s.materialId, color: s.color, cantidad: s.cantidad, actualizadoEn: s.actualizadoEn })),
  };
  const [itemsDe, optimizadosDe, cambiosDe] = [agrupar(items, (i) => i.proyectoId), agrupar(optimizados, (o) => o.proyectoId), agrupar(cambios, (c) => c.proyectoId)];
  return new Map(proyectos.map((p) => [p.id, armarCalculo(p, itemsDe.get(p.id) ?? [], optimizadosDe.get(p.id) ?? [], cambiosDe.get(p.id) ?? [], comunes)]));
}

export async function cargarCalculo(db: Db, proyectoId: string): Promise<Calculo> {
  const calculo = (await cargarCalculos(db, [proyectoId])).get(proyectoId);
  if (!calculo) throw noEncontrado();
  return calculo;
}
const noEncontrado = () => new ErrorDominio("Proyecto no encontrado", "no_encontrado");

interface Comunes {
  materiales: (typeof material.$inferSelect)[]; nombre: Map<string, string>; modeloPorVersion: Map<string, { categoria: string; nombre: string }>;
  piezasDe: Map<string, (typeof pieza.$inferSelect)[]>; accesoriosDe: Map<string, (typeof accesorioModelo.$inferSelect)[]>;
  stocks: { materialId: string; color: string | null; cantidad: number; actualizadoEn: Date }[];
}

/** Arma el cálculo de un proyecto con lo ya leído de la base. */
function armarCalculo(
  p: typeof proyecto.$inferSelect, items: (typeof itemProyecto.$inferSelect)[], optimizados: (typeof optimizado.$inferSelect)[],
  cambios: Pick<typeof cambioEstadoItem.$inferSelect, "desde" | "hacia" | "creadoEn">[], { materiales, nombre, modeloPorVersion, piezasDe, accesoriosDe, stocks }: Comunes,
) {
  // Un ítem con el modelo de otro tipo de mueble (un anaquel con el de una mesa) no aporta piezas ni material hasta que se corrija el modelo.
  const modeloEquivocado = new Set(items.filter((i) => {
    const m = i.versionCongeladaId ? modeloPorVersion.get(i.versionCongeladaId) : undefined;
    return aprobado(i.estado) && !!m && avisoDeTipo(i.descripcion, m) !== null;
  }).map((i) => i.id));
  // Un optimizado queda viejo si, después de registrarlo, algún ítem entró o salió del conjunto de aprobados.
  // Pasar de aprobado a liberado (o al revés) no cambia las piezas, así que no cuenta.
  const ultimoCambioDeAprobados = Math.max(0, ...cambios.filter((c) => aprobado(c.desde) !== aprobado(c.hacia)).map((c) => c.creadoEn.getTime()));

  const itemsCalculo: ItemCalculo[] = items.map((i) => {
    const componentes: ComponenteModelo[] = !aprobado(i.estado) || modeloEquivocado.has(i.id) ? [] : [
      ...(piezasDe.get(i.versionCongeladaId ?? "") ?? []).map((x) => ({
        materialId: x.materialId, origen: x.area, consumoPorUnidad: x.consumoPorUnidad, claveColor: x.claveColor,
        descripcion: x.nombre, cantidadPorUnidad: x.cantidadPorUnidad, largoMm: x.largoMm, anchoMm: x.anchoMm,
      })),
      ...(accesoriosDe.get(i.versionCongeladaId ?? "") ?? []).map((x) => ({
        materialId: x.materialId, origen: x.area, consumoPorUnidad: x.cantidadPorUnidad, claveColor: x.claveColor,
        descripcion: nombre.get(x.materialId) ?? x.materialId, cantidadPorUnidad: x.cantidadPorUnidad, largoMm: null, anchoMm: null,
      })),
    ];
    return { itemId: i.id, estado: i.estado, cantidad: i.cantidad, colores: i.colores as Partial<Record<ClaveColor, string>>, componentes };
  });

  // Piezas cortables (con material y medidas) de los ítems aprobados, para el listado de corte.
  const itemsCorte: ItemCorte[] = items.map((i) => ({
    itemId: i.id, estado: i.estado, cantidad: i.cantidad, colores: i.colores as Partial<Record<ClaveColor, string>>, versionId: i.versionCongeladaId,
    piezas: !aprobado(i.estado) || modeloEquivocado.has(i.id) ? [] : (piezasDe.get(i.versionCongeladaId ?? "") ?? [])
      .filter((x) => x.materialId && x.largoMm && x.anchoMm)
      .map((x) => ({
        descripcion: x.nombre, materialId: x.materialId!, claveColor: x.claveColor, largoMm: x.largoMm!, anchoMm: x.anchoMm!,
        cantidadPorUnidad: x.cantidadPorUnidad, respetarVeta: x.respetarVeta,
        cantoL1: x.cantoL1, cantoL2: x.cantoL2, cantoA1: x.cantoA1, cantoA2: x.cantoA2,
      })),
  }));

  return {
    proyecto: p, items, modeloEquivocado, itemsCalculo, itemsCorte, materiales, nombreDe: (id: string) => nombre.get(id) ?? id,
    optimizados: optimizados.map((o) => ({ materialId: o.materialId, color: o.color, cantidad: o.cantidad, desactualizado: o.registradoEn.getTime() < ultimoCambioDeAprobados })),
    stocks,
  };
}
export type Calculo = ReturnType<typeof armarCalculo>;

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
 * El cálculo y el requerimiento de cada proyecto pedido. Cada uno descuenta del stock lo que ya tienen reservado los proyectos activos
 * con ítems aprobados que van ANTES en la fila (ver `vaAntes`). Solo cuentan los de delante: si cada proyecto descontara a todos los demás,
 * dos proyectos que se disputan el mismo stock pedirían comprar cada uno el faltante entero y se compraría el doble. Los archivados no cuentan.
 * Cada proyecto se lee y se calcula una sola vez, aunque esté delante de varios.
 */
export async function requerimientosDe(db: Db, config: Config, proyectoIds: string[]) {
  const filas = await db.select({ id: proyecto.id, estado: proyecto.estado, fechaDespacho: proyecto.fechaDespacho, creadoEn: proyecto.creadoEn }).from(proyecto)
    .where(or(eq(proyecto.estado, "activo"), inArray(proyecto.id, proyectoIds)));
  const activos = filas.filter((p) => p.estado === "activo");
  const delante = new Map(filas.filter((p) => proyectoIds.includes(p.id)).map((yo) => [yo.id, activos.filter((o) => o.id !== yo.id && vaAntes(o, yo))]));
  if (proyectoIds.some((id) => !delante.has(id))) throw noEncontrado();

  const calculos = await cargarCalculos(db, [...new Set([...proyectoIds, ...[...delante.values()].flat().map((o) => o.id)])]);
  const reservado = new Map<string, Comprometido>();
  const reservadoPor = (id: string): Comprometido => {
    let r = reservado.get(id);
    if (!r) {
      const c = calculos.get(id); // puede faltar si lo eliminaron entre las dos lecturas
      r = c?.items.some((i) => aprobado(i.estado)) ? calcularRequerimiento(c, config).lineas.map((l) => ({ materialId: l.materialId, color: l.color, cantidad: l.requerido })) : [];
      reservado.set(id, r);
    }
    return r;
  };
  return new Map(proyectoIds.map((id) => {
    const calculo = calculos.get(id);
    if (!calculo) throw noEncontrado();
    return [id, { calculo, requerimiento: calcularRequerimiento(calculo, config, delante.get(id)!.flatMap((o) => reservadoPor(o.id))) }];
  }));
}

export const requerimientoDe = async (db: Db, config: Config, proyectoId: string) => (await requerimientosDe(db, config, [proyectoId])).get(proyectoId)!;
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

/** Cuántos materiales faltan y de cuántos no se puede saber (sin stock cargado o con stock viejo). */
export const resumenDeMateriales = (lineas: LineaConNombre[]) => ({
  materialesConFaltante: lineas.filter((l) => (l.faltante ?? 0) > 0).length,
  materialesSinDatoStock: lineas.filter((l) => l.stock === null || l.stockDesactualizado).length,
});
