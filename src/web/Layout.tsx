import { Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import type { Pendiente } from "../domain/pendientes";
import type { Rol } from "../domain/tipos";
import { Boton, Mensaje } from "./ui";
import { enCompras } from "./pages/Compras";
import { ICONOS, MODULOS } from "./modulos";
import { ContextoPendientes } from "./pendientes";
import { useSesion } from "./sesion";
import { useCarga } from "./useApi";

export const ETIQUETA_ROL: Record<Rol | "visor", string> = {
  ventas: "Ventas", diseno: "Diseño", coordinacion: "Coordinación", planta: "Planta", almacen: "Almacén", compras: "Compras", contabilidad: "Contabilidad", gerencia: "Gerencia", admin: "Administrador", visor: "Solo lectura",
};

export function Layout() {
  const { usuario, conSesion, salir } = useSesion();
  const navegar = useNavigate();
  const lugar = useLocation();
  const [errorSalida, setErrorSalida] = useState<string | null>(null);
  // El número del menú se vuelve a pedir al cambiar de pantalla, para que no quede viejo después de resolver algo.
  const pendientes = useCarga<Pendiente[]>(usuario ? "/api/pendientes" : null);
  const vistos = useRef(lugar.pathname);
  useEffect(() => {
    if (vistos.current === lugar.pathname) return; // al abrir la página ya se están pidiendo
    vistos.current = lugar.pathname;
    pendientes.recargar();
  }, [lugar.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!usuario) return null;
  const cuantos = pendientes.datos?.length ?? 0;
  const enlaces = [
    { a: "/", texto: "Inicio", icono: ICONOS.inicio, fin: true, cuenta: 0, activa: undefined as boolean | undefined },
    ...MODULOS.filter((m) => m.ver(usuario.rol)).map((m) => ({
      a: m.a, texto: m.texto, icono: m.icono, fin: false,
      cuenta: m.a === "/pendientes" ? cuantos : 0,
      activa: m.a === "/compras" ? enCompras(lugar.pathname) : m.rutas ? m.rutas.some((r) => lugar.pathname === r || lugar.pathname.startsWith(`${r}/`)) : undefined,
    })),
  ];

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 px-4">
          <Link to="/" className="flex items-center gap-2 py-3" aria-label="Estilo Oficina, ir al inicio">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-md bg-blue-600 text-sm font-bold text-white">EO</span>
            <span className="font-bold tracking-tight">Estilo Oficina</span>
          </Link>
          <nav className="order-last -mx-4 flex w-full overflow-x-auto px-4 md:order-none md:mx-0 md:w-auto md:px-0" aria-label="Principal">
            {enlaces.map((e) => (
              <NavLink key={e.a} to={e.a} end={e.fin}
                className={({ isActive }) => `flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold md:py-4 ${(e.activa ?? isActive) ? "border-blue-600 text-blue-700" : "border-transparent text-gray-600 hover:text-gray-900"}`}>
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
      <main className="mx-auto max-w-7xl px-4 py-6 print:max-w-none print:p-0"><ContextoPendientes value={pendientes}><Suspense fallback={<p className="text-gray-600">Cargando…</p>}><Outlet /></Suspense></ContextoPendientes></main>
    </div>
  );
}
