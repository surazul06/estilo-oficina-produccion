import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { puede, puedeVerPrecios } from "../domain/permisos";
import type { Rol } from "../domain/tipos";
import { Boton, Mensaje } from "./ui";
import { useSesion } from "./sesion";
import { useCarga } from "./useApi";

export const ETIQUETA_ROL: Record<Rol | "visor", string> = {
  ventas: "Ventas", diseno: "Diseño", coordinacion: "Coordinación", planta: "Planta", almacen: "Almacén", compras: "Compras", contabilidad: "Contabilidad", gerencia: "Gerencia", admin: "Administrador", visor: "Solo lectura",
};

const Icono = ({ children }: { children: ReactNode }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const ICONOS = {
  pendientes: <Icono><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" /><path d="M13.7 20a2 2 0 0 1-3.4 0" /></Icono>,
  proyectos: <Icono><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M8 4v5" /></Icono>,
  modelos: <Icono><path d="M3 9l9-5 9 5-9 5-9-5z" /><path d="M3 14l9 5 9-5" /></Icono>,
  materiales: <Icono><path d="M4 7l8-4 8 4v10l-8 4-8-4V7z" /><path d="M4 7l8 4 8-4M12 11v10" /></Icono>,
  pedidos: <Icono><path d="M6 6h15l-1.5 9H8L6 3H3" /><circle cx="9" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></Icono>,
  facturas: <Icono><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" /><path d="M9 8h6M9 12h6" /></Icono>,
  resumen: <Icono><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Icono>,
  checklists: <Icono><path d="M9 6h11M9 12h11M9 18h11" /><path d="M3.5 6l1.2 1.2L6.8 5M3.5 12l1.2 1.2L6.8 11M3.5 18l1.2 1.2L6.8 17" /></Icono>,
};

export function Layout() {
  const { usuario, conSesion, salir } = useSesion();
  const navegar = useNavigate();
  const lugar = useLocation();
  const [errorSalida, setErrorSalida] = useState<string | null>(null);
  // El número del menú se vuelve a pedir al cambiar de pantalla, para que no quede viejo después de resolver algo.
  const pendientes = useCarga<unknown[]>(usuario ? "/api/pendientes" : null);
  useEffect(() => { pendientes.recargar(); }, [lugar.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!usuario) return null;
  const cuantos = pendientes.datos?.length ?? 0;
  const enlaces = [
    { a: "/pendientes", texto: "Pendientes", icono: ICONOS.pendientes, ver: true, cuenta: cuantos },
    { a: "/proyectos", texto: "Proyectos", icono: ICONOS.proyectos, ver: true },
    { a: "/modelos", texto: "Modelos", icono: ICONOS.modelos, ver: true },
    { a: "/pedidos", texto: "Pedidos", icono: ICONOS.pedidos, ver: true },
    { a: "/resumen", texto: "Resumen", icono: ICONOS.resumen, ver: puede(usuario.rol, "resumen.ver") },
    { a: "/facturas", texto: "Facturas", icono: ICONOS.facturas, ver: puedeVerPrecios(usuario.rol) },
    { a: "/materiales", texto: "Materiales", icono: ICONOS.materiales, ver: usuario.rol !== "ventas" },
    { a: "/checklists", texto: "Checklists", icono: ICONOS.checklists, ver: puede(usuario.rol, "checklist.editar") },
  ].filter((e) => e.ver);

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 px-4">
          <div className="flex items-center gap-2 py-3">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-md bg-blue-600 text-sm font-bold text-white">EO</span>
            <span className="font-bold tracking-tight">Estilo Oficina</span>
          </div>
          <nav className="order-last -mx-4 flex w-full overflow-x-auto px-4 md:order-none md:mx-0 md:w-auto md:px-0" aria-label="Principal">
            {enlaces.map((e) => (
              <NavLink key={e.a} to={e.a}
                className={({ isActive }) => `flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold md:py-4 ${isActive ? "border-blue-600 text-blue-700" : "border-transparent text-gray-600 hover:text-gray-900"}`}>
                {e.icono}{e.texto}{(e.cuenta ?? 0) > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs font-bold text-white" aria-label={`${e.cuenta} pendientes`}>{e.cuenta}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 py-2">
            <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800">{ETIQUETA_ROL[usuario.rol]}</span>
            {conSesion
              ? <Boton variante="suave" onClick={() => { setErrorSalida(null); salir().catch((e: unknown) => setErrorSalida(e instanceof Error ? e.message : "No se pudo cerrar la sesión")); }}>Salir</Boton>
              : <Boton onClick={() => { sessionStorage.setItem("destino", window.location.pathname + window.location.search); navegar("/entrar"); }}>Entrar para editar</Boton>}
          </div>
        </div>
      </header>
      {errorSalida && <div className="mx-auto max-w-7xl px-4 pt-4"><Mensaje>{errorSalida}</Mensaje></div>}
      <main className="mx-auto max-w-7xl px-4 py-6 print:max-w-none print:p-0"><Outlet /></main>
    </div>
  );
}
