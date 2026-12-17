import { Link } from "react-router-dom";
import type { Pendiente } from "../../domain/pendientes";
import { Etiqueta, Tarjeta, type Tono } from "../ui";
import { useCarga } from "../useApi";

const TONO: Record<Pendiente["severidad"], Tono> = { error: "error", aviso: "aviso", info: "info" };
const ETIQUETA: Record<Pendiente["severidad"], string> = { error: "Urgente", aviso: "Atender", info: "En curso" };

/** A dónde lleva cada pendiente: la pantalla donde se resuelve. */
export const enlaceDe = (p: Pendiente): string =>
  p.pedidoId ? `/pedidos/${p.pedidoId}` : p.tipo === "producir" ? `/proyectos/${p.proyectoId}/trabajo` : p.tipo === "materiales" ? `/proyectos/${p.proyectoId}/requerimiento` : `/proyectos/${p.proyectoId}`;

export function Pendientes({ soloPedidos = false }: { soloPedidos?: boolean } = {}) {
  const carga = useCarga<Pendiente[]>("/api/pendientes");
  const { error, cargando } = carga;
  // En Compras solo interesan los pedidos (incluido el grupo «Stock»); en Pendientes sale todo lo que le toca al rol.
  const datos = soloPedidos ? carga.datos?.filter((p) => p.pedidoId) : carga.datos;
  // Los pedidos de reposición no tienen proyecto: van juntos bajo «Stock».
  const porProyecto = new Map<string | null, { nombre: string; filas: Pendiente[] }>();
  for (const p of datos ?? []) {
    const g = porProyecto.get(p.proyectoId) ?? { nombre: p.proyecto, filas: [] };
    g.filas.push(p);
    porProyecto.set(p.proyectoId, g);
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{soloPedidos ? "Por atender en Compras" : "Pendientes"}</h1>
      <p className="text-sm text-gray-600">Lo que te toca hacer ahora, de lo más urgente a lo menos. Se actualiza al abrir esta pantalla.</p>
      {error && <p className="text-red-700">{error}</p>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && datos.length === 0 && <p className="text-gray-700">{soloPedidos ? "No hay pedidos por atender. Todo al día." : "No tienes nada pendiente. Todo al día."}</p>}
      {[...porProyecto.entries()].map(([id, g]) => (
        <Tarjeta key={id ?? "stock"}>
          <h2 className="mb-2 text-lg font-semibold">{id === null ? g.nombre : <Link className="text-blue-700 hover:underline" to={`/proyectos/${id}`}>{g.nombre}</Link>}</h2>
          <ul className="flex flex-col divide-y divide-gray-100">
            {g.filas.map((p) => (
              <li key={p.clave} className="flex flex-wrap items-center gap-3 py-2">
                <Etiqueta tono={TONO[p.severidad]}>{ETIQUETA[p.severidad]}</Etiqueta>
                <Link className="font-medium text-gray-900 hover:text-blue-700 hover:underline" to={enlaceDe(p)}>{p.texto}</Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      ))}
    </div>
  );
}
