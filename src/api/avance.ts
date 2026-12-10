import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { accesorioModelo, avanceEstacion, avanceItem, despacho, modelo, pieza, versionModelo } from "../db/schema";
import { areasDeItem, avanceProyecto, porcentajeItem, tiempoRestante } from "../domain/avance";
import { resumenDespacho } from "../domain/despacho";
import { ESTACIONES, resumenDeArea } from "../domain/estaciones";
import { necesidadesPorItem } from "../domain/explosion";
import { avisoDeAreas, avisoDeTipo, tipoDeMueble } from "../domain/tipo-mueble";
import type { Area } from "../domain/tipos";
import type { AlmacenArchivos } from "./archivos";
import { calcularRequerimiento, cargarCalculo, comprometidoDeOtros } from "./calculo";
import { urlsDeArchivos } from "./imagenes";
import type { Config } from "./tipos";

/** Áreas de producción de un ítem: las que traen las piezas y accesorios de su versión congelada. */
export async function areasDelItem(db: Db, it: { versionCongeladaId: string | null }): Promise<Area[]> {
  if (!it.versionCongeladaId) return [];
  const piezas = await db.select({ origen: pieza.area }).from(pieza).where(eq(pieza.versionModeloId, it.versionCongeladaId));
  const accesorios = await db.select({ origen: accesorioModelo.area }).from(accesorioModelo).where(eq(accesorioModelo.versionModeloId, it.versionCongeladaId));
  return areasDeItem([...piezas, ...accesorios]);
}

/** Unidades del ítem que ya pasaron la última estación de TODAS sus áreas (las que se pueden despachar); null si no tiene áreas. */
export async function unidadesListas(db: Db, it: { id: string; cantidad: number; versionCongeladaId: string | null }): Promise<number | null> {
  const areas = await areasDelItem(db, it);
  if (areas.length === 0) return null;
  const filas = await db.select().from(avanceEstacion).where(eq(avanceEstacion.itemId, it.id));
  const ultima = (a: Area) => filas.find((f) => f.area === a && f.estacion === ESTACIONES[a].at(-1))?.terminadas ?? 0;
  return Math.min(it.cantidad, ...areas.map(ultima));
}

/** Un ítem cuenta para el avance si Planta ya puede trabajarlo: aprobado, o liberado si la liberación está activa. */
export const visibleParaPlanta = (estado: string, config: Config) =>
  config.liberacionActiva ? estado === "liberado" : estado === "aprobado_tecnico" || estado === "liberado";

