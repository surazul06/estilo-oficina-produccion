import { NavLink, Outlet, useLocation } from "react-router-dom";
import { puede, puedeVerPrecios } from "../../domain/permisos";
import { useSesion } from "../sesion";

/** Dónde viven las pantallas de Compras: el menú marca «Compras» en cualquiera de ellas. */
export const enCompras = (ruta: string): boolean =>
  ["/pedidos", "/compras", "/proveedores", "/facturas", "/resumen"].some((p) => ruta === p || ruta.startsWith(`${p}/`)) || /^\/materiales\/[^/]+\/precios/.test(ruta);

/** Un solo módulo con todo lo de Compras: pedidos, lo que falta atender, el stock, proveedores, precios, facturas y el resumen. */
export function ComprasLayout() {
  const { usuario } = useSesion();
  const { pathname } = useLocation();
  if (!usuario) return null;
  const verPrecios = puedeVerPrecios(usuario.rol);
  const pestanas = [
    { a: "/pedidos", texto: "Pedidos", ver: true, activa: pathname.startsWith("/pedidos") },
    { a: "/compras/pendientes", texto: "Por atender", ver: true },
    { a: "/compras/stock", texto: "Stock", ver: usuario.rol !== "ventas" },
    { a: "/proveedores", texto: "Proveedores", ver: verPrecios },
    { a: "/compras/precios", texto: "Historial de precios", ver: verPrecios, activa: pathname.startsWith("/compras/precios") || /^\/materiales\/[^/]+\/precios/.test(pathname) },
    { a: "/facturas", texto: "Facturas", ver: verPrecios },
    { a: "/resumen", texto: "Resumen", ver: puede(usuario.rol, "resumen.ver") },
  ].filter((t) => t.ver);
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Compras" className="flex gap-1 overflow-x-auto rounded-md bg-slate-200 p-1 print:hidden">
        {pestanas.map((t) => (
          <NavLink key={t.a} to={t.a} className={({ isActive }) => `shrink-0 rounded px-4 py-2 text-sm font-semibold ${(t.activa ?? isActive) ? "bg-white text-gray-900 shadow-sm" : "text-slate-600 hover:text-gray-900"}`}>{t.texto}</NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
