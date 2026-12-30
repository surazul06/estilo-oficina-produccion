import { Suspense } from "react";
import { NavLink, Outlet } from "react-router-dom";

/** Proyectos y el catálogo de modelos juntos: cada ficha trae el código de un modelo, así que se trabajan en el mismo módulo. */
export function ObrasLayout() {
  const pestanas = [{ a: "/proyectos", texto: "Proyectos" }, { a: "/modelos", texto: "Modelos" }];
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Proyectos y modelos" className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1 shadow-sm ring-1 ring-gray-200 print:hidden">
        {pestanas.map((t) => (
          <NavLink key={t.a} to={t.a} className={({ isActive }) => `shrink-0 rounded-md px-4 py-2 text-sm font-semibold ${isActive ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-gray-100 hover:text-gray-900"}`}>{t.texto}</NavLink>
        ))}
      </nav>
      <Suspense fallback={<p className="text-gray-600">Cargando…</p>}><Outlet /></Suspense>
    </div>
  );
}
