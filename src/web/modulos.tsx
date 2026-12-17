import type { ReactNode } from "react";
import { puede } from "../domain/permisos";
import type { RolSesion } from "../domain/tipos";

const Icono = ({ children }: { children: ReactNode }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
export const ICONOS = {
  inicio: <Icono><path d="M3 11l9-8 9 8" /><path d="M5 10v10h5v-6h4v6h5V10" /></Icono>,
  pendientes: <Icono><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" /><path d="M13.7 20a2 2 0 0 1-3.4 0" /></Icono>,
  proyectos: <Icono><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M8 4v5" /></Icono>,
  modelos: <Icono><path d="M3 9l9-5 9 5-9 5-9-5z" /><path d="M3 14l9 5 9-5" /></Icono>,
  materiales: <Icono><path d="M4 7l8-4 8 4v10l-8 4-8-4V7z" /><path d="M4 7l8 4 8-4M12 11v10" /></Icono>,
  pedidos: <Icono><path d="M6 6h15l-1.5 9H8L6 3H3" /><circle cx="9" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></Icono>,
  checklists: <Icono><path d="M9 6h11M9 12h11M9 18h11" /><path d="M3.5 6l1.2 1.2L6.8 5M3.5 12l1.2 1.2L6.8 11M3.5 18l1.2 1.2L6.8 17" /></Icono>,
};

export interface Modulo { a: string; texto: string; icono: ReactNode; descripcion: string; color: string; ver: (rol: RolSesion) => boolean }

/** Los módulos de la app: el menú de arriba y la pantalla de Inicio salen de esta misma lista. */
export const MODULOS: Modulo[] = [
  { a: "/pendientes", texto: "Pendientes", icono: ICONOS.pendientes, descripcion: "Lo que te toca hacer ahora, lo urgente primero.", color: "bg-red-100 text-red-700", ver: () => true },
  { a: "/proyectos", texto: "Proyectos", icono: ICONOS.proyectos, descripcion: "Obras, ítems, avance y fichas de fabricación.", color: "bg-blue-100 text-blue-700", ver: () => true },
  { a: "/modelos", texto: "Modelos", icono: ICONOS.modelos, descripcion: "Muebles tipo y su despiece (qué piezas lleva cada uno).", color: "bg-violet-100 text-violet-700", ver: () => true },
  { a: "/compras", texto: "Compras", icono: ICONOS.pedidos, descripcion: "Pedidos, proveedores, precios y comprobantes.", color: "bg-emerald-100 text-emerald-700", ver: () => true },
  { a: "/materiales", texto: "Materiales", icono: ICONOS.materiales, descripcion: "Insumos que se compran: ubicación, fotos y stock por color.", color: "bg-amber-100 text-amber-800", ver: (rol) => rol !== "ventas" },
  { a: "/checklists", texto: "Checklists", icono: ICONOS.checklists, descripcion: "Listas de verificación de calidad por tipo de mueble.", color: "bg-slate-200 text-slate-700", ver: (rol) => puede(rol, "checklist.editar") },
];
