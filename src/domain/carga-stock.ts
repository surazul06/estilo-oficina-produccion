import { filasCsv } from "./csv-materiales";
import { esUnidadEntera } from "./unidades";
import { normalizarTexto } from "./texto";

/**
 * Carga masiva de stock desde un Excel o CSV. Columnas (la primera fila es el encabezado, en cualquier orden):
 *   material (obligatoria, nombre tal como está en la biblioteca) · cantidad (obligatoria, 0 o más)
 *   color (opcional) · unidad (opcional: si viene, debe ser la unidad de compra del material) · ubicacion (opcional)
 * La cantidad REEMPLAZA el stock de ese material y color (es un conteo, no una suma). Lo que no está en el archivo no se toca.
 */
export const COLUMNAS_STOCK = ["material", "cantidad", "color", "unidad", "ubicacion"] as const;

export interface MaterialConocido { id: string; nombre: string; unidadCompra: string; ubicacion: string | null; stock: { color: string | null; cantidad: number }[] }
export type AccionFila = "crea" | "actualiza" | "sin_cambio" | "no_encontrado" | "error";
export interface FilaCarga {
  fila: number; material: string; color: string | null; cantidad: number | null; accion: AccionFila; mensaje?: string;
  materialId?: string; unidad?: string; antes?: number | null; ubicacion?: string | null; ubicacionAntes?: string | null; parecidos?: string[];
}

/** Excel en español guarda el CSV con «;», y al copiar celdas pega con tabulaciones: se detecta por el encabezado. */
export function detectarDelimitador(texto: string): string {
  const primera = texto.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
  if (primera.includes("\t")) return "\t";
  const puntoComa = primera.split(";").length, comas = primera.split(",").length;
  return puntoComa > comas ? ";" : ",";
}

const ALIAS: Record<string, (typeof COLUMNAS_STOCK)[number]> = {
  material: "material", nombre: "material", articulo: "material", producto: "material",
  cantidad: "cantidad", stock: "cantidad", cant: "cantidad",
  color: "color", unidad: "unidad", ubicacion: "ubicacion",
};

/** Número con punto o con coma decimal («1,5» solo se acepta cuando el archivo no se separa con comas). */
function numero(valor: string, delimitador: string): number {
  const v = valor.trim().replace(/\s/g, "");
  if (v === "") return NaN;
  const normal = delimitador === "," ? v : v.includes(",") && !v.includes(".") ? v.replace(",", ".") : v.replace(/,/g, "");
  return /^\d+(\.\d+)?$/.test(normal) ? Number(normal) : NaN;
}

const parecidosA = (nombre: string, conocidos: MaterialConocido[]): string[] => {
  const n = normalizarTexto(nombre);
  const palabras = n.split(/\s+/).filter((p) => p.length >= 3);
  return conocidos.filter((m) => { const k = normalizarTexto(m.nombre); return k.includes(n) || n.includes(k) || palabras.some((p) => k.includes(p)); }).slice(0, 3).map((m) => m.nombre);
};

/** Compara el archivo con el stock actual y dice qué pasaría con cada fila. No escribe nada. */
export function analizarCargaStock(texto: string, conocidos: MaterialConocido[]): { filas: FilaCarga[]; errorGeneral?: string } {
  const delimitador = detectarDelimitador(texto);
  const filas = filasCsv(texto.replace(/^﻿/, ""), delimitador);
  const cabecera = (filas[0] ?? []).map((c) => ALIAS[normalizarTexto(c)] ?? null);
  if (!cabecera.includes("material") || !cabecera.includes("cantidad")) {
    return { filas: [], errorGeneral: "Faltan las columnas «material» y «cantidad» en la primera fila" };
  }
  const porNombre = new Map(conocidos.map((m) => [normalizarTexto(m.nombre), m]));
  const vistos = new Set<string>();
  const salida: FilaCarga[] = [];
  filas.slice(1).forEach((celdas, i) => {
    if (celdas.every((c) => c.trim() === "")) return;
    const dato = (col: (typeof COLUMNAS_STOCK)[number]) => { const j = cabecera.indexOf(col); return j < 0 ? "" : (celdas[j] ?? "").trim(); };
    const base = { fila: i + 2, material: dato("material"), color: dato("color") === "" ? null : dato("color") };
    const falla = (mensaje: string, accion: AccionFila = "error", extra: Partial<FilaCarga> = {}): void => { salida.push({ ...base, cantidad: null, accion, mensaje, ...extra }); };
    if (base.material === "") return falla("Falta el nombre del material");
    const cantidad = numero(dato("cantidad"), delimitador);
    if (Number.isNaN(cantidad)) return falla("La cantidad debe ser un número, 0 o mayor");
    const m = porNombre.get(normalizarTexto(base.material));
    if (!m) return falla("No existe en la biblioteca de materiales: no se crea desde aquí", "no_encontrado", { parecidos: parecidosA(base.material, conocidos) });
    const unidad = dato("unidad");
    if (unidad !== "" && normalizarTexto(unidad) !== normalizarTexto(m.unidadCompra)) return falla(`${m.nombre} se cuenta en ${m.unidadCompra}, no en ${unidad}`);
    if (esUnidadEntera(m.unidadCompra) && !Number.isInteger(cantidad)) return falla(`${m.nombre} se cuenta en ${m.unidadCompra}s completas: la cantidad debe ser entera`);
    const clave = `${m.id}|${normalizarTexto(base.color ?? "")}`;
    if (vistos.has(clave)) return falla("Ese material y color ya aparecen antes en el archivo: no se aplica esta fila");
    vistos.add(clave);
    const previo = m.stock.find((s) => normalizarTexto(s.color ?? "") === normalizarTexto(base.color ?? ""));
    const ubicacion = dato("ubicacion") === "" ? null : dato("ubicacion");
    const cambiaUbicacion = ubicacion !== null && ubicacion !== m.ubicacion;
    const accion: AccionFila = !previo ? "crea" : previo.cantidad === cantidad && !cambiaUbicacion ? "sin_cambio" : "actualiza";
    salida.push({ ...base, material: m.nombre, materialId: m.id, unidad: m.unidadCompra, cantidad, antes: previo?.cantidad ?? null, accion, ubicacion, ubicacionAntes: m.ubicacion });
  });
  return { filas: salida };
}
