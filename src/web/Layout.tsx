import { NavLink, Outlet } from "react-router-dom";
import { puede } from "../domain/permisos";
import type { Rol } from "../domain/tipos";
import { Boton } from "./ui";
import { useSesion } from "./sesion";

export const ETIQUETA_ROL: Record<Rol, string> = {
  ventas: "Ventas", diseno: "Diseño", coordinacion: "Coordinación", planta: "Planta", almacen: "Almacén", gerencia: "Gerencia",
};

export function Layout() {
  const { usuario, salir } = useSesion();
  if (!usuario) return null;
  const enlaces = [
    { a: "/proyectos", texto: "Proyectos", ver: true },
    { a: "/modelos", texto: "Modelos", ver: true },
    { a: "/materiales", texto: "Materiales", ver: usuario.rol !== "ventas" },
    { a: "/checklists", texto: "Checklists", ver: puede(usuario.rol, "checklist.editar") },
  ].filter((e) => e.ver);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur dark:border-stone-800 dark:bg-stone-900/95">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="font-bold tracking-tight">Estilo Oficina</span>
          <nav className="flex flex-wrap gap-1" aria-label="Principal">
            {enlaces.map((e) => (
              <NavLink key={e.a} to={e.a} className={({ isActive }) => `rounded-md px-3 py-1.5 text-sm font-medium ${isActive ? "bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100" : "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"}`}>
                {e.texto}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-stone-600 dark:text-stone-400">{ETIQUETA_ROL[usuario.rol]}</span>
            <Boton variante="suave" onClick={() => void salir()}>Salir</Boton>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6"><Outlet /></main>
    </div>
  );
}
