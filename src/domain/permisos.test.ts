import { test, expect } from "bun:test";
import { puede, puedeVerPrecios, type Accion } from "./permisos";
import { ROLES, type Rol, type RolSesion } from "./tipos";

const PERMITIDOS_PARA_PRUEBA: Record<Accion, true> = {
  "proyecto.crear": true, "item.cargar": true, "biblioteca.editar": true, "checklist.editar": true, "item.revisar": true,
  "item.liberar": true, "stock.editar": true, "optimizado.registrar": true, "avance.registrar": true, "proyecto.fecha": true, "proyecto.archivar": true, "proyecto.eliminar": true, "despacho.registrar": true,
  "pedido.crear": true, "pedido.corregir": true, "cotizacion.registrar": true, "compra.registrar": true, "recepcion.registrar": true,
  "comprobante.subir": true, "comprobante.controlar": true, "pago.registrar": true, "resumen.ver": true,
};

test("matriz de permisos del spec", () => {
  expect(puede("diseno", "item.revisar")).toBe(true);
  expect(puede("ventas", "item.revisar")).toBe(false);
  expect(puede("coordinacion", "item.liberar")).toBe(true);
  expect(puede("gerencia", "item.liberar")).toBe(true);
  expect(puede("almacen", "stock.editar")).toBe(true);
  expect(puede("planta", "optimizado.registrar")).toBe(true);
  expect(puede("planta", "stock.editar")).toBe(false);
  expect(puede("ventas", "biblioteca.editar")).toBe(false);
});

test("el administrador puede todo y el visor nada", () => {
  const acciones = Object.keys(PERMITIDOS_PARA_PRUEBA) as Accion[];
  for (const a of acciones) {
    expect(puede("admin", a)).toBe(true);
    expect(puede("visor", a)).toBe(false);
  }
});

test("cada acción la pueden exactamente los roles del spec", () => {
  const esperado: Record<Accion, Rol[]> = {
    "proyecto.crear": ["ventas", "diseno", "gerencia"],
    "item.cargar": ["ventas", "diseno", "gerencia"],
    "biblioteca.editar": ["diseno"],
    "checklist.editar": ["diseno"],
    "item.revisar": ["diseno"],
    "item.liberar": ["coordinacion", "gerencia"],
    "proyecto.eliminar": ["coordinacion", "gerencia"],
    "stock.editar": ["almacen", "compras"],
    "optimizado.registrar": ["planta"],
    "avance.registrar": ["planta", "coordinacion"],
    "proyecto.fecha": ["ventas", "coordinacion", "gerencia"],
    "proyecto.archivar": ["ventas", "coordinacion", "gerencia"],
    "despacho.registrar": ["almacen", "coordinacion", "gerencia"],
    "pedido.crear": ["almacen", "planta", "coordinacion", "gerencia"],
    "pedido.corregir": ["almacen", "planta", "coordinacion", "gerencia", "compras"],
    "cotizacion.registrar": ["compras"],
    "compra.registrar": ["compras"],
    "recepcion.registrar": ["almacen"],
    "comprobante.subir": ["almacen", "planta", "compras"],
    "comprobante.controlar": ["contabilidad"],
    "pago.registrar": ["compras"],
    "resumen.ver": ["gerencia"],
  };
  for (const [accion, roles] of Object.entries(esperado) as [Accion, Rol[]][]) {
    expect(ROLES.filter((r) => r !== "admin" && puede(r, accion))).toEqual(ROLES.filter((r) => roles.includes(r)));
  }
});

test("puedeVerPrecios: compras, contabilidad, gerencia, almacén, planta y admin sí; ventas, diseño, coordinación y visor no", () => {
  const ven: RolSesion[] = ["compras", "contabilidad", "gerencia", "almacen", "planta", "admin"];
  const noVen: RolSesion[] = ["ventas", "diseno", "coordinacion", "visor"];
  for (const r of ven) expect(puedeVerPrecios(r)).toBe(true);
  for (const r of noVen) expect(puedeVerPrecios(r)).toBe(false);
  expect(ROLES).toContain("compras");
  expect(ROLES).toContain("contabilidad");
});
