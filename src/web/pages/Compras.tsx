import { Suspense } from "react";
import { Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { puede, puedeVerPrecios } from "../../domain/permisos";
import { useSesion } from "../sesion";

/** Dónde viven las pantallas de Compras: el menú marca «Compras» en cualquiera de ellas. */
export const enCompras = (ruta: string): boolean =>
  ["/pedidos", "/compras", "/proveedores", "/facturas", "/resumen"].some((p) => ruta === p || ruta.startsWith(`${p}/`)) || /^\/materiales\/[^/]+\/precios/.test(ruta);

/** Al entrar a Compras cada rol cae en lo que más usa: lo urgente primero. */
export function ComprasInicio() {
  const { usuario } = useSesion();
  if (!usuario) return null;
  const destino = usuario.rol === "compras" || usuario.rol === "almacen" ? "/compras/pendientes"
    : usuario.rol === "contabilidad" ? "/facturas"
    : puede(usuario.rol, "resumen.ver") ? "/resumen" : "/pedidos";
  return <Navigate to={destino} replace />;
}

/** Un solo módulo con todo lo de Compras: pedidos, lo que falta atender, proveedores, precios, facturas y el resumen. */
export function ComprasLayout() {
  const { usuario } = useSesion();
  const { pathname } = useLocation();
  if (!usuario) return null;
  const verPrecios = puedeVerPrecios(usuario.rol);
  const pestanas = [
    { a: "/pedidos", texto: "Pedidos", ver: true, activa: pathname.startsWith("/pedidos") },
    { a: "/compras/pendientes", texto: "Pendientes de compra", ver: true },
    { a: "/proveedores", texto: "Proveedores", ver: verPrecios },
    { a: "/compras/precios", texto: "Historial de precios", ver: verPrecios, activa: pathname.startsWith("/compras/precios") || /^\/materiales\/[^/]+\/precios/.test(pathname) },
    { a: "/facturas", texto: "Comprobantes", ver: verPrecios },
    { a: "/resumen", texto: "Resumen", ver: puede(usuario.rol, "resumen.ver") },
  ].filter((t) => t.ver);
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Compras" className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1 shadow-sm ring-1 ring-gray-200 print:hidden">
        {pestanas.map((t) => (
          <NavLink key={t.a} to={t.a} className={({ isActive }) => `shrink-0 rounded-md px-4 py-2 text-sm font-semibold ${(t.activa ?? isActive) ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-gray-100 hover:text-gray-900"}`}>{t.texto}</NavLink>
        ))}
      </nav>
      <Suspense fallback={<p className="text-gray-600">Cargando…</p>}><Outlet /></Suspense>
    </div>
  );
}
