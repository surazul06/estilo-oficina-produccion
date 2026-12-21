import type { Pendiente } from "../../domain/pendientes";
import { enlaceDe } from "./Pendientes";
import { Link } from "react-router-dom";
import { ETIQUETA_ROL } from "../Layout";
import { MODULOS } from "../modulos";
import { useSesion } from "../sesion";
import { useCarga } from "../useApi";

/** Pantalla de entrada: un acceso grande y claro a cada módulo que le sirve al rol, con lo pendiente a la vista. */
export function Inicio() {
  const { usuario } = useSesion();
  const pendientes = useCarga<Pendiente[]>(usuario ? "/api/pendientes" : null);
  if (!usuario) return null;
  const cuantos = pendientes.datos?.length ?? 0;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold">Inicio</h1>
        <p className="text-sm text-gray-600">Entras como {ETIQUETA_ROL[usuario.rol]}. Elige el módulo con el que vas a trabajar.</p>
      </div>
      {cuantos > 0 && (
        <Link to="/pendientes" className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-900 hover:bg-red-100">
          <span className="font-semibold">Tienes {cuantos} {cuantos === 1 ? "pendiente" : "pendientes"} por atender</span>
          <span className="text-sm font-semibold">Ver ahora →</span>
        </Link>
      )}
      {pendientes.error && <p role="alert">{pendientes.error}</p>}
      {!!cuantos && <section className="eo-hoy"><h2>Atención prioritaria</h2>
        {pendientes.datos?.slice(0,3).map(p=><Link key={p.clave} to={enlaceDe(p)}><b>{p.proyecto}</b><span>{p.texto}</span><span>→</span></Link>)}
      </section>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULOS.filter((m) => m.ver(usuario.rol)).map((m) => (
          <li key={m.a}>
            <Link to={m.a} className="flex h-full items-start gap-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow-md">
              <span aria-hidden="true" className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg [&_svg]:h-6 [&_svg]:w-6 ${m.color}`}>{m.icono}</span>
              <span className="flex flex-col gap-1">
                <span className="text-lg font-bold text-gray-900">{m.texto}</span>
                <span className="text-sm text-gray-600">{m.descripcion}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
