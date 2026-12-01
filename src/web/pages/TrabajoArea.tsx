import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { ETIQUETA_AREA, ETIQUETA_ESTADO_AVANCE } from "../formato";
import { useSesion } from "../sesion";
import { Mensaje, Selector, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import { Barra, type AvanceProyecto } from "./Proyecto";

interface LineaTrabajo { itemId: string; materialId: string | null; descripcion: string; cantidadTotal: number; itemDescripcion: string }
const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

export function TrabajoArea() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const [area, setArea] = useState<"melamina" | "metal">("melamina");
  const trabajo = useCarga<LineaTrabajo[]>(`/api/proyectos/${id}/trabajo?area=${area}`);
  const avance = useCarga<AvanceProyecto>(`/api/proyectos/${id}/avance`);
  const [error, setError] = useState<string | null>(null);
  const puedeAvance = usuario ? puede(usuario.rol, "avance.registrar") : false;

  const grupos = new Map<string, { descripcion: string; lineas: LineaTrabajo[] }>();
  for (const l of trabajo.datos ?? []) {
    const g = grupos.get(l.itemId) ?? { descripcion: l.itemDescripcion, lineas: [] };
    g.lineas.push(l);
    grupos.set(l.itemId, g);
  }

  async function marcar(itemId: string, estado: string) {
    setError(null);
    try {
      await api(`/api/items/${itemId}/avance/${area}`, { method: "PUT", body: JSON.stringify({ estado }) });
      avance.recargar();
    } catch (e) {
      setError(mensajeDe(e));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link className="text-sm underline" to={`/proyectos/${id}`}>← Proyecto</Link>
      <h1 className="text-2xl font-bold">Trabajo por área</h1>
      <Selector etiqueta="Área" id="area" value={area} onChange={(e) => setArea(e.target.value as "melamina" | "metal")} className="max-w-xs"
        opciones={[{ valor: "melamina", texto: ETIQUETA_AREA.melamina }, { valor: "metal", texto: ETIQUETA_AREA.metal }]} />
      {error && <Mensaje>{error}</Mensaje>}
      {trabajo.error && <Mensaje>{trabajo.error}</Mensaje>}
      {trabajo.cargando && !trabajo.datos && <p className="text-stone-600">Cargando…</p>}
      {trabajo.datos && grupos.size === 0 && <p className="text-stone-600">{`No hay ítems aprobados con trabajo de ${area}.`}</p>}

      {[...grupos.entries()].map(([itemId, g]) => {
        const d = avance.datos?.items.find((x) => x.itemId === itemId);
        const a = d?.areas.find((x) => x.area === area);
        return (
          <Tarjeta key={itemId}>
            <div className="flex flex-wrap items-start gap-3">
              {d?.imagenUrl && <img src={d.imagenUrl} alt={`Foto de ${d.modeloNombre ?? g.descripcion}`} className="h-16 w-16 rounded-xl border border-stone-200 object-cover dark:border-stone-700" />}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link className="font-semibold text-amber-800 underline dark:text-amber-300" to={`/proyectos/${id}/items/${itemId}`}>{g.descripcion}</Link>
                {d && <Barra valor={d.porcentaje} />}
              </div>
              {a && (puedeAvance
                ? (
                  <select aria-label={`Estado de ${area} de ${g.descripcion}`} value={a.estado} onChange={(e) => void marcar(itemId, e.target.value)}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm dark:bg-stone-800 dark:border-stone-600">
                    {Object.entries(ETIQUETA_ESTADO_AVANCE).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                )
                : <span className="text-sm">{ETIQUETA_ESTADO_AVANCE[a.estado]}</span>)}
            </div>
            <ul className="mt-3 flex flex-col gap-1 border-t border-stone-100 pt-2 text-sm dark:border-stone-800">
              {g.lineas.map((l, i) => (
                <li key={i} className="flex justify-between gap-3"><span>{l.descripcion}</span><span className="font-medium">{`${numero(l.cantidadTotal)} u.`}</span></li>
              ))}
            </ul>
          </Tarjeta>
        );
      })}
    </div>
  );
}
