import { Hono, type Context } from "hono";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  archivo, avanceEstacion, avanceItem, cambioEstadoItem, despacho, itemProyecto, material, modelo, optimizado, proyecto, revision, versionModelo,
} from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { CLAVES_COLOR } from "../../domain/tipos";
import { avisoDeTipo } from "../../domain/tipo-mueble";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Db } from "../../db/cliente";
import type { Deps, VariablesApp } from "../tipos";
import { calcularAvances } from "../avance";
import { resumenDeMateriales } from "../calculo";
import { verificarImagenes } from "../imagenes";
import { leerCuerpo } from "../validar";

const ProyectoNuevo = z.object({
  nombre: z.string().trim().min(1),
  cliente: z.string().trim().min(1),
  codigoOp: z.string().trim().min(1).nullish(),
  fechaInicio: z.coerce.date().nullish(),
  fechaDespacho: z.coerce.date().nullish(),
  normaAplicable: z.enum(["minedu_ebr", "expediente"]),
});

const ItemBase = z.object({
  descripcion: z.string().trim().min(1),
  cantidad: z.number().int().positive(),
  versionModeloId: z.string().min(1).nullish(),
  codigo: z.string().trim().max(60).nullish(),
  material: z.string().trim().max(120).nullish(),
  tubo: z.string().trim().max(120).nullish(),
  medida: z.string().trim().max(120).nullish(),
  colores: z.partialRecord(z.enum(CLAVES_COLOR), z.string().trim().min(1)).optional(),
  archivoFuenteId: z.string().min(1).nullish(),
  paginaFuente: z.number().int().positive().nullish(),
});
export const ItemNuevo = ItemBase;
// Al importar una OP, cada ítem puede traer la imagen del mueble y la de su ficha (sacadas del PDF en el navegador).
const ItemImportado = ItemBase.extend({ imagenArchivoId: z.string().min(1).nullish(), fichaArchivoId: z.string().min(1).nullish() });
const ImportarProyecto = z.object({
  proyecto: ProyectoNuevo,
  items: z.array(ItemImportado).min(1).max(300),
  archivoFuenteId: z.string().min(1).nullish(),
});
export const ItemCambio = ItemBase.partial();

interface VersionConModelo { id: string; numero: number; estado: string; codigo: string; categoria: string; nombre: string }
/** Todas las versiones con su modelo: se leen una vez y sirven para enlazar y comprobar muchos ítems. */
const versionesConModelo = (db: Db): Promise<VersionConModelo[]> =>
  db.select({ id: versionModelo.id, numero: versionModelo.numero, estado: versionModelo.estado, codigo: modelo.codigo, categoria: modelo.categoria, nombre: modelo.nombre })
    .from(versionModelo).innerJoin(modelo, eq(modelo.id, versionModelo.modeloId));

/** La versión validada más reciente del modelo cuyo código es el dado (sin distinguir mayúsculas ni espacios), o null si no hay. */
function versionDeCodigo(versiones: VersionConModelo[], codigo: string | null | undefined, descripcion?: string): string | null {
  const limpio = (codigo ?? "").trim().toLowerCase();
  if (limpio === "") return null;
  const v = versiones.filter((x) => x.estado === "validada" && x.codigo.trim().toLowerCase() === limpio).sort((a, b) => b.numero - a.numero)[0];
  // Si el modelo de ese código es de otro tipo de mueble que el ítem, no se enlaza solo: mejor sin despiece que con uno equivocado.
  return v && !(descripcion && avisoDeTipo(descripcion, v)) ? v.id : null;
}
export const versionPorCodigo = async (db: Db, codigo: string | null | undefined, descripcion?: string): Promise<string | null> =>
  (codigo ?? "").trim() === "" ? null : versionDeCodigo(await versionesConModelo(db), codigo, descripcion);

/** La versión debe existir y, si se da la descripción del ítem, su modelo debe ser del mismo tipo de mueble (un anaquel no lleva el modelo de una mesa). */
function comprobarVersion(v: { categoria: string; nombre: string } | undefined, descripcion?: string): void {
  if (!v) throw new ErrorDominio("La versión de modelo no existe");
  const aviso = descripcion ? avisoDeTipo(descripcion, v) : null;
  if (aviso) throw new ErrorDominio(aviso, "conflicto");
}
export async function verificarVersion(db: Db, versionModeloId: string | null | undefined, descripcion?: string): Promise<void> {
  if (!versionModeloId) return;
  const [v] = await db.select({ categoria: modelo.categoria, nombre: modelo.nombre }).from(versionModelo)
    .innerJoin(modelo, eq(modelo.id, versionModelo.modeloId)).where(eq(versionModelo.id, versionModeloId));
  comprobarVersion(v, descripcion);
}

const estadoDeLista = (c: Context) => (c.req.query("estado") === "archivado" ? "archivado" : "activo");