export async function calcularAvance(db: Db, almacen: AlmacenArchivos, config: Config, proyectoId: string) {
  const calculo = await cargarCalculo(db, proyectoId);
  const ahora = new Date();
  const requerimiento = calcularRequerimiento(calculo, config, await comprometidoDeOtros(db, config, proyectoId));
  const itemIds = calculo.items.map((i) => i.id);
  const filas = itemIds.length ? await db.select().from(avanceItem).where(inArray(avanceItem.itemId, itemIds)) : [];
  const despachos = itemIds.length ? await db.select({ itemId: despacho.itemId, cantidad: despacho.cantidad }).from(despacho).where(and(inArray(despacho.itemId, itemIds), isNull(despacho.anuladoEn))) : [];
  const estaciones = itemIds.length ? await db.select().from(avanceEstacion).where(inArray(avanceEstacion.itemId, itemIds)) : [];

  // Modelo de cada ítem, para mostrar su nombre y su foto referencial.
  const versionIds = [...new Set(calculo.items.map((i) => i.versionCongeladaId ?? i.versionModeloId).filter((v): v is string => !!v))];
  const versiones = versionIds.length ? await db.select({ id: versionModelo.id, modeloId: versionModelo.modeloId }).from(versionModelo).where(inArray(versionModelo.id, versionIds)) : [];
  const modelos = versiones.length ? await db.select().from(modelo).where(inArray(modelo.id, [...new Set(versiones.map((v) => v.modeloId))])) : [];
  // Áreas del modelo de cada ítem (también de los que aún no se aprueban, que no traen componentes en el cálculo).
  const [piezasModelo, accesoriosModelo] = versionIds.length
    ? await Promise.all([
      db.select({ version: pieza.versionModeloId, origen: pieza.area }).from(pieza).where(inArray(pieza.versionModeloId, versionIds)),
      db.select({ version: accesorioModelo.versionModeloId, origen: accesorioModelo.area }).from(accesorioModelo).where(inArray(accesorioModelo.versionModeloId, versionIds)),
    ])
    : [[], []];
  const urls = await urlsDeArchivos(db, almacen, [...modelos.map((m) => m.imagenArchivoId), ...calculo.materiales.map((m) => m.imagenArchivoId), ...calculo.items.flatMap((i) => [i.imagenArchivoId, i.fichaArchivoId])]);

  const necesidades = necesidadesPorItem(calculo.itemsCalculo.filter((i) => visibleParaPlanta(i.estado, config)), requerimiento.lineas, calculo.materiales.map((m) => ({ id: m.id, nombre: m.nombre, factorConversion: m.factorConversion, merma: m.merma })));
  const material = new Map(calculo.materiales.map((m) => [m.id, m]));

  const items = calculo.items.map((it) => {
    const visible = visibleParaPlanta(it.estado, config);
    const componentes = calculo.itemsCalculo.find((x) => x.itemId === it.id)!.componentes;
    const areas = visible ? areasDeItem(componentes) : [];
    const registros = filas.filter((f) => f.itemId === it.id);
    // Por área: lo anotado en cada estación y el avance equivalente (promedio de las estaciones).
    const resumenes = new Map(areas.map((ar) => [ar, resumenDeArea(ar, Object.fromEntries(estaciones.filter((e) => e.itemId === it.id && e.area === ar).map((e) => [e.estacion, e.terminadas])), it.cantidad)]));
    const terminadas = Object.fromEntries(areas.map((ar) => [ar, resumenes.get(ar)!.equivalente])) as Partial<Record<Area, number>>;
    const versionDelItem = it.versionCongeladaId ?? it.versionModeloId;
    const areasModelo = areasDeItem([...piezasModelo, ...accesoriosModelo].filter((x) => x.version === versionDelItem));
    const mod = modelos.find((m) => m.id === versiones.find((v) => v.id === (it.versionCongeladaId ?? it.versionModeloId))?.modeloId);
    // Si el modelo es de otro tipo de mueble (un anaquel con el modelo de una mesa), su foto no sirve para este ítem.
    const avisoTipo = mod ? avisoDeTipo(it.descripcion, mod) : null;
    return {
      itemId: it.id, descripcion: it.descripcion, cantidad: it.cantidad, estado: it.estado, aprobado: visible,
      despachadas: resumenDespacho(it.cantidad, despachos.filter((d) => d.itemId === it.id)).despachadas,
      porcentaje: porcentajeItem(areas, terminadas, it.cantidad),
      areas: areas.map((a) => {
        const r = resumenes.get(a)!;
        return { area: a, estaciones: r.estaciones, terminadas: r.terminadas, equivalente: r.equivalente, cantidad: it.cantidad, estado: r.estado, horasEstimadas: registros.find((f) => f.area === a)?.horasEstimadas ?? null };
      }),
      // Qué tipo de mueble es y de qué áreas es su modelo, para que se vea de un vistazo (y se avise si no cuadra con la OP).
      tipo: (mod ? tipoDeMueble(mod.categoria) : "otro") !== "otro" ? tipoDeMueble(mod!.categoria) : tipoDeMueble(it.descripcion),
      areasModelo,
      // Primero el desajuste de tipo (anaquel con el modelo de una mesa) y, si no hay, el de materiales.
      aviso: avisoTipo ?? avisoDeAreas(it.descripcion, areasModelo),
      // Aprobado con el modelo de otro tipo de mueble: no cuenta como trabajo ni como material hasta corregir el modelo.
      modeloEquivocado: calculo.modeloEquivocado.has(it.id),
      modeloNombre: mod?.nombre ?? null,
      // La foto del modelo de la biblioteca manda; si no tiene, la imagen sacada de la OP. La ficha es la página de este ítem.
      imagenUrl: (mod?.imagenArchivoId && !avisoTipo ? urls.get(mod.imagenArchivoId) : undefined) ?? (it.imagenArchivoId ? urls.get(it.imagenArchivoId) : undefined) ?? null,
      fichaUrl: it.fichaArchivoId ? urls.get(it.fichaArchivoId) ?? null : null,
      necesidades: (necesidades[it.id] ?? []).map((n) => {
        const m = material.get(n.materialId);
        return { ...n, materialNombre: m?.nombre ?? n.materialId, tipo: m?.tipo ?? null, imagenUrl: m?.imagenArchivoId ? urls.get(m.imagenArchivoId) ?? null : null };
      }),
    };
  });

  const unidades = items.reduce((s, i) => s + i.cantidad, 0);
  const despachadas = items.reduce((s, i) => s + i.despachadas, 0);
  return {
    // Lo despachado cuenta sobre TODAS las unidades del proyecto: «entregado» solo si salió todo.
    despacho: { unidades, despachadas, completo: unidades > 0 && despachadas >= unidades },
    general: avanceProyecto(items.map((i) => ({ aprobado: i.aprobado, cantidad: i.cantidad, porcentaje: i.porcentaje }))),
    tiempo: {
      fechaEntrega: calculo.proyecto.fechaDespacho,
      ...tiempoRestante({ areas: items.flatMap((i) => i.areas.map((x) => ({ terminadas: x.equivalente, cantidad: x.cantidad, horasEstimadas: x.horasEstimadas }))), fechaEntrega: calculo.proyecto.fechaDespacho, ahora }),
    },
    items,
  };
}
