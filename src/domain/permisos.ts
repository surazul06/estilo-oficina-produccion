import type { Rol, RolSesion } from "./tipos";

export type Accion =
  | "proyecto.crear" | "item.cargar" | "biblioteca.editar" | "checklist.editar"
  | "item.revisar" | "item.liberar" | "stock.editar" | "optimizado.registrar"
  | "avance.registrar" | "proyecto.fecha";

const PERMITIDOS: Record<Accion, readonly Rol[]> = {
  "proyecto.crear": ["ventas", "diseno", "gerencia"],
  "item.cargar": ["ventas", "diseno", "gerencia"],
  "biblioteca.editar": ["diseno"],
  "checklist.editar": ["diseno"],
  "item.revisar": ["diseno"],
  "item.liberar": ["coordinacion", "gerencia"],
  "stock.editar": ["almacen"],
  "optimizado.registrar": ["planta"],
  "avance.registrar": ["planta", "coordinacion"],
  "proyecto.fecha": ["ventas", "coordinacion", "gerencia"],
};

export const puede = (rol: RolSesion, accion: Accion): boolean => rol !== "visor" && PERMITIDOS[accion].includes(rol);
