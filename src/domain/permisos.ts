import type { Rol, RolSesion } from "./tipos";

export type Accion =
  | "proyecto.crear" | "item.cargar" | "biblioteca.editar" | "checklist.editar"
  | "item.revisar" | "item.liberar" | "stock.editar" | "optimizado.registrar"
  | "avance.registrar" | "proyecto.fecha" | "proyecto.archivar" | "proyecto.eliminar" | "despacho.registrar"
  | "pedido.crear" | "pedido.corregir" | "cotizacion.registrar" | "compra.registrar" | "recepcion.registrar"
  | "comprobante.subir" | "comprobante.controlar" | "pago.registrar" | "resumen.ver";

const PERMITIDOS: Record<Accion, readonly Rol[]> = {
  "proyecto.crear": ["ventas", "diseno", "gerencia"],
  "item.cargar": ["ventas", "diseno", "gerencia"],
  "biblioteca.editar": ["diseno"],
  "checklist.editar": ["diseno"],
  "item.revisar": ["diseno"],
  "item.liberar": ["coordinacion", "gerencia"],
  /** Almacén cuenta y registra el stock; Compras también lo maneja (ver y corregir, o cargarlo desde un Excel). */
  "stock.editar": ["almacen", "compras"],
  "optimizado.registrar": ["planta"],
  "avance.registrar": ["planta", "coordinacion"],
  "proyecto.fecha": ["ventas", "coordinacion", "gerencia"],
  "proyecto.archivar": ["ventas", "coordinacion", "gerencia"],
  "proyecto.eliminar": ["coordinacion", "gerencia"],
  "despacho.registrar": ["almacen", "coordinacion", "gerencia"],
  "pedido.crear": ["almacen", "planta", "coordinacion", "gerencia"],
  /** Cancelar o corregir un pedido: quien pide y también Compras, que ve si algo está mal. */
  "pedido.corregir": ["almacen", "planta", "coordinacion", "gerencia", "compras"],
  "cotizacion.registrar": ["compras"],
  "compra.registrar": ["compras"],
  "recepcion.registrar": ["almacen"],
  /** Subir (o anular) la factura o boleta de una compra. */
  "comprobante.subir": ["almacen", "planta", "compras"],
  "comprobante.controlar": ["contabilidad"],
  "pago.registrar": ["compras"],
  /** Vista general de Compras (pedidos, pagos pendientes, compras por proyecto). */
  "resumen.ver": ["gerencia"],
};

/** El administrador puede todo; el visor, nada. */
export const puede = (rol: RolSesion, accion: Accion): boolean => rol === "admin" || (rol !== "visor" && PERMITIDOS[accion].includes(rol));

const VEN_PRECIOS: readonly RolSesion[] = ["compras", "contabilidad", "gerencia", "almacen", "planta", "admin"];

/** Precios y proveedores los ven estos roles; ventas, diseño, coordinación y el visor solo ven el estado. */
export const puedeVerPrecios = (rol: RolSesion): boolean => VEN_PRECIOS.includes(rol);
