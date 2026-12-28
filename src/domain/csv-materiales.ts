import { z } from "zod";

const Base = z.object({
  nombre: z.string().trim().min(1),
  tipo: z.enum(["tablero", "tubo", "perfil", "vidrio", "acrilico", "accesorio", "pintura", "herramienta", "insumo", "embalaje", "electrico", "otro"]),
  espesorMm: z.number().int().positive().optional(),
  unidadCompra: z.string().trim().min(1),
  unidadConsumo: z.string().trim().min(1),
  factorConversion: z.number().positive(),
  merma: z.number().min(0).max(1).optional(),
  planchaLargoMm: z.number().int().positive().optional(),
  planchaAnchoMm: z.number().int().positive().optional(),
  ubicacion: z.string().trim().max(120).nullable().transform((u) => (u === "" ? null : u)).optional(),
});
export const MaterialNuevoSchema = Base.extend({ merma: z.number().min(0).max(1).default(0) });
export const MaterialCambioSchema = Base.partial();
export type MaterialNuevo = z.infer<typeof MaterialNuevoSchema>;

const OBLIGATORIAS = ["nombre", "tipo", "unidadCompra", "unidadConsumo", "factorConversion"] as const;
const NUMERICAS = new Set(["espesorMm", "factorConversion", "merma", "planchaLargoMm", "planchaAnchoMm"]);

export const mensajeZod = (e: z.ZodError): string =>
  e.issues.map((i) => `${i.path.join(".") || "valor"}: ${i.message}`).join("; ");

/** CSV mínimo: comillas, comillas escapadas (""), comas y saltos de línea dentro de comillas, CRLF. */
export function filasCsv(texto: string, delimitador = ","): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;
  const cierraCelda = () => { fila.push(celda); celda = ""; };
  const cierraFila = () => { cierraCelda(); filas.push(fila); fila = []; };
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]!;
    if (entreComillas) {
      if (ch === '"' && texto[i + 1] === '"') { celda += '"'; i++; }
      else if (ch === '"') entreComillas = false;
      else celda += ch;
    } else if (ch === '"') entreComillas = true;
    else if (ch === delimitador) cierraCelda();
    else if (ch === "\n") cierraFila();
    else if (ch !== "\r") celda += ch;
  }
  if (celda !== "" || fila.length > 0) cierraFila();
  return filas;
}

export function parsearCsvMateriales(texto: string): { validos: MaterialNuevo[]; errores: { fila: number; mensaje: string }[] } {
  const filas = filasCsv(texto.replace(/^﻿/, ""));
  const cabecera = (filas[0] ?? []).map((c) => c.trim());
  const faltan = OBLIGATORIAS.filter((c) => !cabecera.includes(c));
  if (faltan.length > 0) return { validos: [], errores: [{ fila: 1, mensaje: `Faltan las columnas: ${faltan.join(", ")}` }] };

  const validos: MaterialNuevo[] = [];
  const errores: { fila: number; mensaje: string }[] = [];
  filas.slice(1).forEach((celdas, i) => {
    if (celdas.every((c) => c.trim() === "")) return;
    const crudo: Record<string, unknown> = {};
    cabecera.forEach((nombre, j) => {
      const valor = (celdas[j] ?? "").trim();
      if (valor === "") return;
      crudo[nombre] = NUMERICAS.has(nombre) ? Number(valor) : valor;
    });
    const r = MaterialNuevoSchema.safeParse(crudo);
    if (r.success) validos.push(r.data);
    else errores.push({ fila: i + 2, mensaje: mensajeZod(r.error) });
  });
  return { validos, errores };
}
