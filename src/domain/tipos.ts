export const ROLES = ["ventas", "diseno", "coordinacion", "planta", "almacen", "compras", "contabilidad", "gerencia", "admin"] as const;
export const ESTADOS_ITEM = ["por_revisar", "observado", "aprobado_tecnico", "liberado"] as const;
export const AREAS = ["melamina", "metal", "tercero"] as const;
export const CANTOS = ["delgado", "grueso"] as const;
export const CLAVES_COLOR = ["melamina", "canto", "metal", "regaton", "asiento", "respaldo"] as const;

export type Rol = (typeof ROLES)[number];
/** Quien abre el enlace sin entrar es «visor»: ve todo, no cambia nada. */
export type RolSesion = Rol | "visor";
export type EstadoItem = (typeof ESTADOS_ITEM)[number];
export type Area = (typeof AREAS)[number];
export type Canto = (typeof CANTOS)[number] | null;
export type ClaveColor = (typeof CLAVES_COLOR)[number];
