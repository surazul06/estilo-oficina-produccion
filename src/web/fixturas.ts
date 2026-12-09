// Datos de prueba para las pantallas de proyecto: un modelo validado con melamina, metal y un accesorio, y dos ítems.
import { accesorioModelo, archivo, itemProyecto, material, modelo, pieza, proyecto, versionModelo } from "../db/schema";
import type { Deps } from "../api/tipos";

const DIA = 24 * 60 * 60 * 1000;

/** Medianoche UTC del día de hoy en Perú (UTC−5): así se guarda una fecha de entrega, y la prueba no depende de la hora del día. */
const hoyEnLima = () => Date.parse(new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10));

export async function proyectoConItems(deps: Deps, opciones: { entregaEnDias?: number | null; fotoModelo?: boolean } = {}) {
  const { db } = deps;
  const [mel] = await db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246, planchaLargoMm: 2440, planchaAnchoMm: 2150 }).returning();
  const [tubo] = await db.insert(material).values({ nombre: "Tubo 1 pulgada", tipo: "tubo", unidadCompra: "barra", unidadConsumo: "m", factorConversion: 6 }).returning();
  const [reg] = await db.insert(material).values({ nombre: "Regatón de PVC", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 }).returning();

  const foto = opciones.fotoModelo ? (await db.insert(archivo).values({ tipo: "image/jpeg", clave: "mesa.jpg", nombreOriginal: "mesa.jpg", tamanoBytes: 10 }).returning())[0]!.id : null;
  const [m] = await db.insert(modelo).values({ codigo: "MES-CPU-650", nombre: "Mesa CPU 650", nivel: "secundaria", categoria: "mesa", imagenArchivoId: foto }).returning();
  const [v] = await db.insert(versionModelo).values({ modeloId: m!.id, numero: 1, estado: "validada" }).returning();
  await db.insert(pieza).values([
    { versionModeloId: v!.id, nombre: "Tablero superior", area: "melamina", materialId: mel!.id, largoMm: 650, anchoMm: 650, cantidadPorUnidad: 1, consumoPorUnidad: 0.4225, claveColor: "melamina" },
    { versionModeloId: v!.id, nombre: "Parante", area: "metal", materialId: tubo!.id, cantidadPorUnidad: 4, consumoPorUnidad: 2.4, claveColor: "metal" },
  ]);
  await db.insert(accesorioModelo).values({ versionModeloId: v!.id, materialId: reg!.id, cantidadPorUnidad: 4, area: "metal", claveColor: "regaton" });

  const [p] = await db.insert(proyecto).values({
    nombre: "Equipamiento CETPRO", cliente: "Constructora JRM", codigoOp: "Z0100-164", normaAplicable: "minedu_ebr",
    fechaDespacho: opciones.entregaEnDias === undefined || opciones.entregaEnDias === null ? null : new Date(hoyEnLima() + opciones.entregaEnDias * DIA),
  }).returning();
  const colores = { melamina: "Haya", metal: "Negro", regaton: "Negro" };
  const [aprobado] = await db.insert(itemProyecto).values({ proyectoId: p!.id, descripcion: "Mesa CPU aula 1", cantidad: 10, versionModeloId: v!.id, versionCongeladaId: v!.id, estado: "aprobado_tecnico", colores }).returning();
  const [porRevisar] = await db.insert(itemProyecto).values({ proyectoId: p!.id, descripcion: "Mesa CPU aula 2", cantidad: 5, versionModeloId: v!.id, estado: "por_revisar", colores }).returning();
  return { proyectoId: p!.id, aprobado: aprobado!.id, porRevisar: porRevisar!.id, versionId: v!.id, modeloId: m!.id, mel: mel!.id, tubo: tubo!.id, reg: reg!.id };
}

import { checklistNorma, puntoChecklist } from "../db/schema";

/** Un checklist vigente de dos puntos para la norma del proyecto de prueba (minedu_ebr). */
export async function conChecklist(deps: Deps) {
  const [lista] = await deps.db.insert(checklistNorma).values({ norma: "minedu_ebr", version: 1, vigente: true }).returning();
  await deps.db.insert(puntoChecklist).values([
    { checklistId: lista!.id, clave: "medidas", texto: "Las medidas coinciden con la norma", orden: 0 },
    { checklistId: lista!.id, clave: "cantos", texto: "Los cantos están protegidos", orden: 1 },
  ]);
}
