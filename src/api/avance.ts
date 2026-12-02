import { inArray } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { accesorioModelo, avanceItem, modelo, pieza, versionModelo } from "../db/schema";
import { areasDeItem, avanceProyecto, estadoDeArea, porcentajeItem, tiempoRestante } from "../domain/avance";
import { necesidadesPorItem } from "../domain/explosion";
import { avisoDeAreas, tipoDeMueble } from "../domain/tipo-mueble";
import type { Area } from "../domain/tipos";
import type { AlmacenArchivos } from "./archivos";
import { calcularRequerimiento, cargarCalculo, comprometidoDeOtros } from "./calculo";
import { urlsDeArchivos } from "./imagenes";
import type { Config } from "./tipos";

/** Un ítem cuenta para el avance si Planta ya puede trabajarlo: aprobado, o liberado si la liberación está activa. */
export const visibleParaPlanta = (estado: string, config: Config) =>
  config.liberacionActiva ? estado === "liberado" : estado === "aprobado_tecnico" || estado === "liberado";

export async function calcularAvance(db: Db, almacen: AlmacenArchivos, config: Config, proyectoId: string) {
  const calculo = await cargarCalculo(db, proyectoId);
  const ahora = new Date();
  const requerimiento = calcularRequerimiento(calculo, config, await comprometidoDeOtros(db, config, proyectoId));
  const itemIds = calculo.items.map((i) => i.id);
  const filas = itemIds.length ? await db.select().from(avanceItem).where(inArray(avanceItem.itemId, itemIds)) : [];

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
    const terminadas = Object.fromEntries(registros.map((f) => [f.area, f.terminadas])) as Partial<Record<Area, number>>;
    const versionDelItem = it.versionCongeladaId ?? it.versionModeloId;
    const areasModelo = areasDeItem([...piezasModelo, ...accesoriosModelo].filter((x) => x.version === versionDelItem));
    const mod = modelos.find((m) => m.id === versiones.find((v) => v.id === (it.versionCongeladaId ?? it.versionModeloId))?.modeloId);
    return {
      itemId: it.id, descripcion: it.descripcion, cantidad: it.cantidad, estado: it.estado, aprobado: visible,
      porcentaje: porcentajeItem(areas, terminadas, it.cantidad),
      areas: areas.map((a) => ({ area: a, terminadas: Math.min(terminadas[a] ?? 0, it.cantidad), cantidad: it.cantidad, estado: estadoDeArea(terminadas[a] ?? 0, it.cantidad), horasEstimadas: registros.find((f) => f.area === a)?.horasEstimadas ?? null })),
      // Qué tipo de mueble es y de qué áreas es su modelo, para que se vea de un vistazo (y se avise si no cuadra con la OP).
      tipo: (mod ? tipoDeMueble(mod.categoria) : "otro") !== "otro" ? tipoDeMueble(mod!.categoria) : tipoDeMueble(it.descripcion),
      areasModelo,
      aviso: avisoDeAreas(it.descripcion, areasModelo),
      modeloNombre: mod?.nombre ?? null,
      // La foto del modelo de la biblioteca manda; si no tiene, la imagen sacada de la OP. La ficha es la página de este ítem.
      imagenUrl: (mod?.imagenArchivoId ? urls.get(mod.imagenArchivoId) : undefined) ?? (it.imagenArchivoId ? urls.get(it.imagenArchivoId) : undefined) ?? null,
      fichaUrl: it.fichaArchivoId ? urls.get(it.fichaArchivoId) ?? null : null,
      necesidades: (necesidades[it.id] ?? []).map((n) => {
        const m = material.get(n.materialId);
        return { ...n, materialNombre: m?.nombre ?? n.materialId, tipo: m?.tipo ?? null, imagenUrl: m?.imagenArchivoId ? urls.get(m.imagenArchivoId) ?? null : null };
      }),
    };
  });

  return {
    general: avanceProyecto(items.map((i) => ({ aprobado: i.aprobado, cantidad: i.cantidad, porcentaje: i.porcentaje }))),
    tiempo: {
      fechaEntrega: calculo.proyecto.fechaDespacho,
      ...tiempoRestante({ areas: items.flatMap((i) => i.areas.map((x) => ({ terminadas: x.terminadas, cantidad: x.cantidad, horasEstimadas: x.horasEstimadas }))), fechaEntrega: calculo.proyecto.fechaDespacho, ahora }),
    },
    items,
  };
}