export function rutasProyectos({ db, almacen, config }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.post("/", guardia("proyecto.crear"), async (c) => {
    const [p] = await db.insert(proyecto).values(await leerCuerpo(c, ProyectoNuevo)).returning();
    return c.json(p, 201);
  });

  // Por defecto solo los activos; con ?estado=archivado, los archivados. Archivar no borra nada: se puede restaurar.
  r.get("/", requiereSesion, async (c) =>
    c.json(await db.select().from(proyecto).where(eq(proyecto.estado, estadoDeLista(c)))));

  // Lo que la lista muestra de cada proyecto (avance, días que faltan y materiales), de todos en un solo pedido.
  r.get("/resumenes", requiereSesion, async (c) => {
    const ids = (await db.select({ id: proyecto.id }).from(proyecto).where(eq(proyecto.estado, estadoDeLista(c)))).map((p) => p.id);
    return c.json([...await calcularAvances(db, almacen, config, ids)].map(([id, a]) => ({ id, general: a.general, diasRestantes: a.tiempo.diasRestantes, ...resumenDeMateriales(a.requerimiento.lineas) })));
  });

  // Crea el proyecto y todos sus ítems de una vez (por ejemplo, leídos de una Orden de Pedido). Todo o nada.
  r.post("/importar", guardia("proyecto.crear"), async (c) => {
    const cuerpo = await leerCuerpo(c, ImportarProyecto);
    const { proyecto: datos, archivoFuenteId } = cuerpo;
    // Un ítem sin modelo elegido se enlaza solo con el modelo que tenga su mismo código.
    const conocidas = cuerpo.items.some((i) => i.versionModeloId || i.codigo) ? await versionesConModelo(db) : [];
    const items = cuerpo.items.map((i) => ({ ...i, versionModeloId: i.versionModeloId ?? versionDeCodigo(conocidas, i.codigo, i.descripcion) }));
    if (datos.codigoOp) {
      const [igual] = await db.select({ id: proyecto.id }).from(proyecto).where(eq(proyecto.codigoOp, datos.codigoOp));
      if (igual) throw new ErrorDominio(`Ya existe un proyecto con la OP ${datos.codigoOp}`, "conflicto");
    }
    const versiones = [...new Set(items.map((i) => i.versionModeloId).filter((v): v is string => !!v))];
    if (versiones.length > 0) {
      const porId = new Map(conocidas.map((v) => [v.id, v]));
      if (versiones.some((v) => !porId.has(v))) throw new ErrorDominio("Una de las versiones de modelo no existe");
      for (const i of items) if (i.versionModeloId) comprobarVersion(porId.get(i.versionModeloId), i.descripcion);
    }
    if (archivoFuenteId) {
      const [a] = await db.select({ id: archivo.id }).from(archivo).where(eq(archivo.id, archivoFuenteId));
      if (!a) throw new ErrorDominio("El archivo de la OP no existe: súbelo primero");
    }
    await verificarImagenes(db, items.flatMap((i) => [i.imagenArchivoId, i.fichaArchivoId]).filter((x): x is string => !!x));
    // La biblioteca se llena sola: si el modelo enlazado aún no tenía foto, usa la de este ítem (no pisa una existente).
    // Se resuelve antes y se escribe dentro del mismo lote: o se guarda todo, o nada (nunca «falló» con el proyecto ya creado).
    const dueños = versiones.length > 0 ? await db.select({ id: versionModelo.id, modeloId: versionModelo.modeloId }).from(versionModelo).where(inArray(versionModelo.id, versiones)) : [];
    const fotos = items.flatMap((i) => {
      const modeloId = dueños.find((v) => v.id === i.versionModeloId)?.modeloId;
      return modeloId && i.imagenArchivoId ? [{ modeloId, imagenArchivoId: i.imagenArchivoId }] : [];
    });
    const proyectoId = crypto.randomUUID();
    await db.batch([
      db.insert(proyecto).values({ ...datos, id: proyectoId }),
      db.insert(itemProyecto).values(items.map((i) => ({ ...i, colores: i.colores ?? {}, proyectoId, archivoFuenteId: i.archivoFuenteId ?? archivoFuenteId ?? null }))),
      ...fotos.map((f) => db.update(modelo).set({ imagenArchivoId: f.imagenArchivoId }).where(and(eq(modelo.id, f.modeloId), isNull(modelo.imagenArchivoId)))),
    ]);
    return c.json({ proyectoId, items: items.length }, 201);
  });

  // Fecha de entrega comprometida: se escribe a mano; no hay cálculo por capacidad en el piloto.
  r.patch("/:id", guardia("proyecto.fecha"), async (c) => {
    const { fechaDespacho } = await leerCuerpo(c, z.object({ fechaDespacho: z.coerce.date().nullable() }));
    const [p] = await db.update(proyecto).set({ fechaDespacho }).where(eq(proyecto.id, c.req.param("id"))).returning();
    if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    return c.json(p);
  });

  const cambiarEstado = (estado: "activo" | "archivado") => async (c: Context<{ Variables: VariablesApp }>) => {
    const [p] = await db.update(proyecto).set({ estado }).where(eq(proyecto.id, c.req.param("id")!)).returning();
    if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    return c.json(p);
  };
  r.post("/:id/archivar", guardia("proyecto.archivar"), cambiarEstado("archivado"));
  r.post("/:id/restaurar", guardia("proyecto.archivar"), cambiarEstado("activo"));

  // Elimina el proyecto con todo lo suyo (ítems, avance, despachos, revisiones, optimizados y sus archivos) para poder cargarlo de cero.
  // No toca la biblioteca de modelos, los materiales ni lo de otros proyectos. Exige escribir el nombre exacto del proyecto.
  r.delete("/:id", guardia("proyecto.eliminar"), async (c) => {
    const proyectoId = c.req.param("id")!;
    const [p] = await db.select().from(proyecto).where(eq(proyecto.id, proyectoId));
    if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    const { confirmar } = await leerCuerpo(c, z.object({ confirmar: z.string() }));
    if (confirmar.trim() !== p.nombre) throw new ErrorDominio("Para eliminar el proyecto escribe su nombre exacto");

    const items = await db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId));
    const itemIds = items.map((i) => i.id);
    const optimizados = await db.select().from(optimizado).where(eq(optimizado.proyectoId, proyectoId));
    const candidatos = [...new Set([...items.flatMap((i) => [i.archivoFuenteId, i.imagenArchivoId, i.fichaArchivoId]), ...optimizados.map((o) => o.archivoId)].filter((a): a is string => !!a))];

    await db.batch([
      ...(itemIds.length ? [
        db.delete(despacho).where(inArray(despacho.itemId, itemIds)),
        db.delete(avanceEstacion).where(inArray(avanceEstacion.itemId, itemIds)),
        db.delete(avanceItem).where(inArray(avanceItem.itemId, itemIds)),
        db.delete(revision).where(inArray(revision.itemId, itemIds)),
        db.delete(cambioEstadoItem).where(inArray(cambioEstadoItem.itemId, itemIds)),
      ] : []),
      db.delete(optimizado).where(eq(optimizado.proyectoId, proyectoId)),
      db.delete(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId)),
      db.delete(proyecto).where(eq(proyecto.id, proyectoId)),
    ] as never);

    // Los archivos que ya nadie usa (los que comparte la biblioteca u otro proyecto se quedan) se borran de la base y del almacén.
    let borrados = 0;
    if (candidatos.length) {
      const enUso = new Set<string>();
      const marcar = (filas: { a: string | null }[]) => filas.forEach((f) => f.a && enUso.add(f.a));
      for (const [columna, tabla] of [
        [itemProyecto.archivoFuenteId, itemProyecto], [itemProyecto.imagenArchivoId, itemProyecto], [itemProyecto.fichaArchivoId, itemProyecto],
        [optimizado.archivoId, optimizado], [modelo.imagenArchivoId, modelo], [versionModelo.planoArchivoId, versionModelo], [material.imagenArchivoId, material],
      ] as const) marcar(await db.select({ a: columna }).from(tabla as never).where(inArray(columna, candidatos)));
      const sueltos = (await db.select().from(archivo).where(inArray(archivo.id, candidatos))).filter((a) => !enUso.has(a.id));
      if (sueltos.length) await db.delete(archivo).where(inArray(archivo.id, sueltos.map((a) => a.id)));
      await Promise.all(sueltos.map((a) => almacen.borrar?.(a.clave, a.url).catch(() => {})));
      borrados = sueltos.length;
    }
    return c.json({ eliminado: proyectoId, items: itemIds.length, archivos: borrados });
  });

  r.get("/:id", requiereSesion, async (c) => {
    const id = c.req.param("id");
    const [[p], items] = await Promise.all([
      db.select().from(proyecto).where(eq(proyecto.id, id)),
      db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, id)).orderBy(asc(itemProyecto.descripcion)),
    ]);
    if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    return c.json({ ...p, items });
  });

  r.post("/:id/items", guardia("item.cargar"), async (c) => {
    const proyectoId = c.req.param("id");
    const [p] = await db.select({ id: proyecto.id }).from(proyecto).where(eq(proyecto.id, proyectoId));
    if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    const datos = await leerCuerpo(c, ItemNuevo);
    const versionModeloId = datos.versionModeloId ?? (await versionPorCodigo(db, datos.codigo, datos.descripcion));
    await verificarVersion(db, versionModeloId, datos.descripcion);
    const [it] = await db.insert(itemProyecto).values({ ...datos, versionModeloId, colores: datos.colores ?? {}, proyectoId }).returning();
    return c.json(it, 201);
  });

  return r;
}
