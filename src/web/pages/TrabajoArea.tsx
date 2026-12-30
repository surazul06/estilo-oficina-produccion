import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { estadoDeArea } from "../../domain/avance";
import { EstacionesArea } from "../componentes/EstacionesArea";
import { ETIQUETA_AREA, ETIQUETA_ESTACION, TONO_AVANCE } from "../formato";
import { useSesion } from "../sesion";
import { Celda, Fila, Mensaje, Pestanas, Tabla, Ubicacion } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import { Barra, type AvanceSinMateriales } from "./Proyecto";

interface LineaTrabajo { itemId: string; materialId: string | null; descripcion: string; cantidadTotal: number; itemDescripcion: string }
const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

export function TrabajoArea() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const [area, setArea] = useState<"melamina" | "metal">("melamina");
  const trabajo = useCarga<LineaTrabajo[]>(`/api/proyectos/${id}/trabajo?area=${area}`);
  const avance = useCarga<AvanceSinMateriales>(`/api/proyectos/${id}/avance?materiales=no`);
  const [error, setError] = useState<string | null>(null);
  const puedeAvance = usuario ? puede(usuario.rol, "avance.registrar") : false;

  const grupos = new Map<string, { descripcion: string; lineas: LineaTrabajo[] }>();
  for (const l of trabajo.datos ?? []) {
    const g = grupos.get(l.itemId) ?? { descripcion: l.itemDescripcion, lineas: [] };
    g.lineas.push(l);
    grupos.set(l.itemId, g);
  }

  const excluidos = (avance.datos?.items ?? []).filter((x) => x.modeloEquivocado);

  // Una estación (corte, canteado…) o, sin estación, toda el área de una vez.
  async function marcar(itemId: string, terminadas: number, estacion?: string) {
    setError(null);
    try {
      await api(`/api/items/${itemId}/avance/${area}${estacion ? `/${estacion}` : ""}`, { method: "PUT", body: JSON.stringify({ terminadas }) });
      avance.recargar();
    } catch (e) {
      setError(mensajeDe(e));
      avance.recargar(); // vuelve a mostrar lo que sí quedó guardado
      throw e; // para que el control de unidades también vuelva a lo guardado
    }
  }

  // Tablero: una fila por ítem y una columna por estación, con lo terminado de cada una.
  const filasTablero = [...grupos.keys()].flatMap((itemId) => {
    const d = avance.datos?.items.find((x) => x.itemId === itemId);
    const a = d?.areas.find((x) => x.area === area);
    return d && a ? [{ itemId, d, a }] : [];
  });
  const estacionesDelArea = filasTablero[0]?.a.estaciones.map((e) => e.estacion) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Ubicacion><Link to={`/proyectos/${id}`}>← Proyecto</Link></Ubicacion>
      <h1 className="text-2xl font-bold">Trabajo por área</h1>
      <Pestanas etiqueta="Área" valor={area} alCambiar={setArea} opciones={[{ valor: "melamina", texto: ETIQUETA_AREA.melamina }, { valor: "metal", texto: ETIQUETA_AREA.metal }]} />
      {error && <Mensaje>{error}</Mensaje>}
      {trabajo.error && <Mensaje>{trabajo.error}</Mensaje>}
      {trabajo.cargando && !trabajo.datos && <p className="text-gray-600">Cargando…</p>}
      {trabajo.datos && grupos.size === 0 && <p className="text-gray-600">{`No hay ítems aprobados con trabajo de ${area}.`}</p>}

      {excluidos.length > 0 && (
        <section aria-label="Ítems sin trabajo por modelo equivocado" className="flex flex-col gap-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          <h2 className="font-semibold text-amber-900">Ítems aprobados que no cuentan como trabajo: su modelo es de otro tipo de mueble</h2>
          <ul className="flex flex-col gap-1">
            {excluidos.map((x) => (
              <li key={x.itemId}><Link className="font-semibold text-blue-700 hover:underline" to={`/proyectos/${id}/items/${x.itemId}`}>{x.descripcion}</Link>{x.aviso ? ` — ${x.aviso}` : ""}</li>
            ))}
          </ul>
        </section>
      )}

      {filasTablero.length > 0 && (
        <section aria-label={`Tablero de ${area}`} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{`Tablero de ${ETIQUETA_AREA[area].toLowerCase()}`}</h2>
          <Tabla columnas={["Ítem", ...estacionesDelArea.map((e) => ETIQUETA_ESTACION[e] ?? e), "Avance"]}>
            {filasTablero.map(({ itemId, d, a }) => (
              <Fila key={itemId} borde={TONO_AVANCE[a.estado]}>
                <Celda etiqueta="Ítem"><Link className="font-semibold text-blue-700 hover:underline" to={`/proyectos/${id}/items/${itemId}`}>{d.descripcion}</Link></Celda>
                {a.estaciones.map((e) => (
                  <Celda key={e.estacion} etiqueta={ETIQUETA_ESTACION[e.estacion] ?? e.estacion} tono={TONO_AVANCE[estadoDeArea(e.terminadas, a.cantidad)]}>{`${e.terminadas}/${a.cantidad}`}</Celda>
                ))}
                <Celda etiqueta="Avance"><Barra valor={d.porcentaje} /></Celda>
              </Fila>
            ))}
          </Tabla>
        </section>
      )}

      {[...grupos.entries()].map(([itemId, g]) => {
        const d = avance.datos?.items.find((x) => x.itemId === itemId);
        const a = d?.areas.find((x) => x.area === area);
        const borde = a ? { neutro: "border-l-gray-400", aviso: "border-l-amber-400", ok: "border-l-emerald-600", error: "border-l-red-600", info: "border-l-blue-500" }[TONO_AVANCE[a.estado]] : "border-l-gray-300";
        return (
          <article key={itemId} className={`rounded-lg border border-gray-200 border-l-4 bg-white p-4 shadow-sm ${borde}`}>
            <div className="flex flex-wrap items-start gap-3">
              {d?.imagenUrl && <ImagenAmpliable src={d.imagenUrl} alt={`Foto de ${d.modeloNombre ?? g.descripcion}`} className="h-16 w-24 rounded-md border border-gray-200 bg-white object-contain" />}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link className="font-semibold text-blue-700 hover:underline" to={`/proyectos/${id}/items/${itemId}`}>{g.descripcion}</Link>
                {d && <Barra valor={d.porcentaje} />}
              </div>
            </div>
            <ul className="mt-3 flex flex-col gap-1 border-t border-gray-100 pt-2 text-sm">
              {g.lineas.map((l, i) => (
                <li key={i} className="flex justify-between gap-3"><span>{l.descripcion}</span><span className="font-medium">{`${numero(l.cantidadTotal)} u.`}</span></li>
              ))}
            </ul>
            {a && (
              <div className="mt-3 border-t border-gray-100 pt-3">
                <EstacionesArea nombre={g.descripcion} estaciones={a.estaciones} cantidad={a.cantidad} puedeCambiar={puedeAvance}
                  alCambiar={(estacion, n) => marcar(itemId, n, estacion)} alMarcarTodo={() => void marcar(itemId, a.cantidad).catch(() => undefined)} />
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
