import { inArray } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { avanceItem, modelo, versionModelo } from "../db/schema";
import { areasDeItem, avanceProyecto, porcentajeItem, tiempoRestante, type EstadoAvance } from "../domain/avance";
import { necesidadesPorItem } from "../domain/explosion";
import type { Area } from "../domain/tipos";
import type { AlmacenArchivos } from "./archivos";
import { calcularRequerimiento, cargarCalculo } from "./calculo";
import { urlsDeArchivos } from "./imagenes";
import type { Config } from "./tipos";

/** Un ítem cuenta para el avance si Planta ya puede trabajarlo: aprobado, o liberado si la liberación está activa. */
export const visibleParaPlanta = (estado: string, config: Config) =>
  config.liberacionActiva ? estado === "liberado" : estado === "aprobado_tecnico" || estado === "liberado";

export async function calcularAvance(db: Db, almacen: AlmacenArchivos, config: Config, proyectoId: string) {
  const calculo = await cargarCalculo(db, proyectoId);
  const ahora = new Date();
  const requerimiento = calcularRequerimiento(calculo, config);
  const itemIds = calculo.items.map((i) => i.id);
  const filas = itemIds.length ? await db.select().from(avanceItem).where(inArray(avanceItem.itemId, itemIds)) : [];

  // Modelo de cada ítem, para mostrar su nombre y su foto referencial.
  const versionIds = [...new Set(calculo.items.map((i) => i.versionCongeladaId ?? i.versionModeloId).filter((v): v is string => !!v))];
  const versiones = versionIds.length ? await db.select({ id: versionModelo.id, modeloId: versionModelo.modeloId }).from(versionModelo).where(inArray(versionModelo.id, versionIds)) : [];
  const modelos = versiones.length ? await db.select().from(modelo).where(inArray(modelo.id, [...new Set(versiones.map((v) => v.modeloId))])) : [];
  const urls = await urlsDeArchivos(db, almacen, [...modelos.map((m) => m.imagenArchivoId), ...calculo.materiales.map((m) => m.imagenArchivoId)]);

  const necesidades = necesidadesPorItem(calculo.itemsCalculo.filter((i) => visibleParaPlanta(i.estado, config)), requerimiento.lineas);
  const material = new Map(calculo.materiales.map((m) => [m.id, m]));

  const items = calculo.items.map((it) => {
    const visible = visibleParaPlanta(it.estado, config);
    const componentes = calculo.itemsCalculo.find((x) => x.itemId === it.id)!.componentes;
    const areas = visible ? areasDeItem(componentes) : [];
    const registros = filas.filter((f) => f.itemId === it.id);
    const estados = Object.fromEntries(registros.map((f) => [f.area, f.estado])) as Partial<Record<Area, EstadoAvance>>;
    const mod = modelos.find((m) => m.id === versiones.find((v) => v.id === (it.versionCongeladaId ?? it.versionModeloId))?.modeloId);
    return {
      itemId: it.id, descripcion: it.descripcion, cantidad: it.cantidad, estado: it.estado, aprobado: visible,
      porcentaje: porcentajeItem(areas, estados),
      areas: areas.map((a) => ({ area: a, estado: estados[a] ?? ("pendiente" as EstadoAvance), horasEstimadas: registros.find((f) => f.area === a)?.horasEstimadas ?? null })),
      modeloNombre: mod?.nombre ?? null,
      imagenUrl: mod?.imagenArchivoId ? urls.get(mod.imagenArchivoId) ?? null : null,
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
      ...tiempoRestante({ areas: items.flatMap((i) => i.areas), fechaEntrega: calculo.proyecto.fechaDespacho, ahora }),
    },
    items,
  };
}
