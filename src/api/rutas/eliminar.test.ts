import { test, expect } from "bun:test";
import { eq } from "drizzle-orm";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { proyectoConItems } from "../../web/fixturas";
import { almacenFalso } from "../archivos";
import { archivo, avanceEstacion, avanceItem, cambioEstadoItem, despacho, itemProyecto, material, modelo, optimizado, proyecto, revision, versionModelo } from "../../db/schema";

async function entorno() {
  const borrados: string[] = [];
  const deps = await depsDePrueba({ almacen: { ...almacenFalso(), borrar: async (clave: string) => { borrados.push(clave); } } });
  const f = await proyectoConItems(deps);
  const app = crearApp(deps);
  const { db } = deps;
  const usuarioId = "usuario-planta";
  const [fichaPropia] = await db.insert(archivo).values({ tipo: "image/jpeg", clave: "ficha-propia.jpg", nombreOriginal: "ficha.jpg", tamanoBytes: 5 }).returning();
  const [planoDelResultado] = await db.insert(archivo).values({ tipo: "application/pdf", clave: "resultado.pdf", nombreOriginal: "r.pdf", tamanoBytes: 5 }).returning();
  const [fotoDeLaBiblioteca] = await db.insert(archivo).values({ tipo: "image/jpeg", clave: "biblioteca.jpg", nombreOriginal: "b.jpg", tamanoBytes: 5 }).returning();
  await db.update(modelo).set({ imagenArchivoId: fotoDeLaBiblioteca!.id }).where(eq(modelo.id, f.modeloId));
  // El ítem aprobado usa una ficha propia y, además, la foto de la biblioteca (compartida con el modelo).
  await db.update(itemProyecto).set({ fichaArchivoId: fichaPropia!.id, imagenArchivoId: fotoDeLaBiblioteca!.id }).where(eq(itemProyecto.id, f.aprobado));
  await db.insert(avanceItem).values({ itemId: f.aprobado, area: "melamina", terminadas: 2 });
  await db.insert(avanceEstacion).values({ itemId: f.aprobado, area: "melamina", estacion: "corte", terminadas: 2 });
  await db.insert(despacho).values({ itemId: f.aprobado, cantidad: 1, registradoPor: usuarioId });
  await db.insert(cambioEstadoItem).values({ itemId: f.aprobado, desde: "por_revisar", hacia: "aprobado_tecnico", usuarioId });
  await db.insert(revision).values({ itemId: f.aprobado, numeroRevision: 1, usuarioId, resultado: "conforme" });
  await db.insert(optimizado).values({ proyectoId: f.proyectoId, materialId: f.mel, color: "Haya", cantidad: 3, archivoId: planoDelResultado!.id, registradoPor: usuarioId });
  // Otro proyecto que no debe tocarse.
  const [otro] = await db.insert(proyecto).values({ nombre: "Otro colegio", cliente: "X", normaAplicable: "expediente" }).returning();
  await db.insert(itemProyecto).values({ proyectoId: otro!.id, descripcion: "Mesa del otro", cantidad: 1, versionModeloId: f.versionId, estado: "por_revisar", colores: {} });
  return { app, db, f, borrados, otroId: otro!.id, fichaPropia: fichaPropia!, planoDelResultado: planoDelResultado!, fotoDeLaBiblioteca: fotoDeLaBiblioteca! };
}
const eliminar = (app: ReturnType<typeof crearApp>, id: string, rol: string | null, confirmar: unknown) => app.request(`/api/proyectos/${id}`, json(rol, { confirmar }, "DELETE"));

test("eliminar borra el proyecto con todo lo suyo y no toca ni la biblioteca ni otros proyectos", async () => {
  const { app, db, f, borrados, otroId, fichaPropia, planoDelResultado, fotoDeLaBiblioteca } = await entorno();
  const r = await eliminar(app, f.proyectoId, "gerencia", "Equipamiento CETPRO");
  expect(r.status).toBe(200);
  expect(await db.select().from(proyecto).where(eq(proyecto.id, f.proyectoId))).toEqual([]);
  expect(await db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, f.proyectoId))).toEqual([]);
  for (const t of [avanceItem, avanceEstacion, despacho, cambioEstadoItem, revision, optimizado]) expect(await db.select().from(t)).toEqual([]);
  // Los archivos que eran solo de este proyecto se van (de la base y del almacén); el que comparte la biblioteca se queda.
  expect(await db.select().from(archivo).where(eq(archivo.id, fichaPropia.id))).toEqual([]);
  expect(await db.select().from(archivo).where(eq(archivo.id, planoDelResultado.id))).toEqual([]);
  expect((await db.select().from(archivo).where(eq(archivo.id, fotoDeLaBiblioteca.id))).length).toBe(1);
  expect(borrados.sort()).toEqual(["ficha-propia.jpg", "resultado.pdf"]);
  // La biblioteca y los materiales siguen; el otro proyecto también.
  expect((await db.select().from(modelo)).length).toBe(1);
  expect((await db.select().from(versionModelo)).length).toBe(1);
  expect((await db.select().from(material)).length).toBe(3);
  expect((await db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, otroId))).length).toBe(1);
});

test("eliminar pide escribir el nombre exacto del proyecto y no borra nada si no coincide", async () => {
  const { app, db, f } = await entorno();
  expect((await eliminar(app, f.proyectoId, "gerencia", "otro nombre")).status).toBe(400);
  expect((await app.request(`/api/proyectos/${f.proyectoId}`, json("gerencia", undefined, "DELETE"))).status).toBe(400);
  expect((await db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, f.proyectoId))).length).toBe(2);
});

test("eliminar solo lo hacen coordinación y gerencia; un proyecto inexistente da 404", async () => {
  const { app, db, f } = await entorno();
  for (const rol of ["ventas", "diseno", "planta", "almacen", "visor"]) expect((await eliminar(app, f.proyectoId, rol, "Equipamiento CETPRO")).status).toBe(403);
  expect((await db.select().from(proyecto).where(eq(proyecto.id, f.proyectoId))).length).toBe(1);
  expect((await eliminar(app, "no-existe", "coordinacion", "x")).status).toBe(404);
  expect((await eliminar(app, f.proyectoId, "coordinacion", "Equipamiento CETPRO")).status).toBe(200);
});

test("después de eliminar se puede volver a cargar el mismo proyecto desde cero", async () => {
  const { app, f } = await entorno();
  await eliminar(app, f.proyectoId, "gerencia", "Equipamiento CETPRO");
  const nuevo = await app.request("/api/proyectos", json("ventas", { nombre: "Equipamiento CETPRO", cliente: "Constructora JRM", codigoOp: "Z0100-164", normaAplicable: "minedu_ebr" }));
  expect(nuevo.status).toBe(201);
  const { id } = (await nuevo.json()) as { id: string };
  const detalle = (await (await app.request(`/api/proyectos/${id}`, { headers: { "x-rol": "ventas" } })).json()) as { items: unknown[] };
  expect(detalle.items).toEqual([]);
});
