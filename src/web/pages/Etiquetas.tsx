import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CodigoQR } from "../componentes/CodigoQR";
import { Boton, Mensaje, Selector, Ubicacion } from "../ui";
import { useCarga } from "../useApi";

interface Etiqueta {
  itemId: string; versionId: string | null; itemDescripcion: string; descripcion: string; largoMm: number; anchoMm: number; material: string; color: string | null; cantos: string;
  mueble: number; totalMuebles: number; piezaNumero: number; totalPiezas: number;
}
interface Datos {
  proyecto: { nombre: string; codigoOp: string | null };
  items: { id: string; descripcion: string; etiquetas: number }[];
  etiquetas: Etiqueta[];
  recortado: boolean;
}

/** Etiquetas para pegar en cada pieza cortada: medidas, material, cantos, mueble y un QR que abre la ficha del ítem. */
export function Etiquetas() {
  const { id } = useParams();
  const [itemId, setItemId] = useState("");
  const datos = useCarga<Datos>(`/api/proyectos/${id}/etiquetas${itemId ? `?itemId=${itemId}` : ""}`);
  const d = datos.datos;
  const total = d ? d.items.reduce((s, i) => s + i.etiquetas, 0) : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="print:hidden flex flex-col gap-4">
        <Ubicacion><Link to={`/proyectos/${id}`}>← {d?.proyecto.nombre ?? "Proyecto"}</Link></Ubicacion>
        <h1 className="text-2xl font-bold">Etiquetas de piezas</h1>
        {datos.error && <Mensaje>{datos.error}</Mensaje>}
        {datos.cargando && !d && <p className="text-gray-600">Cargando…</p>}
        {d && d.items.length === 0 && <p className="text-gray-600">Todavía no hay piezas para etiquetar: las etiquetas salen de los ítems aprobados que tienen piezas de corte con medidas.</p>}
        {d && d.items.length > 0 && (
          <div className="flex flex-wrap items-end gap-3">
            <Selector etiqueta="Ítem" id="item" value={itemId} onChange={(e) => setItemId(e.target.value)}
              opciones={[{ valor: "", texto: `Todos los ítems (${total} etiquetas)` }, ...d.items.map((i) => ({ valor: i.id, texto: `${i.descripcion} (${i.etiquetas} etiquetas)` }))]} />
            <Boton onClick={() => window.print()}>Imprimir etiquetas</Boton>
            <p className="text-sm text-gray-700">{`${d.etiquetas.length} etiquetas`}</p>
          </div>
        )}
        {d?.recortado && <Mensaje>{`Hay más de ${d.etiquetas.length} etiquetas: se muestran las primeras. Elige un ítem para ver las demás.`}</Mensaje>}
      </div>

      {d && d.etiquetas.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-2">
          {d.etiquetas.map((e, i) => (
            <article key={i} className="flex gap-3 rounded-lg border border-gray-400 bg-white p-3 [break-inside:avoid]">
              <CodigoQR texto={`${window.location.origin}/proyectos/${id}/items/${e.itemId}/despiece?pieza=${encodeURIComponent(e.descripcion)}${e.versionId ? `&version=${e.versionId}` : ""}`} etiqueta={`Abrir el despiece de ${e.itemDescripcion}`} className="h-20 w-20 shrink-0" />
              <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                <p className="truncate text-xs text-gray-600">{`${d.proyecto.codigoOp ? `OP ${d.proyecto.codigoOp} · ` : ""}${e.itemDescripcion}`}</p>
                <p className="text-base font-bold leading-tight">{e.descripcion}</p>
                <p className="font-semibold">{`${e.largoMm} × ${e.anchoMm} mm`}</p>
                <p>{`${e.material}${e.color ? ` · ${e.color}` : ""}`}</p>
                <p className="text-xs">{e.cantos}</p>
                <p className="text-xs font-semibold">{`Mueble ${e.mueble} de ${e.totalMuebles} · pieza ${e.piezaNumero} de ${e.totalPiezas}`}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
